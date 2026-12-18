import {createCompiler} from './index.mjs';
import {CompilerError, normalizeRequest} from './protocol.mjs';

// One worker, one active job; exports are FIFO, preview is a single replaceable slot.
// The caller owns durable snapshots and may resubmit the latest complete snapshot on resume.
export function createScheduler(config) {
  const debounce = config.debounceMs ?? 150,
    maxJobs = config.maxPendingJobs ?? 4,
    maxBytes = config.maxPendingBytes ?? 48 * 1024 * 1024;
  for (const [n, min, max] of [
    [debounce, 0, 5000],
    [maxJobs, 1, 32],
    [maxBytes, 1, 128 * 1024 * 1024],
  ])
    if (!Number.isSafeInteger(n) || n < min || n > max)
      throw new CompilerError('input', 'Invalid scheduler limits');
  // Defaults keep the measured baseline: terminate a superseded preview, release everything on
  // suspension. 'adaptive' and keeping the Module in background are opt-in until device evidence.
  const policy = config.supersede ?? 'terminate',
    releaseOnSuspend = config.releaseModuleOnSuspend ?? true;
  if (
    !['adaptive', 'terminate', 'finish'].includes(policy) ||
    typeof releaseOnSuspend !== 'boolean'
  )
    throw new CompilerError('input', 'Invalid scheduler policy');
  const compiler = createCompiler({
    ...config,
    recycleAfterJobs: config.recycleAfterJobs ?? 50,
    recycleLinearBytes: config.recycleLinearBytes ?? 384 * 1024 * 1024,
  });
  let preview = null,
    exports = [],
    active = null,
    timer = null,
    seq = 0,
    closed = false,
    suspended = false,
    latest = 0;
  // Restart-cost model for superseded previews: last observed duration per project and
  // last observed new-worker load, with and without a reused compiled Module. Diagnostics only otherwise.
  const durations = new Map(),
    restart = {full: undefined, reused: undefined},
    decisions = {finish: 0, terminate: 0};
  const bytes = j => j?.bytes ?? 0;
  const pendingBytes = () => bytes(preview) + exports.reduce((n, j) => n + bytes(j), 0);
  const state = () => ({
    suspended,
    disposed: closed,
    active: active?.kind ?? null,
    pendingJobs: exports.length + Number(!!preview),
    pendingBytes: pendingBytes(),
  });
  const emit = () => {
    const s = state();
    queueMicrotask(() => {
      try {
        config.onState?.(s);
      } catch {
        /* observer isolation */
      }
    });
  };
  const clear = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };
  function settle(j, outcome, result) {
    if (j.settled) return;
    j.settled = true;
    j.signal?.removeEventListener('abort', j.abort);
    j.resolve({
      outcome,
      jobId: j.request.jobId,
      revision: j.request.revision,
      ...(result ? {result} : {}),
    });
  }
  function stop(j, outcome, reason = outcome) {
    if (preview === j) preview = null;
    exports = exports.filter(x => x !== j);
    if (active === j) {
      j.discard = outcome;
      compiler.cancel(j.request.jobId, reason);
    }
    settle(j, outcome);
    emit();
    pump();
  }
  // A superseded preview cannot be interrupted inside native code: terminating it costs a new
  // worker (asset load and, without a retained Module, Wasm compilation). Let it finish, discarding
  // its result, only when its expected remaining time is known and not above that cost; bound the
  // wait so an overrun is still terminated. Unknown estimates keep the original hard termination.
  function restartCost() {
    const d = compiler.getDiagnostics();
    return d.retainedModule ? (restart.reused ?? restart.full) : restart.full;
  }
  function worthFinishing(j) {
    if (policy === 'finish') return {wait: j.request.timeoutMs};
    if (policy !== 'adaptive') return null;
    const expected = durations.get(j.request.projectId),
      cost = restartCost(),
      elapsed = performance.now() - j.started;
    if (
      expected === undefined ||
      cost === undefined ||
      elapsed > expected ||
      expected - elapsed > cost
    )
      return null;
    return {wait: Math.ceil(expected - elapsed + cost)};
  }
  function supersedeActive() {
    const j = active;
    if (j?.kind !== 'preview' || j.done) return; // done: result received, release pending
    const finish = worthFinishing(j);
    if (!finish) {
      decisions.terminate++;
      stop(j, 'superseded', 'supersede');
      return;
    }
    if (j.settled) return;
    decisions.finish++;
    settle(j, 'superseded');
    j.discard = 'superseded';
    j.finishTimer = setTimeout(() => {
      if (active === j) stop(j, 'superseded', 'supersede-overrun');
    }, finish.wait);
    emit();
  }
  function observe(j, result) {
    const t = result?.timings;
    if (t && t.workerWasReady === false && Number.isFinite(t.preloadMs))
      restart[t.moduleReused ? 'reused' : 'full'] = t.preloadMs;
    if (
      j.kind === 'preview' &&
      j.request.projectId !== undefined &&
      ['succeeded', 'succeeded-with-warnings', 'failed'].includes(result?.status)
    ) {
      // Job time only: a cold start's load is the restart cost, not part of the preview's duration.
      durations.delete(j.request.projectId);
      durations.set(
        j.request.projectId,
        Math.max(
          0,
          performance.now() -
            j.started -
            (t && t.workerWasReady === false && Number.isFinite(t.preloadMs) ? t.preloadMs : 0),
        ),
      );
      if (durations.size > 32) durations.delete(durations.keys().next().value);
    }
  }
  function pump() {
    clear();
    if (closed || suspended || active) return;
    const j = exports.shift() ?? preview;
    if (!j) {
      emit();
      return;
    }
    if (j.kind === 'preview') {
      const wait = j.notBefore - Date.now();
      if (wait > 0) {
        timer = setTimeout(pump, wait);
        emit();
        return;
      }
      preview = null;
    }
    active = j;
    j.started = performance.now();
    emit();
    const deadline = Date.now() + j.request.timeoutMs,
      monotonicDeadline = performance.now() + j.request.timeoutMs;
    const compilation = compiler.compile(j.request);
    // Compiler synchronously owns the normalized snapshot. Drop the scheduler
    // copy while active; retain only metadata for correlation and cancellation.
    j.request = {...j.request, files: []};
    j.bytes = 0;
    compilation
      .then(
        result => {
          j.done = true;
          observe(j, result);
          if (j.discard) return;
          if (j.kind === 'preview' && j.id !== latest) settle(j, 'superseded');
          // A timer can be delayed across a page freeze: never publish a late artifact.
          else if (
            (Date.now() > deadline || performance.now() > monotonicDeadline) &&
            result.status !== 'timed-out'
          ) {
            compiler.reset();
            settle(j, 'completed', {
              ...result,
              status: 'timed-out',
              errorKind: 'timeout',
              artifacts: [],
              logs: ['Compilation deadline exceeded'],
              diagnostics: [],
            });
          } else if (result.revision !== j.request.revision || result.jobId !== j.request.jobId) {
            settle(j, 'cancelled');
          } else settle(j, 'completed', result);
        },
        e => {
          if (!j.settled) {
            j.settled = true;
            j.signal?.removeEventListener('abort', j.abort);
            j.reject(e);
          }
        },
      )
      .finally(() => {
        clearTimeout(j.finishTimer);
        if (active === j) active = null;
        emit();
        pump();
      });
  }
  function submit(kind, request, signal) {
    if (closed) return Promise.reject(new CompilerError('cancelled', 'Scheduler disposed'));
    let r;
    const id = ++seq;
    try {
      r = normalizeRequest(request, request?.jobId ?? 'scheduled-' + id, false);
      if (kind === 'preview' && (!r.projectId || !r.revision))
        throw new CompilerError('input', 'Preview requires projectId and revision');
      const size = r.files.reduce((n, f) => n + f.bytes.byteLength, 0);
      const replace = kind === 'preview' ? preview : null;
      if (
        exports.length + Number(!!preview) - Number(!!replace) >= maxJobs ||
        pendingBytes() - bytes(replace) + size > maxBytes
      )
        throw new CompilerError('resource', 'Scheduler backpressure: pending job/byte limit');
      if (signal?.aborted)
        return Promise.resolve({outcome: 'cancelled', jobId: r.jobId, revision: r.revision});
      // Copy accepted snapshots on submission; later edits cannot mutate a queued revision.
      r = normalizeRequest(r, r.jobId);
      return new Promise((resolve, reject) => {
        const j = {
          id,
          kind,
          request: r,
          bytes: size,
          notBefore: Date.now() + debounce,
          resolve,
          reject,
          signal,
        };
        j.abort = () => stop(j, 'cancelled');
        signal?.addEventListener('abort', j.abort, {once: true});
        if (kind === 'preview') {
          latest = id;
          if (preview) settle(preview, 'superseded');
          preview = j;
          supersedeActive();
        } else {
          exports.push(j);
          supersedeActive();
        }
        emit();
        pump();
      });
    } catch (e) {
      return Promise.reject(e);
    }
  }
  function suspend() {
    if (closed || suspended) return;
    suspended = true;
    clear();
    // A real worker termination, not a background timer. Exports are never silently retried.
    if (active) stop(active, 'cancelled', 'suspend');
    compiler.reset('suspend');
    if (releaseOnSuspend) compiler.releaseModule();
    emit();
  }
  function resume() {
    if (closed || !suspended) return;
    suspended = false;
    emit();
    pump();
  }
  const doc = globalThis.document,
    win = globalThis.window;
  const visibility = () => (doc?.visibilityState === 'hidden' ? suspend() : resume());
  const hide = () => suspend(),
    show = () => visibility();
  if (config.observeVisibility !== false) {
    doc?.addEventListener('visibilitychange', visibility);
    win?.addEventListener('pagehide', hide);
    win?.addEventListener('pageshow', show);
    visibility();
  }
  return Object.freeze({
    preview: (r, s) => submit('preview', r, s),
    export: (r, s) => submit('export', r, s),
    suspend,
    resume,
    getState: state,
    getDiagnostics: () => ({
      ...compiler.getDiagnostics(),
      supersede: {policy, ...decisions},
      restartEstimateMs: {...restart},
    }),
    cancel() {
      if (active) stop(active, 'cancelled');
      if (preview) {
        settle(preview, 'cancelled');
        preview = null;
      }
      for (const j of exports) settle(j, 'cancelled');
      exports = [];
      clear();
      emit();
    },
    dispose() {
      if (closed) return;
      closed = true;
      clear();
      if (active) stop(active, 'cancelled');
      if (preview) settle(preview, 'cancelled');
      preview = null;
      for (const j of exports) settle(j, 'cancelled');
      exports = [];
      compiler.dispose();
      doc?.removeEventListener('visibilitychange', visibility);
      win?.removeEventListener('pagehide', hide);
      win?.removeEventListener('pageshow', show);
      emit();
    },
  });
}
