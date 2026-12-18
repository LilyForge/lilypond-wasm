// WebAssembly memory capability probe for native WebViews and mobile browsers (phase 10).
// Uses a minimal module with the engine's own memory declaration (read from dist/lilypond.wasm),
// never the engine itself. Reports; thresholds below are the probe's own targets, not a release gate.
const KEY = 'lilyforge-memory-probe';
const out = document.querySelector('#result'), previous = document.querySelector('#previous');
const params = new URLSearchParams(location.search);
const int = (name, fallback, min, max) => { const v = Number(params.get(name) ?? fallback); if (!Number.isInteger(v) || v < min || v > max) throw Error('Invalid ' + name); return v; };
const PAGE = 65536, MiB = 1024 * 1024;

const leb = n => { const b = []; do { let x = n & 0x7f; n >>>= 7; if (n) x |= 0x80; b.push(x); } while (n); return b; };
const section = (id, body) => [id, ...leb(body.length), ...body];
function moduleBytes(initial, maximum) {
  const limits = maximum === null ? [0, ...leb(initial)] : [1, ...leb(initial), ...leb(maximum)];
  const exp = [1, 6, ...new TextEncoder().encode('memory'), 2, 0];
  return new Uint8Array([0, 0x61, 0x73, 0x6d, 1, 0, 0, 0, ...section(5, [1, ...limits]), ...section(7, exp)]);
}
function readLeb(b, i) { let r = 0, s = 0, x; do { x = b[i++]; r += (x & 0x7f) * 2 ** s; s += 7; } while (x & 0x80); return [r, i]; }
function declaredMemory(b) {
  // Memory section (5) or an imported memory (2); returns {initial, maximum} in pages.
  let i = 8;
  while (i < b.length) {
    const id = b[i]; let [size, j] = readLeb(b, i + 1); const end = j + size;
    if (id === 5) { let [, k] = readLeb(b, j); const flags = b[k++]; let initial, maximum = null; [initial, k] = readLeb(b, k); if (flags & 1) [maximum] = readLeb(b, k); return {initial, maximum, source: 'memory section'}; }
    if (id === 2) {
      let [count, k] = readLeb(b, j);
      for (let n = 0; n < count; n++) {
        for (let s = 0; s < 2; s++) { let len; [len, k] = readLeb(b, k); k += len; }
        const kind = b[k++];
        if (kind === 0) [, k] = readLeb(b, k);
        else if (kind === 1) { k++; const f = b[k++]; [, k] = readLeb(b, k); if (f & 1) [, k] = readLeb(b, k); }
        else if (kind === 2) { const f = b[k++]; let initial, maximum = null; [initial, k] = readLeb(b, k); if (f & 1) [maximum, k] = readLeb(b, k); return {initial, maximum, source: 'imported memory'}; }
        else if (kind === 3) k += 2; else if (kind === 4) { k++; [, k] = readLeb(b, k); }
      }
    }
    i = end;
  }
  return null;
}
const save = r => { try { localStorage.setItem(KEY, JSON.stringify({...r, savedAt: new Date().toISOString()})); } catch {} };
const touch = (memory, fromBytes) => { const v = new Uint8Array(memory.buffer); for (let p = fromBytes; p < v.length; p += 4096) v[p] = 1; };
const tick = () => new Promise(r => setTimeout(r, 0));

const report = {probe: 'memory', version: 1, userAgent: navigator.userAgent, deviceMemoryGiB: navigator.deviceMemory ?? null,
  crossOriginIsolated: globalThis.crossOriginIsolated ?? null, started: new Date().toISOString(), steps: []};
try {
  const prior = localStorage.getItem(KEY);
  if (prior) previous.textContent = 'Previous run (last saved state):\n' + prior;
} catch {}
try {
  const ceilingMiB = int('ceilingMiB', 1024, 64, 4096), instances = int('instances', 12, 1, 64), held = int('held', 3, 1, 16);
  report.parameters = {ceilingMiB, instances, held};
  let declared = null;
  try { declared = declaredMemory(new Uint8Array(await (await fetch(new URL('./dist/lilypond.wasm', location.href), {credentials: 'same-origin'})).arrayBuffer())); } catch (e) { report.declarationError = String(e); }
  report.declared = declared ?? {initial: 2048, maximum: 65536, source: 'default (engine not readable)'};
  const {initial, maximum} = report.declared;
  report.declaredMiB = {initial: initial * PAGE / MiB, maximum: maximum === null ? null : maximum * PAGE / MiB};
  const bytes = moduleBytes(initial, maximum);
  const instantiate = async () => (await WebAssembly.instantiate(bytes)).instance.exports.memory;

  // 1. The engine's declaration is accepted at all.
  let t = performance.now();
  try { const m = await instantiate(); touch(m, m.buffer.byteLength - 4096); report.declaration = {ok: true, ms: performance.now() - t}; }
  catch (e) { report.declaration = {ok: false, error: String(e)}; }
  save(report);
  // 2. Fresh instance per pass, previous one dropped (what the engine does).
  const seq = {attempted: instances, ok: 0, failures: []};
  for (let n = 0; n < instances; n++) {
    try { const m = await instantiate(); new Uint8Array(m.buffer)[0] = 1; seq.ok++; } catch (e) { seq.failures.push({n, error: String(e)}); }
    await tick();
  }
  report.sequential = seq; save(report);
  // 3. Several instances alive together (e.g. a superseded pass not yet collected).
  const alive = [], live = {target: held, ok: 0};
  for (let n = 0; n < held; n++) { try { alive.push(await instantiate()); live.ok++; } catch (e) { live.error = String(e); break; } }
  alive.length = 0; report.held = live; save(report);
  // 4. Growth with touched pages up to the ceiling (bounded by the declared maximum).
  const limitPages = Math.min(maximum ?? 65536, ceilingMiB * MiB / PAGE);
  const growth = {ceilingMiB, reachedMiB: 0, ok: false};
  try {
    const m = await instantiate(); touch(m, 0);
    growth.reachedMiB = m.buffer.byteLength / MiB;
    const step = 1024; // 64 MiB
    t = performance.now();
    while (m.buffer.byteLength / PAGE < limitPages) {
      const before = m.buffer.byteLength;
      const delta = Math.min(step, limitPages - before / PAGE);
      try { m.grow(delta); } catch (e) { growth.error = String(e); break; }
      touch(m, before);
      growth.reachedMiB = m.buffer.byteLength / MiB;
      report.growth = growth; save(report);
      await tick();
    }
    growth.ms = performance.now() - t;
    growth.ok = m.buffer.byteLength / PAGE >= limitPages;
  } catch (e) { growth.error = String(e); }
  report.growth = growth;
  report.finished = new Date().toISOString();
  const ok = report.declaration.ok && seq.failures.length === 0 && live.ok === held && growth.ok;
  out.dataset.status = ok ? 'PASS' : 'FAIL';
} catch (e) { report.error = String(e); out.dataset.status = 'FAIL'; }
finally { save(report); out.textContent = JSON.stringify(report, null, 2); }
