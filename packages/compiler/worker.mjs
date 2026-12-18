import {
  protocolVersion,
  lilypondVersion,
  envelope,
  normalizeRequest,
  allowedSchemeList,
  isTrustedDist,
} from './protocol.mjs';
import {loadEngine, runJob} from './engine.mjs';
import {applySync} from './snapshot.mjs';
let generation,
  engine,
  state = 'idle',
  snapshot = null;
const send = (type, fields = {}, transfer = []) =>
  self.postMessage(envelope(generation, type, fields), transfer);
self.onmessage = async ({data: m}) => {
  if (m?.type === 'init' && state === 'idle') {
    generation = m.generation;
    state = 'loading';
    try {
      if (m.version !== protocolVersion || !Number.isSafeInteger(generation) || generation < 1)
        throw Error('Protocol mismatch');
      const base = new URL(m.distURL);
      if (!isTrustedDist(base, new URL(self.location.href), allowedSchemeList(m.allowedSchemes)))
        throw Error('Invalid asset origin');
      if (
        m.module !== undefined &&
        !(
          m.module instanceof WebAssembly.Module &&
          typeof m.wasmSha256 === 'string' &&
          /^[a-f0-9]{64}$/.test(m.wasmSha256)
        )
      )
        throw Error('Invalid retained module');
      engine = await loadEngine(
        m.distURL,
        progress => send('progress', {progress}),
        undefined,
        m.module ? {module: m.module, sha256: m.wasmSha256} : undefined,
      );
      state = 'ready';
      // The compiled Module is shareable code, not an instance; the page may keep it for a later worker.
      try {
        send('ready', {
          lilypondVersion,
          moduleReused: engine.moduleReused,
          wasmSha256: engine.wasmSha256,
          module: engine.wasmModule,
        });
      } catch {
        send('ready', {lilypondVersion, moduleReused: engine.moduleReused});
      }
    } catch (e) {
      state = 'failed';
      send('fatal', {kind: e.kind ?? 'io', message: String(e)});
    }
    return;
  }
  if (
    m?.version !== protocolVersion ||
    m.generation !== generation ||
    m.type !== 'compile' ||
    state !== 'ready' ||
    !Number.isSafeInteger(m.sequence) ||
    m.sequence < 1
  ) {
    send('fatal', {kind: 'incompatibility', message: 'Unexpected protocol message'});
    return;
  }
  state = 'running';
  const started = performance.now(),
    jobId = m.request?.jobId,
    sequence = m.sequence;
  try {
    let r;
    if (m.sync) {
      const applied = applySync(snapshot, m.request, m.sync, sequence);
      r = applied.request;
      snapshot = applied.snapshot;
    } else {
      snapshot = null;
      r = normalizeRequest(m.request, jobId, false);
      if (r.projectId !== undefined) throw Error('Missing snapshot');
    }
    let peak = 0,
      complete = true,
      passes = 0;
    const timings = [];
    const result = await runJob(engine, r, (phase, sample) => {
      if (phase === 'pass') {
        timings.push(sample);
        passes++;
        if (!Number.isSafeInteger(sample.finalLinearBytes) || sample.finalLinearBytes <= 0)
          complete = false;
        else peak = Math.max(peak, sample.finalLinearBytes);
      }
    });
    state = 'ready';
    send(
      'result',
      {
        jobId,
        sequence,
        timings: {workerJobMs: performance.now() - started, passes: timings},
        ...(complete && passes && peak ? {linearMemory: {peakBytes: peak}} : {}),
        ...(m.sync ? {snapshotToken: sequence} : {}),
        ...result,
      },
      result.artifacts.map(a => a.bytes.buffer),
    );
  } catch (e) {
    state = 'failed';
    send('result', {
      jobId,
      sequence,
      status: 'runtime-error',
      errorKind: e.kind ?? 'worker-crash',
      logs: [String(e).slice(0, 4096)],
      artifacts: [],
    });
  }
};
