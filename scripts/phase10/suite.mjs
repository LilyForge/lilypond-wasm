// Phase 10 device suite. No imports: the same file runs in the harness page and can be
// injected as a blob module into an already deployed origin. The caller passes the compiler
// factories and fixtures; nothing is uploaded and no score leaves the page.
export const profiles = Object.freeze({
  smoke: {cold: 1, warm: 3, session: 5, edits: 6, large: [4], alloc: [64]},
  quick: {cold: 3, warm: 10, session: 25, edits: 12, large: [4, 8, 16, 32], alloc: [64, 192]},
  full: {cold: 5, warm: 30, session: 200, edits: 20, large: [4, 8, 16, 32, 64, 128], alloc: [64, 192, 384]},
});
export const scenarios = ['startup', 'warm', 'corpus', 'resources', 'editing', 'multifile', 'pointclick', 'recovery', 'alloc', 'large', 'session'];

const encoder = new TextEncoder(), decoder = new TextDecoder();
const now = () => performance.now();
const sleep = ms => new Promise(r => setTimeout(r, ms));
const text = s => encoder.encode(s);
const bytesOf = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
const sha = async b => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), x => x.toString(16).padStart(2, '0')).join('');
const round = v => Math.round(v * 10) / 10;
export function percentile(values, p) {
  const s = [...values].sort((a, b) => a - b);
  return s.length ? s[Math.max(0, Math.ceil((p / 100) * s.length) - 1)] : null;
}

// Orchestral score of `bars` measures on ten staves (same material as the phase 04 orchestra).
export function largeScore(bars) {
  const music = `music = \\relative c' { \\repeat unfold ${bars} { c16 d e f g a b c d c b a g f e d | } }`;
  const staves = ['', '\\transpose c g', '\\clef bass \\transpose c c,', '', '\\transpose c g', '', '', '\\clef alto', '\\clef bass \\transpose c c,', '\\transpose c c\'']
    .map(t => `\\new Staff { ${t} \\music }`).join('\n ');
  return `\\version "2.26.0"\n${music}\n\\score { \\new StaffGroup <<\n ${staves}\n>> \\layout {} \\midi {} }\n`;
}

async function svgReady(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], {type: 'image/svg+xml'}));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function environment() {
  const nav = navigator, est = await nav.storage?.estimate?.().catch(() => null);
  let gpuHints = null;
  try { gpuHints = await nav.userAgentData?.getHighEntropyValues(['model', 'platformVersion', 'fullVersionList']); } catch {}
  return {
    userAgent: nav.userAgent,
    uaData: gpuHints,
    hardwareConcurrency: nav.hardwareConcurrency ?? null,
    deviceMemoryGiB: nav.deviceMemory ?? null,
    screen: [screen.width, screen.height, devicePixelRatio],
    viewport: [innerWidth, innerHeight],
    orientation: screen.orientation?.type ?? null,
    secureContext: isSecureContext,
    standalone: matchMedia('(display-mode: standalone)').matches,
    serviceWorkerControlled: !!nav.serviceWorker?.controller,
    onLine: nav.onLine,
    origin: location.origin,
    storage: est ? {quota: est.quota, usage: est.usage} : null,
    persisted: (await nav.storage?.persisted?.().catch(() => null)) ?? null,
  };
}

// 50 ms timer on the UI thread: the largest gap is the longest stall the page saw.
function heartbeat() {
  let last = now(), max = 0, hidden = false;
  const id = setInterval(() => {
    const t = now();
    max = Math.max(max, t - last);
    last = t;
    if (globalThis.document?.visibilityState === 'hidden') hidden = true;
  }, 50);
  return () => { clearInterval(id); return {maxGapMs: round(Math.max(max, now() - last)), wasHidden: hidden || globalThis.document?.visibilityState === 'hidden'}; };
}

export async function runSuite({createCompiler, createScheduler, createReference, fixtures, compilerConfig, engine = 'candidate', profile = 'quick', only, emit}) {
  const plan = profiles[profile];
  if (!plan) throw Error('Unknown profile ' + profile);
  const corpus = fixtures.corpus.map(f => ({...f, sources: f.files.map(path => ({path, bytes: bytesOf(fixtures.files[f.id + '/' + path])}))}));
  const monody = corpus.find(f => f.id === 'monody');
  const open = new Set();
  function make() {
    if (engine === 'reference') {
      const c = createReference();
      const adapter = {
        preload: () => c.preload({signal: AbortSignal.timeout(180000)}),
        async compile({files, entry, format, timeoutMs = 120000}) {
          const start = now();
          try {
            const r = await c.compile(decoder.decode(files.find(x => x.path === entry).bytes), {filename: entry, files: Object.fromEntries(files.filter(x => x.path !== entry).map(x => [x.path, x.bytes])), format, signal: AbortSignal.timeout(timeoutMs)});
            // The reference returns every file (SVG plus MIDI when the score has one): keep the requested format.
            const wanted = format === 'midi' ? /\.midi?$/ : new RegExp('\\.' + format + '$');
            return {status: 'succeeded', logs: r.logs, outputs: Object.entries(r.files).filter(([name]) => wanted.test(name)), ms: now() - start};
          } catch (e) {
            return {status: Number.isInteger(e.exitCode) ? 'failed' : 'runtime-error', logs: e.logs ?? [String(e)], outputs: [], ms: now() - start};
          }
        },
        dispose: () => { open.delete(adapter); c.dispose?.(); c.terminate?.(); },
      };
      open.add(adapter);
      return adapter;
    }
    const c = createCompiler(compilerConfig);
    const adapter = {
      raw: c,
      preload: () => c.preload(),
      async compile({files, entry, format, timeoutMs = 120000, pointAndClick = false, signal, ...more}) {
        const r = await c.compile({entry, files, formats: [format], timeoutMs, pointAndClick, ...more}, signal);
        return {status: r.status, errorKind: r.errorKind, logs: r.logs, outputs: r.artifacts.map(a => [a.path, a.bytes]), ms: r.elapsedMs, peak: r.linearMemory?.peakBytes, sync: r.synchronization, timings: r.timings};
      },
      dispose: () => { open.delete(adapter); c.dispose(); },
    };
    open.add(adapter);
    return adapter;
  }
  const succeeded = r => r.status.startsWith('succeeded') && r.outputs.length > 0;
  const tail = r => (r.logs ?? []).slice(-6).join('\n').slice(0, 800);
  const record = (scenario, name, ok, data = {}) => emit({engine, scenario, case: name, ok, ...data});
  async function sample(c, scenario, name, trial, request) {
    const r = await c.compile(request);
    let decodeMs = null;
    if (request.format === 'svg' && succeeded(r)) { const t = now(); await svgReady(r.outputs[0][1]); decodeMs = round(now() - t); }
    record(scenario, name, succeeded(r), {trial, status: r.status, ms: round(r.ms), decodeMs, firstPageMs: decodeMs === null ? null : round(r.ms + decodeMs), peakLinearBytes: r.peak ?? null, ...(succeeded(r) ? {} : {logs: tail(r)})});
    return r;
  }
  const simple = {files: monody.sources, entry: 'main.ly', format: 'svg'};

  const run = {
    async startup() {
      for (let i = 0; i < plan.cold; i++) {
        const c = make(), t = now();
        await c.preload();
        record('startup', 'preload', true, {trial: i, ms: round(now() - t)});
        await sample(c, 'startup', 'first-compile', i, simple);
        c.dispose();
      }
    },
    async warm() {
      const c = make();
      await c.preload();
      await c.compile(simple);
      for (const name of ['monody', 'quartet']) {
        const f = corpus.find(x => x.id === name);
        for (let i = 0; i < plan.warm; i++) await sample(c, 'warm', name, i, {files: f.sources, entry: f.entry, format: 'svg'});
      }
      c.dispose();
    },
    async corpus() {
      let c = make();
      for (const f of corpus) {
        for (const format of f.formats) {
          const r = await c.compile({files: f.sources, entry: f.entry, format, timeoutMs: 300000});
          const outputs = [];
          for (const [path, b] of r.outputs) if (format === 'midi' ? /\.midi?$/.test(path) : path.endsWith('.' + format)) outputs.push({path, bytes: b.length, sha256: await sha(b)});
          const ok = f.expect === 'error' ? r.status === 'failed' && r.logs.some(s => /\berror:/i.test(s))
            : r.status.startsWith('succeeded') && outputs.length > 0 && (f.expect !== 'warning' || r.logs.some(s => s.includes('Phase04 intentional warning')));
          record('corpus', f.id + '/' + format, ok, {status: r.status, ms: round(r.ms), peakLinearBytes: r.peak ?? null, outputs, ...(ok ? {} : {logs: tail(r)})});
          if (r.status === 'runtime-error') { c.dispose(); c = make(); }
        }
      }
      c.dispose();
    },
    // Custom TTF registered from the project, PNG include, two bookparts (phase 03 fixture).
    async resources() {
      const c = make();
      const files = fixtures.resources.map(f => ({path: f.path, bytes: bytesOf(f.base64)}));
      for (const format of ['svg', 'pdf']) {
        const r = await c.compile({files, entry: 'main.ly', format});
        const ok = succeeded(r) && r.logs.some(s => s.includes('PHASE03_FONT='));
        record('resources', 'font-image-bookparts/' + format, ok, {status: r.status, ms: round(r.ms), pages: r.outputs.length, ...(ok ? {} : {logs: tail(r)})});
      }
      c.dispose();
    },
    // Keystroke-like revisions through the public scheduler: only the newest may be published.
    async editing() {
      // Both scheduler policies: the phase 06 report left 'adaptive' opt-in until device evidence.
      for (const policy of ['terminate', 'adaptive']) {
      const s = createScheduler({...compilerConfig, supersede: policy});
      const prefix = policy === 'terminate' ? '' : policy + '/';
      const request = i => ({projectId: 'p10-edit', revision: String(i), entry: 'main.ly', formats: ['svg'], timeoutMs: 120000, pointAndClick: false,
        files: [{path: 'main.ly', bytes: text(`\\version "2.26.0"\n\\score { { ${"c'4 ".repeat(1 + i % 8)}} \\layout {} }`)}]});
      await s.preview(request(0));
      for (const gap of [60, 400, 1500]) {
        const jobs = [], started = now();
        for (let i = 1; i <= plan.edits; i++) { jobs.push(s.preview(request(i))); await sleep(gap); }
        const lastSent = now() - gap;
        const out = await Promise.all(jobs);
        const last = out.at(-1), completed = out.filter(o => o.outcome === 'completed');
        record('editing', prefix + 'burst-' + gap + 'ms', last.outcome === 'completed' && !!last.result?.status.startsWith('succeeded'),
          {ms: round(now() - started), lastEditToPreviewMs: round(now() - lastSent), edits: plan.edits, completed: completed.length, superseded: out.filter(o => o.outcome === 'superseded').length, diagnostics: s.getDiagnostics()});
      }
      s.dispose();
      }
    },
    async multifile() {
      if (engine !== 'candidate') return record('multifile', 'differential', true, {skipped: 'public reference API has no project synchronization'});
      const f = corpus.find(x => x.id === 'includes'), c = make();
      let files = f.sources.map(x => ({...x}));
      for (let i = 0; i < 4; i++) {
        files = files.map(x => (x.path === 'notes.ily' && i ? {path: x.path, bytes: text(decoder.decode(x.bytes) + `\n% edit ${i}\n`)} : x));
        const r = await c.compile({files, entry: f.entry, format: 'svg', projectId: 'p10-multi', revision: String(i)});
        record('multifile', 'differential', succeeded(r), {trial: i, status: r.status, ms: round(r.ms), sync: r.sync});
      }
      c.dispose();
    },
    async pointclick() {
      if (engine !== 'candidate') return record('pointclick', 'locations', true, {skipped: 'not exposed by the reference API'});
      const f = corpus.find(x => x.id === 'includes'), c = make();
      const r = await c.compile({files: f.sources, entry: f.entry, format: 'svg', pointAndClick: true});
      const found = new Set();
      for (const [, b] of r.outputs) for (const m of decoder.decode(b).matchAll(/textedit:\/\/([^"']+?):(\d+):\d+:\d+/g)) found.add(decodeURIComponent(m[1]).split('/').pop() + ':' + m[2]);
      record('pointclick', 'locations', [...found].some(x => x.startsWith('notes.ily:')), {locations: [...found]});
      c.dispose();
    },
    // Each failure must end with a structured status and the next job must succeed.
    async recovery() {
      let c = make();
      const bad = src => ({files: [{path: 'main.ly', bytes: text('\\version "2.26.0"\n' + src)}], entry: 'main.ly', format: 'svg'});
      const cases = [
        ['deadline', bad('#(let loop () (loop))'), 8000, ['timed-out']],
        ['scheme-recursion', bad('#(define (f n) (+ 1 (f (+ n 1))))\n#(f 0)'), 45000, ['failed', 'runtime-error', 'timed-out']],
        ['scheme-error', bad('#(car 1)'), 60000, ['failed']],
      ];
      for (const [name, request, timeoutMs, expected] of cases) {
        const r = await c.compile({...request, timeoutMs});
        record('recovery', name, expected.includes(r.status), {status: r.status, errorKind: r.errorKind ?? null, ms: round(r.ms), logs: tail(r)});
        if (engine === 'reference') { c.dispose(); c = make(); }
        await sample(c, 'recovery', name + '/next-job', 0, simple);
      }
      if (engine === 'candidate') {
        const abort = new AbortController();
        setTimeout(() => abort.abort(), 150);
        const r = await c.compile({files: [{path: 'main.ly', bytes: text(largeScore(64))}], entry: 'main.ly', format: 'svg', signal: abort.signal});
        record('recovery', 'cancel', r.status === 'cancelled', {status: r.status, ms: round(r.ms)});
        await sample(c, 'recovery', 'cancel/next-job', 0, simple);
        c.raw.reset();
        await sample(c, 'recovery', 'worker-terminated/next-job', 0, simple);
      }
      c.dispose();
    },
    // Controlled pressure: Scheme holds bytevectors, so linear memory must grow past 128 MiB.
    async alloc() {
      for (const mib of plan.alloc) {
        const c = make();
        const src = `\\version "2.26.0"\n#(use-modules (rnrs bytevectors))\n#(define held (map (lambda (i) (make-bytevector (* 16 1024 1024) 1)) (iota ${Math.ceil(mib / 16)})))\n\\score { { c'4 } \\layout {} }\n`;
        const r = await c.compile({files: [{path: 'main.ly', bytes: text(src)}], entry: 'main.ly', format: 'svg'});
        record('alloc', mib + 'MiB', succeeded(r), {status: r.status, errorKind: r.errorKind ?? null, ms: round(r.ms), peakLinearBytes: r.peak ?? null, ...(succeeded(r) ? {} : {logs: tail(r)})});
        c.dispose();
        const next = make();
        await sample(next, 'alloc', mib + 'MiB/next-job', 0, simple);
        next.dispose();
        if (!succeeded(r)) break;
      }
    },
    async large() {
      for (const bars of plan.large) {
        const c = make();
        const request = {files: [{path: 'main.ly', bytes: text(largeScore(bars))}], entry: 'main.ly', format: 'svg', timeoutMs: 300000};
        record('large', bars + 'bars/start', true, {});
        const r = await c.compile(request);
        record('large', bars + 'bars', succeeded(r), {status: r.status, errorKind: r.errorKind ?? null, ms: round(r.ms), pages: r.outputs.length, outputBytes: r.outputs.reduce((n, [, b]) => n + b.length, 0), peakLinearBytes: r.peak ?? null, ...(succeeded(r) ? {} : {logs: tail(r)})});
        c.dispose();
        if (!succeeded(r)) {
          const next = make();
          await sample(next, 'large', bars + 'bars/fresh-worker-next-job', 0, simple);
          next.dispose();
          break;
        }
      }
    },
    async session() {
      const c = make();
      let failures = 0, peak = 0;
      const times = [], started = now();
      for (let i = 0; i < plan.session; i++) {
        const r = await c.compile({files: [{path: 'main.ly', bytes: text(`\\version "2.26.0"\n\\score { { ${i % 2 ? "c'4" : "d'4"} e' f' g' } \\layout {} \\midi {} }`)}], entry: 'main.ly', format: 'svg'});
        if (!succeeded(r)) failures++; else times.push(r.ms);
        peak = Math.max(peak, r.peak ?? 0);
        if ((i + 1) % 25 === 0) record('session', 'progress', true, {trial: i + 1, ms: round(r.ms), failures});
      }
      const tenth = Math.max(1, Math.floor(times.length / 10));
      record('session', 'sequential', failures === 0, {jobs: plan.session, failures, ms: round(now() - started), p50Ms: round(percentile(times, 50)), p95Ms: round(percentile(times, 95)),
        firstTenthP50Ms: round(percentile(times.slice(0, tenth), 50)), lastTenthP50Ms: round(percentile(times.slice(-tenth), 50)), peakLinearBytes: peak || null, ...(c.raw ? {diagnostics: c.raw.getDiagnostics()} : {})});
      c.dispose();
    },
  };

  for (const name of scenarios) {
    if (only && !only.includes(name)) continue;
    record(name, 'scenario-start', true, {at: new Date().toISOString()});
    const stop = heartbeat();
    try {
      await run[name]();
    } catch (e) {
      record(name, 'scenario-exception', false, {error: String(e?.stack ?? e).slice(0, 800)});
    } finally {
      for (const adapter of [...open]) adapter.dispose();
    }
    record(name, 'ui-heartbeat', true, stop());
  }
}
