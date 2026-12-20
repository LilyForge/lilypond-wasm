import {CompilerError, limits, relativePath} from './protocol.mjs';
import {protectRuntime} from './vfs.mjs';
const err = (kind, message) => new CompilerError(kind, message);
const MAX_ASSET = 128 * 1024 * 1024,
  MAX_UNPACKED = 256 * 1024 * 1024;
async function readBounded(response, max, progress = () => {}) {
  const reader = response.body.getReader(),
    chunks = [];
  let size = 0;
  try {
    for (;;) {
      const {done, value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) throw err('resource', 'Asset size limit');
      chunks.push(value);
      progress(size);
    }
  } finally {
    await reader.cancel();
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    bytes.set(c, offset);
    offset += c.byteLength;
  }
  return bytes;
}
const hex = bytes =>
  Array.from(new Uint8Array(bytes), n => n.toString(16).padStart(2, '0')).join('');
// A static host can answer 5xx/429 or drop a connection for a moment. Only those failures are
// retried, a fixed number of times; permanent statuses, size limits and digest mismatches are not.
// Waiting needs no cancellation of its own: abort, timeout and dispose terminate this worker.
const RETRY_DELAYS_MS = [500, 1500, 3000];
const TRANSIENT_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
export async function fetchAsset(url, max, progress = () => {}, deps = {}) {
  const request = deps.fetch ?? ((u, init) => fetch(u, init)),
    sleep = deps.sleep ?? (ms => new Promise(resolve => setTimeout(resolve, ms)));
  const name = new URL(url).pathname.split('/').pop();
  for (let attempt = 1; ; attempt++) {
    let failure;
    try {
      const response = await request(url, {credentials: 'same-origin', redirect: 'error'});
      if (response.ok && response.body) return await readBounded(response, max, progress);
      failure = `Asset HTTP ${response.status}: ${name}`;
      response.body?.cancel().catch(() => {});
      if (!TRANSIENT_STATUS.has(response.status)) throw err('io', failure);
    } catch (e) {
      if (e instanceof CompilerError) throw e;
      failure = `Asset download failed: ${name}: ${e?.message ?? e}`;
    }
    if (attempt > RETRY_DELAYS_MS.length) throw err('io', `${failure} (${attempt} attempts)`);
    await sleep(RETRY_DELAYS_MS[attempt - 1]);
    progress(0);
  }
}
// reuse: optional {module,sha256} from an earlier worker of this page, compiled from bytes that
// matched the same manifest digest. Only a matching digest skips read, verification and compilation.
export async function loadEngine(distURL, progress, observe = () => {}, reuse) {
  if (!globalThis.crypto?.subtle || !globalThis.DecompressionStream || !globalThis.WebAssembly)
    throw err('incompatibility', 'Secure context, Wasm and gzip decompression required');
  const base = new URL(distURL);
  const manifest = JSON.parse(
    new TextDecoder().decode(await fetchAsset(new URL('manifest.json', base), 65536)),
  );
  if (
    manifest.schemaVersion !== 1 ||
    manifest.lilypond !== '2.26.0' ||
    !Array.isArray(manifest.files) ||
    manifest.files.length !== 3
  )
    throw err('incompatibility', 'Unexpected candidate manifest');
  const read = async name => {
    const rows = manifest.files.filter(x => x.path === name);
    const r = rows[0];
    if (
      rows.length !== 1 ||
      !Number.isSafeInteger(r.bytes) ||
      r.bytes < 1 ||
      r.bytes > MAX_ASSET ||
      !/^[a-f0-9]{64}$/.test(r.sha256)
    )
      throw err('io', 'Invalid asset descriptor');
    progress({asset: name, loaded: 0, total: r.bytes});
    const b = await fetchAsset(new URL(name, base), r.bytes, loaded =>
      progress({asset: name, loaded, total: r.bytes}),
    );
    if (b.length !== r.bytes || hex(await crypto.subtle.digest('SHA-256', b)) !== r.sha256)
      throw err('io', `Asset integrity mismatch: ${name}`);
    return b;
  };
  const wasmRows = manifest.files.filter(x => x.path === 'lilypond.wasm'),
    wasmSha256 = wasmRows[0]?.sha256;
  let wasmModule,
    moduleReused = false;
  if (
    wasmRows.length === 1 &&
    reuse?.module instanceof WebAssembly.Module &&
    typeof wasmSha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(wasmSha256) &&
    reuse.sha256 === wasmSha256
  ) {
    wasmModule = reuse.module;
    moduleReused = true;
    progress({asset: 'lilypond.wasm', loaded: wasmRows[0].bytes, total: wasmRows[0].bytes});
    observe('wasm', {reused: true});
  } else {
    const startWasm = performance.now();
    const wasm = await read('lilypond.wasm');
    const afterWasmRead = performance.now(); // Verify bytes first, then compile a reusable Module. Per-job instantiation remains fresh.
    // Streaming compiler is optional; a WebView with unsupported streaming/MIME falls back.
    if (typeof WebAssembly.compileStreaming === 'function') {
      try {
        wasmModule = await WebAssembly.compileStreaming(
          new Response(wasm, {headers: {'Content-Type': 'application/wasm'}}),
        );
      } catch {
        wasmModule = await WebAssembly.compile(wasm);
      }
    } else wasmModule = await WebAssembly.compile(wasm);
    observe('wasm', {
      readVerifyMs: afterWasmRead - startWasm,
      compileMs: performance.now() - afterWasmRead,
      bytes: wasm.length,
    });
  }
  const startRuntime = performance.now();
  const packed = await read('runtime.data.bin');
  const afterRuntimeRead = performance.now();
  const expected = manifest.files.find(x => x.path === 'runtime.data.bin').unpackedBytes;
  if (!Number.isSafeInteger(expected) || expected < 4 || expected > MAX_UNPACKED)
    throw err('resource', 'Invalid unpacked size');
  const raw = await readBounded(
    new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))),
    expected,
  );
  if (raw.length !== expected) throw err('io', 'Unpacked size mismatch');
  const n = new DataView(raw.buffer).getUint32(0, true);
  if (n > raw.length - 4) throw err('io', 'Invalid runtime header');
  const m = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(raw.subarray(4, 4 + n)));
  if (m.version !== 1 || m.lilypond !== '2.26.0' || !Array.isArray(m.entries))
    throw err('io', 'Invalid runtime manifest');
  let end = 0;
  const seen = new Set(),
    data = raw.subarray(4 + n);
  const assets = m.entries.map(([p, start, size]) => {
    if (
      typeof p !== 'string' ||
      (!p.startsWith('/lilypond/') && !p.startsWith('/guile/') && p !== '/fonts.conf') ||
      seen.has(p)
    )
      throw err('io', 'Invalid runtime path');
    relativePath(p.slice(1));
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(size) ||
      start !== end ||
      size < 0 ||
      start + size > data.length
    )
      throw err('io', 'Invalid runtime range');
    seen.add(p);
    end = start + size;
    return [p, data.subarray(start, end)];
  });
  if (end !== data.length) throw err('io', 'Trailing runtime bytes');
  // ES module must retain its original URL (CSP/relative references). The trusted static
  // origin must serve immutable glue; this digest check is not a cryptographic import lock.
  observe('runtime', {
    readVerifyMs: afterRuntimeRead - startRuntime,
    unpackValidateMs: performance.now() - afterRuntimeRead,
    packedBytes: packed.length,
    expandedBytes: raw.length,
  });
  const startGlue = performance.now();
  await read('lilypond.mjs');
  let factory;
  try {
    factory = (await import(new URL('lilypond.mjs', base).href)).default;
  } catch (e) {
    throw err('io', `Engine module import failed: lilypond.mjs: ${e?.message ?? e}`);
  }
  if (typeof factory !== 'function') throw err('incompatibility', 'Missing engine factory');
  observe('glue', {readVerifyImportMs: performance.now() - startGlue});
  return {factory, wasmModule, assets, wasmSha256, moduleReused};
}
const mime = {svg: 'image/svg+xml', pdf: 'application/pdf', midi: 'audio/midi'};
// Progress lines LilyPond emits at its default log level. A milestone is the time the line was
// emitted (end of line: a phase that prints bar counters marks its end), relative to main().
const MILESTONES = [
  ['banner', /^GNU LilyPond /],
  ['processing', /^Processing `/],
  ['parsing', /^Parsing\.\.\./],
  ['interpreting', /^Interpreting music/],
  ['preprocessing', /^Preprocessing graphical objects/],
  ['page-breaking', /^Finding the ideal number of pages/],
  ['fitting', /^Fitting music on /],
  ['drawing', /^Drawing systems/],
  ['output', /^(Layout output to|Converting to|MIDI output to|Writing )/],
  ['success', /^Success: compilation successfully completed/],
];
const formatOf = name =>
  /\.svg$/i.test(name)
    ? 'svg'
    : /\.pdf$/i.test(name)
      ? 'pdf'
      : /\.midi?$/i.test(name)
        ? 'midi'
        : null;
// Resolve by Wasm descriptors, not Emscripten's optional/minified JS heap exports.
export function linearMemoryOf(module, instance, imports) {
  const memories = new Set();
  for (const d of WebAssembly.Module.exports(module))
    if (d.kind === 'memory') memories.add(instance.exports[d.name]);
  for (const d of WebAssembly.Module.imports(module))
    if (d.kind === 'memory') memories.add(imports[d.module]?.[d.name]);
  if (memories.size !== 1) return null;
  const [memory] = memories;
  return memory instanceof WebAssembly.Memory ? memory : null;
}
export async function runJob(engine, r, observe) {
  const logs = [],
    artifacts = [],
    seen = new Set();
  let logBytes = 0,
    outBytes = 0,
    overflow = false,
    exitCode = 0;
  const encoder = new TextEncoder();
  let marks = null,
    markStart = 0;
  const mark = text => {
    for (const [label, re] of MILESTONES)
      if (re.test(text)) {
        if (!marks.some(m => m.label === label))
          marks.push({label, ms: performance.now() - markStart});
        return;
      }
  };
  const log = text => {
    text = String(text);
    if (marks && marks.length < MILESTONES.length) mark(text);
    if (overflow) return;
    if (text.length > limits.maxLogBytes - logBytes) {
      overflow = true;
      return;
    }
    logBytes += encoder.encode(text).byteLength + 1;
    if (logBytes > limits.maxLogBytes || logs.length >= 16384) {
      overflow = true;
      return;
    }
    logs.push(text);
  };
  // Separate passes preserve LilyPond native SVG rather than requesting Cairo SVG.
  const passes = r.formats.filter(f => f !== 'midi');
  if (!passes.length) passes.push('midi');
  for (const format of passes) {
    let code = 0,
      rejectInstantiation,
      outputRoot,
      linearMemory;
    const failed = new Promise((_, reject) => {
      rejectInstantiation = reject;
    });
    const startInstantiate = performance.now();
    let fsMs = 0;
    const mod = await Promise.race([
      engine.factory({
        instantiateWasm(imports, receive) {
          WebAssembly.instantiate(engine.wasmModule, imports)
            .then(instance => {
              if (observe) linearMemory = linearMemoryOf(engine.wasmModule, instance, imports);
              receive(instance);
            })
            .catch(rejectInstantiation);
          return {};
        },
        print: log,
        printErr: log,
        onExit: c => {
          code = c;
        },
        preRun: [
          m => {
            const startFS = performance.now();
            const write = (path, bytes) => {
              m.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')) || '/');
              m.FS.writeFile(path, bytes);
            };
            // Runtime files share the verified, decompressed bytes (canOwn: no 70 MB copy per pass).
            // Safe only because protectRuntime below seals every runtime node against writes, truncation,
            // writable shared mappings and renames; MAP_PRIVATE mappings copy. Inputs stay copied:
            // they are writable and the worker reuses its snapshot across jobs.
            for (const [path, bytes] of engine.assets) {
              m.FS.mkdirTree(path.slice(0, path.lastIndexOf('/')) || '/');
              m.FS.writeFile(path, bytes, {canOwn: true});
            }
            for (const f of r.files) write('/input/' + f.path, f.bytes);
            for (const path of ['/output', '/tmp/fontconfig', '/lilypond/lib', '/home/wasm'])
              m.FS.mkdirTree(path);
            outputRoot = m.FS.lookupPath('/output', {follow: false}).node;
            protectRuntime(m.FS);
            Object.assign(m.ENV, {
              LILYPOND_DATADIR: '/lilypond',
              LILYPOND_LIBDIR: '/lilypond/lib',
              GUILE_LOAD_PATH: '/guile/share/3.0',
              GUILE_LOAD_COMPILED_PATH: '/guile/ccache',
              GUILE_AUTO_COMPILE: '0',
              FONTCONFIG_FILE: '/fonts.conf',
              HOME: '/home/wasm',
              TMPDIR: '/tmp',
              LANG: 'C.UTF-8',
            });
            m.FS.chdir('/input');
            fsMs = performance.now() - startFS;
          },
        ],
      }),
      failed,
    ]);
    // LilyPond 2.26 File_path::find loses the leading slash for a one-component
    // absolute directory (/input). Keep an explicit absolute root with a final
    // dot component. This is the original working directory, before user -I paths.
    const args = [
      r.pointAndClick ? '-dpoint-and-click' : '-dno-point-and-click',
      '-o',
      '/output/score',
      '-I',
      '/input/.',
    ];
    for (const p of r.includePaths) args.push('-I', '/input/' + p);
    args.push(
      ...(format === 'pdf'
        ? ['-dbackend=cairo', '--pdf']
        : ['-dbackend=svg', '--svg', ...(format === 'midi' ? ['-dno-print-pages'] : [])]),
      '/input/' + r.entry,
    );
    const startMain = performance.now();
    const initialLinearBytes = linearMemory?.buffer.byteLength ?? null;
    marks = [];
    markStart = startMain;
    try {
      const c = mod.callMain(args);
      if (typeof c === 'number') code = c;
    } catch (e) {
      if (e?.name !== 'ExitStatus') throw e;
      code = e.status;
    }
    const afterMain = performance.now();
    const finalLinearBytes = linearMemory?.buffer.byteLength ?? null;
    const milestones = marks;
    marks = null;
    if (overflow) throw err('resource', 'Compiler log limit exceeded (result discarded)');
    if (code !== 0) {
      observe?.('pass', {
        format,
        instantiateAndSetupMs: startMain - startInstantiate,
        fsSetupMs: fsMs,
        mainMs: afterMain - startMain,
        extractMs: 0,
        initialLinearBytes,
        finalLinearBytes,
        milestones,
      });
      exitCode = code;
      return {status: 'failed', errorKind: 'compile', exitCode, logs, artifacts: []};
    }
    // Reject replacement of the mount itself as well as symlink/non-regular leaves.
    if (
      mod.FS.lookupPath('/output', {follow: false}).node !== outputRoot ||
      !mod.FS.isDir(mod.FS.lstat('/output').mode)
    )
      throw err('io', 'Output root replaced');
    // No directory walking outside the dedicated output root; symlinks rejected.
    for (const name of mod.FS.readdir('/output').sort()) {
      if (name === '.' || name === '..') continue;
      relativePath(name);
      const path = '/output/' + name,
        stat = mod.FS.lstat(path);
      if (!mod.FS.isFile(stat.mode)) throw err('io', 'Unexpected non-regular output');
      const kind = formatOf(name);
      if (!kind || !r.formats.includes(kind) || seen.has(name)) continue;
      if (outBytes + stat.size > limits.maxOutputBytes || artifacts.length >= limits.maxOutputs)
        throw err('resource', 'Output limit exceeded');
      const bytes = new Uint8Array(mod.FS.readFile(path));
      outBytes += bytes.byteLength;
      if (outBytes > limits.maxOutputBytes) throw err('resource', 'Output limit exceeded');
      seen.add(name);
      artifacts.push({path: name, format: kind, mime: mime[kind], bytes});
    }
    observe?.('pass', {
      format,
      instantiateAndSetupMs: startMain - startInstantiate,
      fsSetupMs: fsMs,
      mainMs: afterMain - startMain,
      extractMs: performance.now() - afterMain,
      initialLinearBytes,
      finalLinearBytes,
      milestones,
    });
  }
  if (r.formats.some(f => !artifacts.some(a => a.format === f)))
    return {
      status: 'failed',
      errorKind: 'compile',
      exitCode,
      logs: [...logs, 'error: requested output missing (MIDI requires a \\midi block)'],
      artifacts: [],
    };
  return {
    status: logs.some(x => /\bwarning:/i.test(x)) ? 'succeeded-with-warnings' : 'succeeded',
    exitCode,
    logs,
    artifacts,
  };
}
