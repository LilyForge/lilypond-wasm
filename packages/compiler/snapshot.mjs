import {CompilerError, normalizeRequest, relativePath, limits} from './protocol.mjs';
const fail = message => {
  throw new CompilerError('input', message);
};
const same = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
const bytes = files => files.reduce((n, f) => n + f.bytes.byteLength, 0);
// The controller owns normalized copies; only changed, independently copied buffers transfer.
export function makeSync(previous, request, token) {
  const incremental = previous?.projectId === request.projectId;
  const before = new Map(incremental ? previous.files.map(f => [f.path, f.bytes]) : []);
  const after = new Set(request.files.map(f => f.path));
  const changed = request.files.filter(
    f => !before.has(f.path) || !same(before.get(f.path), f.bytes),
  );
  const removed = [...before.keys()].filter(p => !after.has(p));
  const sync = {
    mode: incremental ? 'diff' : 'full',
    base: incremental ? previous.token : null,
    token,
    changed: changed.map(f => ({path: f.path, bytes: new Uint8Array(f.bytes)})),
    removed,
  };
  return {
    sync,
    metrics: {
      mode: sync.mode,
      inputBytes: bytes(request.files),
      transferredBytes: bytes(changed),
      changedFiles: changed.length,
      removedFiles: removed.length,
    },
  };
}
// Build and validate a candidate before replacing the worker's previous revision.
export function applySync(previous, metadata, sync, token) {
  if (
    !metadata?.projectId ||
    !sync ||
    sync.token !== token ||
    !Number.isSafeInteger(token) ||
    token < 1 ||
    !Array.isArray(sync.changed) ||
    !Array.isArray(sync.removed) ||
    sync.changed.length > limits.maxFiles ||
    sync.removed.length > limits.maxFiles
  )
    fail('Invalid snapshot envelope');
  if (sync.mode !== 'full' && sync.mode !== 'diff') fail('Invalid snapshot mode');
  if (
    sync.mode === 'diff' &&
    (!previous ||
      previous.projectId !== metadata.projectId ||
      previous.token !== sync.base ||
      token <= previous.token)
  )
    fail('Snapshot base mismatch');
  if (sync.mode === 'full' && (sync.base !== null || sync.removed.length))
    fail('Invalid full snapshot');
  const next = new Map(sync.mode === 'diff' ? previous.files.map(f => [f.path, f]) : []);
  const seen = new Set();
  for (const p of sync.removed) {
    relativePath(p);
    if (seen.has(p) || !next.delete(p)) fail('Invalid snapshot deletion');
    seen.add(p);
  }
  for (const f of sync.changed) {
    const p = relativePath(f?.path);
    if (seen.has(p)) fail('Duplicate snapshot operation');
    seen.add(p);
    next.set(p, f);
  }
  const request = normalizeRequest({...metadata, files: [...next.values()]}, metadata.jobId, false);
  return {request, snapshot: {projectId: request.projectId, token, files: request.files}};
}
