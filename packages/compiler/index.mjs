import {
  CompilerError,
  protocolVersion,
  lilypondVersion,
  formats,
  limits,
  normalizeRequest,
  envelope,
  diagnostics,
  relativePath,
  allowedSchemeList,
  isTrustedDist,
} from './protocol.mjs';
import {makeSync} from './snapshot.mjs';
export {CompilerError, protocolVersion};
export {createScheduler} from './scheduler.mjs';
export function createCompiler(config) {
  const schemes = allowedSchemeList(config.allowedSchemes);
  const page = globalThis.location?.href ? new URL(globalThis.location.href) : null;
  let dist;
  try {
    dist = new URL(config.distURL, page ?? undefined);
  } catch {
    dist = null;
  }
  if (!page || !dist || !isTrustedDist(dist, page, schemes))
    throw new CompilerError(
      'input',
      'Expected same-origin dist directory URL ending in / with an allowed scheme',
    );
  const preloadTimeout = config.preloadTimeoutMs ?? 120000;
  if (!Number.isInteger(preloadTimeout) || preloadTimeout < 1 || preloadTimeout > 300000)
    throw new CompilerError('input', 'Invalid preload timeout');
  const maxJobs = config.recycleAfterJobs ?? 0,
    maxLinear = config.recycleLinearBytes ?? 0;
  if (
    !Number.isSafeInteger(maxJobs) ||
    maxJobs < 0 ||
    !Number.isSafeInteger(maxLinear) ||
    maxLinear < 0
  )
    throw new CompilerError('input', 'Invalid recycling threshold');
  if (config.retainModule !== undefined && typeof config.retainModule !== 'boolean')
    throw new CompilerError('input', 'Invalid retainModule');
  const retainModule = config.retainModule ?? true;
  let jobs = 0,
    retained = null,
    lastModuleReused = false;
  // Diagnostics only: counts worker lifetimes and why they ended; no timers, no payload data.
  const stats = {workerStarts: 0, moduleReuses: 0, terminations: {}};
  let worker = null,
    generation = 0,
    sequence = 0,
    active = null,
    loading = null,
    ready = false,
    disposed = false,
    snapshot = null;
  const error = (kind, message) => new CompilerError(kind, message);
  function drop(reason) {
    jobs = 0;
    snapshot = null;
    generation++;
    if (worker) {
      stats.terminations[reason] = (stats.terminations[reason] ?? 0) + 1;
      worker.terminate();
      worker = null;
    }
    ready = false;
  }
  function finishLoad(err) {
    if (!loading) return;
    const p = loading;
    loading = null;
    clearTimeout(p.timer);
    p.cleanup();
    if (err) p.reject(err);
    else {
      ready = true;
      p.resolve();
    }
  }
  function finishJob(status, kind, message, result) {
    if (!active) return;
    const a = active;
    active = null;
    clearTimeout(a.timer);
    a.cleanup();
    const logs = result?.logs ?? (message ? [message] : []);
    a.resolve({
      jobId: a.request.jobId,
      revision: a.request.revision,
      lilypondVersion,
      status,
      errorKind: kind,
      exitCode: result?.exitCode,
      logs,
      diagnostics: diagnostics(logs),
      artifacts: result?.artifacts ?? [],
      ...(a.metrics && result?.snapshotToken === a.sequence ? {synchronization: a.metrics} : {}),
      ...(result?.linearMemory ? {linearMemory: result.linearMemory} : {}),
      ...(result?.timings
        ? {
            timings: {
              workerWasReady: a.workerWasReady,
              preloadMs: a.preloadMs,
              ...(a.workerWasReady ? {} : {moduleReused: a.moduleReused}),
              ...result.timings,
            },
          }
        : {}),
      elapsedMs: performance.now() - a.start,
    });
  }
  function reset(kind, message, reason = kind) {
    if (kind === 'incompatibility') retained = null;
    drop(reason);
    finishLoad(error(kind, message));
    finishJob(
      kind === 'cancelled' ? 'cancelled' : kind === 'timeout' ? 'timed-out' : 'runtime-error',
      kind,
      message,
    );
  }
  function spawn() {
    const w = new Worker(new URL('./worker.mjs', import.meta.url), {type: 'module'});
    worker = w;
    const g = ++generation;
    stats.workerStarts++;
    w.onerror = e => {
      if (worker === w) {
        e.preventDefault?.();
        reset('worker-crash', e.message || 'Worker error');
      }
    };
    w.onmessageerror = () => {
      if (worker === w) reset('worker-crash', 'Worker message decoding failed');
    };
    w.onmessage = ({data: m}) => {
      if (worker !== w || generation !== g) return;
      if (m?.version !== protocolVersion || m.generation !== g) {
        reset('incompatibility', 'Invalid worker protocol');
        return;
      }
      if (m.type === 'progress' && loading) {
        try {
          config.onProgress?.(m.progress);
        } catch {
          /* observer cannot break lifecycle */
        }
        return;
      }
      if (m.type === 'ready' && loading) {
        if (
          m.lilypondVersion !== lilypondVersion ||
          (m.moduleReused !== undefined && typeof m.moduleReused !== 'boolean')
        ) {
          reset('incompatibility', 'Wrong LilyPond version or ready message');
          return;
        }
        lastModuleReused = m.moduleReused === true;
        if (lastModuleReused) stats.moduleReuses++;
        // The latest loaded engine defines retention; anything else would be stale or unverifiable.
        retained =
          retainModule &&
          m.module instanceof WebAssembly.Module &&
          typeof m.wasmSha256 === 'string' &&
          /^[a-f0-9]{64}$/.test(m.wasmSha256)
            ? {module: m.module, sha256: m.wasmSha256}
            : null;
        finishLoad();
        return;
      }
      if (m.type === 'fatal') {
        reset(m.kind ?? 'worker-crash', String(m.message));
        return;
      }
      if (
        m.type === 'result' &&
        active &&
        m.jobId === active.request.jobId &&
        m.sequence === active.sequence
      ) {
        if (
          !Array.isArray(m.logs) ||
          !Array.isArray(m.artifacts) ||
          !['succeeded', 'succeeded-with-warnings', 'failed', 'runtime-error'].includes(m.status)
        ) {
          reset('incompatibility', 'Malformed result');
          return;
        }
        let logBytes = 0,
          outputBytes = 0;
        const encoder = new TextEncoder(),
          paths = new Set();
        try {
          if (m.logs.length > 16385 || m.artifacts.length > limits.maxOutputs)
            throw Error('Result count limit');
          for (const log of m.logs) {
            if (
              typeof log !== 'string' ||
              (logBytes += encoder.encode(log).byteLength + 1) > limits.maxLogBytes + 128
            )
              throw Error('Invalid result log');
          }
          for (const a of m.artifacts) {
            if (
              !a ||
              typeof a.path !== 'string' ||
              a.path.includes('/') ||
              relativePath(a.path) !== a.path ||
              paths.has(a.path) ||
              !active.request.formats.includes(a.format) ||
              a.mime !==
                {svg: 'image/svg+xml', pdf: 'application/pdf', midi: 'audio/midi'}[a.format] ||
              !(a.bytes instanceof Uint8Array) ||
              (outputBytes += a.bytes.byteLength) > limits.maxOutputBytes
            )
              throw Error('Invalid result artifact');
            paths.add(a.path);
          }
        } catch (e) {
          reset('incompatibility', String(e));
          return;
        }
        if (
          m.linearMemory !== undefined &&
          (!Number.isSafeInteger(m.linearMemory.peakBytes) || m.linearMemory.peakBytes <= 0)
        ) {
          reset('incompatibility', 'Invalid memory observation');
          return;
        }
        const recycle =
          m.status === 'runtime-error'
            ? 'runtime-error'
            : ++jobs >= maxJobs && maxJobs > 0
              ? 'recycle-jobs'
              : maxLinear > 0 && (!m.linearMemory || m.linearMemory.peakBytes >= maxLinear)
                ? 'recycle-memory'
                : null;
        if (m.status === 'runtime-error') drop('runtime-error');
        else if (active.request.projectId !== undefined) {
          if (m.snapshotToken !== active.sequence) {
            reset('incompatibility', 'Snapshot acknowledgement mismatch');
            return;
          }
          snapshot = {
            projectId: active.request.projectId,
            token: active.sequence,
            files: active.request.files,
          };
        } else snapshot = null;
        finishJob(m.status, m.errorKind, undefined, m);
        if (recycle) drop(recycle);
        return;
      }
      // A stale job result cannot settle the current request.
    };
    return w;
  }
  function preload(signal) {
    if (disposed) return Promise.reject(error('cancelled', 'Compiler disposed'));
    if (signal?.aborted) return Promise.reject(error('cancelled', 'Preload aborted'));
    if (ready) return Promise.resolve();
    if (loading) {
      if (signal)
        return Promise.reject(
          error('input', 'Preload already active; concurrent abortable preload is not supported'),
        );
      return loading.promise;
    }
    let resolve, reject;
    const promise = new Promise((a, b) => {
      resolve = a;
      reject = b;
    });
    const abort = () => reset('cancelled', 'Preload aborted');
    loading = {
      promise,
      resolve,
      reject,
      cleanup: () => signal?.removeEventListener('abort', abort),
      timer: setTimeout(() => reset('timeout', 'Preload timed out'), preloadTimeout),
    };
    signal?.addEventListener('abort', abort, {once: true});
    try {
      const w = spawn();
      // A retained Module is only offered; the worker uses it solely if the manifest digest matches.
      if (retained) {
        try {
          w.postMessage(
            envelope(generation, 'init', {
              distURL: dist.href,
              allowedSchemes: [...schemes],
              module: retained.module,
              wasmSha256: retained.sha256,
            }),
          );
        } catch {
          retained = null;
          w.postMessage(
            envelope(generation, 'init', {distURL: dist.href, allowedSchemes: [...schemes]}),
          );
        }
      } else
        w.postMessage(
          envelope(generation, 'init', {distURL: dist.href, allowedSchemes: [...schemes]}),
        );
    } catch (e) {
      reset('worker-crash', String(e));
    }
    return promise;
  }
  function compile(request, signal) {
    if (disposed) return Promise.reject(error('cancelled', 'Compiler disposed'));
    if (active)
      return Promise.reject(error('input', 'Compiler busy; cancel or await the active job'));
    let r;
    try {
      r = normalizeRequest(request, request?.jobId ?? `job-${++sequence}`);
    } catch (e) {
      return Promise.reject(e);
    }
    const start = performance.now();
    return new Promise(resolve => {
      const a = {
        request: r,
        sequence: ++sequence,
        start,
        workerWasReady: ready,
        resolve,
        cleanup: () => signal?.removeEventListener('abort', abort),
        timer: null,
      };
      const abort = () => {
        if (active === a) reset('cancelled', 'Job cancelled');
      };
      active = a;
      a.timer = setTimeout(() => {
        if (active === a) reset('timeout', 'Compilation deadline exceeded');
      }, r.timeoutMs);
      if (signal?.aborted) {
        abort();
        return;
      }
      signal?.addEventListener('abort', abort, {once: true});
      preload().then(
        () => {
          if (active !== a || disposed) return;
          a.preloadMs = performance.now() - start;
          a.moduleReused = lastModuleReused;
          try {
            if (r.projectId !== undefined) {
              const {sync, metrics} = makeSync(snapshot, r, a.sequence);
              a.metrics = metrics;
              const {files, ...metadata} = r;
              worker.postMessage(
                envelope(generation, 'compile', {request: metadata, sequence: a.sequence, sync}),
                sync.changed.map(f => f.bytes.buffer),
              );
            } else {
              snapshot = null;
              worker.postMessage(
                envelope(generation, 'compile', {request: r, sequence: a.sequence}),
                r.files.map(f => f.bytes.buffer),
              );
            }
          } catch (e) {
            reset('worker-crash', String(e));
          }
        },
        e => {
          if (active === a) reset(e.kind ?? 'io', String(e));
        },
      );
    });
  }
  return Object.freeze({
    preload,
    compile,
    reset(reason) {
      if (!disposed)
        reset(
          'cancelled',
          'Worker recycled',
          typeof reason === 'string' && /^[a-z-]{1,32}$/.test(reason) ? reason : 'reset',
        );
    },
    cancel(jobId, reason) {
      if (!active || (jobId !== undefined && jobId !== active.request.jobId)) return false;
      reset(
        'cancelled',
        'Job cancelled',
        typeof reason === 'string' && /^[a-z-]{1,32}$/.test(reason) ? reason : 'cancelled',
      );
      return true;
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      retained = null;
      reset('cancelled', 'Compiler disposed', 'dispose');
    },
    releaseModule() {
      retained = null;
    },
    getDiagnostics() {
      return {
        workerStarts: stats.workerStarts,
        moduleReuses: stats.moduleReuses,
        retainedModule: !!retained,
        terminations: {...stats.terminations},
      };
    },
    getCapabilities() {
      return {protocolVersion, lilypondVersion, formats, ...limits};
    },
  });
}
