// Harness page: runs suite.mjs, persists every record at once (a killed tab keeps its
// evidence), and exports locally. URL fragment options (query strings are refused by the
// offline service worker): #auto=1&profile=quick&device=x&engine=reference&only=a,b&run=id&offline=1
import {createCompiler, createScheduler} from './packages/compiler/index.mjs';
import {runSuite, environment} from './suite.mjs';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.hash.slice(1));
const KEY = 'lilyforge-phase10';
const load = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
let state = load();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { $('status').textContent = 'Cannot persist results: ' + e; } };
const api = (globalThis.__phase10 = {done: false, state: () => state});

function show() {
  $('out').value = state ? JSON.stringify(state, null, 1) : '';
}
function line(r) {
  const div = document.createElement('div');
  if (!r.ok) div.className = 'bad';
  div.textContent = `${r.ok ? 'ok  ' : 'FAIL'} ${r.engine ?? ''} ${r.scenario} ${r.case}${r.trial === undefined ? '' : ' #' + r.trial}${r.ms === undefined ? '' : ' ' + r.ms + ' ms'}`;
  $('log').prepend(div);
}
function emit(record) {
  if (!state) return;
  const row = {t: Math.round(performance.now()), ...record};
  state.records.push(row);
  save();
  line(row);
}

// Page lifecycle observations (background/foreground, freeze, rotation).
for (const type of ['visibilitychange', 'pagehide', 'pageshow', 'freeze', 'resume', 'online', 'offline']) {
  (type === 'visibilitychange' || type === 'freeze' || type === 'resume' ? document : window).addEventListener(type, () => {
    if (state?.running) emit({scenario: 'lifecycle', case: type, ok: true, visibility: document.visibilityState, at: new Date().toISOString()});
  });
}
window.addEventListener('orientationchange', () => state?.running && emit({scenario: 'lifecycle', case: 'orientationchange', ok: true, viewport: [innerWidth, innerHeight]}));

export async function install() {
  if (!isSecureContext || !navigator.serviceWorker) throw Error('Offline install needs a secure context with service workers');
  const scope = new URL('./', location.href), started = performance.now();
  if (!navigator.serviceWorker.controller) {
    const controlled = new Promise((resolve, reject) => {
      navigator.serviceWorker.addEventListener('controllerchange', resolve, {once: true});
      setTimeout(() => reject(Error('Service worker did not take control within 300 s')), 300000);
    });
    const registration = await navigator.serviceWorker.register(new URL('sw.js', scope), {scope: scope.href, updateViaCache: 'none'});
    // A failed install (interrupted download, bad bytes, quota) ends as "redundant".
    const failed = new Promise((_, reject) => {
      const worker = registration.installing;
      const check = () => worker?.state === 'redundant' && reject(Error('Offline installation failed (download interrupted or storage refused)'));
      worker?.addEventListener('statechange', check);
      check();
    });
    if (!navigator.serviceWorker.controller) await Promise.race([controlled, failed]);
  }
  const reply = await new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => reject(Error('Offline verification timed out')), 180000);
    channel.port1.onmessage = e => { clearTimeout(timer); resolve(e.data); };
    navigator.serviceWorker.controller.postMessage({type: 'offline-status'}, [channel.port2]);
  });
  if (!reply?.ready) throw Error(reply?.message ?? 'Not offline ready');
  // Firefox asks the user before granting persistence: never block the installation on it.
  const persisted = await Promise.race([navigator.storage?.persist?.().catch(() => null), new Promise(r => setTimeout(() => r(null), 3000))]);
  return {ms: Math.round(performance.now() - started), release: reply.release, bytes: reply.bytes, persisted: persisted ?? null};
}
// recover.mjs is the only resource the service worker passes to the network.
async function originReachable() {
  try { return (await fetch('./recover.mjs', {cache: 'no-store', signal: AbortSignal.timeout(5000)})).ok; } catch { return false; }
}

async function start() {
  if (state?.running) state.records.push({scenario: 'lifecycle', case: 'previous-run-interrupted', ok: false, run: state.run});
  const interrupted = state?.running ? state : null;
  const engine = params.get('engine') ?? 'candidate';
  state = {
    schema: 1,
    run: params.get('run') ?? `p10-${Date.now().toString(36)}-${Array.from(crypto.getRandomValues(new Uint8Array(3)), x => x.toString(16).padStart(2, '0')).join('')}`,
    device: $('device').value || params.get('device') || 'unlabelled',
    profile: $('profile').value,
    engine,
    started: new Date().toISOString(),
    running: true,
    manual: {},
    interrupted: interrupted ? {run: interrupted.run, lastRecords: interrupted.records.slice(-5)} : null,
    records: [],
  };
  api.done = false;
  save();
  $('start').disabled = true;
  $('status').textContent = 'Running ' + state.run + '…';
  // Keep the screen on while measuring (a locked screen hides and throttles the page).
  const wakeLock = await navigator.wakeLock?.request('screen').catch(() => null);
  try {
    state.environment = await environment();
    state.environment.wakeLock = !!wakeLock;
    if (params.get('offline') === '1') {
      emit({engine, scenario: 'offline', case: 'install', ok: true, ...(await install())});
      emit({engine, scenario: 'offline', case: 'origin-reachable', ok: true, reachable: await originReachable()});
      state.environment = await environment();
    }
    const fixtures = await (await fetch('./fixtures.json')).json();
    // A native host serving the bundle from its own scheme opts that scheme in (phase 08).
    const compilerConfig = {distURL: new URL('./dist/', location.href),
      ...(['http:', 'https:'].includes(location.protocol) ? {} : {allowedSchemes: [location.protocol]})};
    await runSuite({
      createCompiler, createScheduler, fixtures, compilerConfig, engine,
      createReference: engine === 'reference' ? (await import('./reference/src/index.mjs')).createReusableCompiler : undefined,
      profile: state.profile,
      only: params.get('only')?.split(','),
      emit,
    });
    $('status').textContent = `Finished ${state.run}: ${state.records.filter(r => !r.ok).length} failed checks. Export the results.`;
  } catch (e) {
    emit({engine, scenario: 'harness', case: 'fatal', ok: false, error: String(e?.stack ?? e).slice(0, 800)});
    $('status').textContent = 'Stopped: ' + e;
  } finally {
    wakeLock?.release().catch(() => {});
    state.running = false;
    state.finished = new Date().toISOString();
    state.environmentAfter = await environment();
    save();
    show();
    $('start').disabled = false;
    api.done = true;
  }
}

export function toCSV(s) {
  const columns = ['run', 'device', 'engine', 'scenario', 'case', 'trial', 'ok', 'status', 'ms', 'decodeMs', 'firstPageMs', 'peakLinearBytes', 'maxGapMs'];
  const cell = v => (v === undefined || v === null ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : String(v));
  return [columns.join(','), ...s.records.map(r => columns.map(c => cell(c === 'run' ? s.run : c === 'device' ? s.device : r[c])).join(','))].join('\n') + '\n';
}
async function exportFile(name, type, content) {
  const file = new File([content], name, {type});
  if (navigator.canShare?.({files: [file]})) {
    try { await navigator.share({files: [file]}); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file), link = document.createElement('a');
  link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
$('start').onclick = start;
$('share').onclick = () => state && exportFile(state.run + '.json', 'application/json', JSON.stringify(state));
$('csv').onclick = () => state && exportFile(state.run + '.csv', 'text/csv', toCSV(state));
$('copy').onclick = async () => { show(); try { await navigator.clipboard.writeText($('out').value); $('status').textContent = 'Copied.'; } catch { $('out').select(); $('status').textContent = 'Select all and copy from the box.'; } };
$('clear').onclick = () => { localStorage.removeItem(KEY); state = null; $('log').replaceChildren(); show(); };
$('install').onclick = async () => {
  $('status').textContent = 'Installing…';
  try { const r = await install(); $('status').textContent = `Offline ready: ${(r.bytes / 1048576).toFixed(1)} MiB in ${r.ms} ms. You can add this page to the Home Screen.`; }
  catch (e) { $('status').textContent = String(e); }
};
for (const box of document.querySelectorAll('[data-check]')) {
  box.checked = !!state?.manual?.[box.dataset.check];
  box.onchange = () => { if (!state) return; state.manual[box.dataset.check] = box.checked ? new Date().toISOString() : false; save(); show(); };
}
$('device').value = params.get('device') ?? state?.device ?? '';
if (params.get('profile')) $('profile').value = params.get('profile');
if (state?.running) $('status').textContent = `Run ${state.run} was interrupted (tab reloaded or killed) after ${state.records.length} records. Export it now, or run again.`;
show();
if (params.get('auto') === '1' && state?.run !== params.get('run')) start();
