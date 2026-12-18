import {normalizeRequest, limits} from './protocol.mjs';
const DB = 'lilyforge-projects-v1';
const MAX_JSON = limits.maxInputBytes * 6 + 1024 * 1024;
const encoder = new TextEncoder();
// A deliberately text-only portable snapshot for the demo. No live filesystem mounts.
export function validateProject(value) {
  if (
    value?.schemaVersion !== 1 ||
    !Array.isArray(value.files) ||
    value.files.length > limits.maxFiles ||
    value.entry !== 'score.ly' ||
    typeof value.active !== 'string'
  )
    throw Error('Unsupported project snapshot');
  const files = value.files.map(f => {
    if (
      typeof f?.path !== 'string' ||
      !/^[-\w.]+\.(ly|ily)$/.test(f.path) ||
      typeof f.text !== 'string'
    )
      throw Error('Invalid demo project file');
    return {path: f.path, text: f.text};
  });
  const result = normalizeRequest(
    {
      entry: value.entry,
      files: files.map(f => ({path: f.path, bytes: encoder.encode(f.text)})),
      formats: ['svg'],
      pointAndClick: false,
      timeoutMs: 1000,
    },
    'snapshot',
    false,
  );
  if (!result.files.some(f => f.path === value.active)) throw Error('Invalid active file');
  return {schemaVersion: 1, entry: 'score.ly', active: value.active, files};
}
export function parseProject(text) {
  if (typeof text !== 'string' || text.length > MAX_JSON || encoder.encode(text).length > MAX_JSON)
    throw Error('Project export size limit');
  return validateProject(JSON.parse(text));
}
async function database() {
  if (!globalThis.indexedDB) throw Error('IndexedDB unavailable; use project export');
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('snapshots');
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('Project database blocked'));
    req.onsuccess = () => resolve(req.result);
  });
}
async function transaction(mode, operation) {
  const db = await database();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('snapshots', mode);
      const req = operation(tx.objectStore('snapshots'));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = () => reject(tx.error ?? Error('Project transaction aborted'));
      tx.onerror = () => reject(tx.error ?? Error('Project transaction failed'));
    });
  } finally {
    db.close();
  }
}
export async function saveProject(value) {
  const snapshot = validateProject(value);
  await transaction('readwrite', store => store.put(snapshot, 'demo'));
}
export async function loadProject() {
  const value = await transaction('readonly', store => store.get('demo'));
  return value === undefined ? null : validateProject(value);
}
