// Phase 08 offline acceptance on Playwright desktop engines: same scenario and checks as
// scripts/phase08/browser_test.py (Chrome + ChromeDriver + DevTools offline), with
// Playwright context offline emulation instead of DevTools and the same request-logging
// server (scripts/browsers/phase08_server.py). The disconnected origin is enforced by the
// server either way; offline emulation only adds the browser's own offline state.
// Desktop WebKit is not Safari, iPadOS Safari or WKWebView.
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {appendFileSync, cpSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const sleep = ms => new Promise(r => setTimeout(r, ms));

const [browserName, rootArg, upgradeArg, evidenceArg] = process.argv.slice(2);
if (!['chromium', 'firefox', 'webkit'].includes(browserName) || !rootArg || !upgradeArg || !evidenceArg) {
  console.error('usage: phase08.mjs chromium|firefox|webkit <site> <upgrade> <evidence>'); process.exit(2);
}
const root = resolve(rootArg), upgrade = resolve(upgradeArg), evidence = resolve(evidenceArg);
mkdirSync(evidence, {recursive: true});
writeFileSync(join(root, 'activation.html'), '<!doctype html><title>Uncontrolled lifecycle probe</title>');

// Server with a line protocol on stdin/stdout.
const server = spawn('python3', [join(here, 'phase08_server.py'), root], {stdio: ['pipe', 'pipe', 'inherit']});
const lines = [], waiters = [];
createInterface({input: server.stdout}).on('line', line => { const w = waiters.shift(); if (w) w(line); else lines.push(line); });
let serverGone = null;
server.on('exit', code => { serverGone = new Error('phase08_server.py exited with ' + code); for (const w of waiters.splice(0)) w(null); });
const nextLine = async () => {
  const line = lines.length ? lines.shift() : serverGone ? null : await new Promise(r => waiters.push(r));
  if (line === null) throw serverGone ?? new Error('phase08_server.py closed');
  return line;
};
const ctl = async cmd => { server.stdin.write(cmd + '\n'); return nextLine(); };
const requestLog = async () => JSON.parse(await ctl('requests'));

const checks = [], log = [];
let verdict = 'FAIL', info = {}, browser, context, page;
const check = (value, label) => { if (!value) throw new Error(label); checks.push(label); console.log(label); };

function watch(p) {
  p.on('console', m => log.push({type: 'console', level: m.type(), text: m.text().slice(0, 2000)}));
  p.on('pageerror', e => log.push({type: 'pageerror', text: String(e).slice(0, 2000)}));
  p.on('crash', () => log.push({type: 'crash'}));
  p.on('worker', w => { log.push({type: 'worker', url: w.url()}); w.on('console', m => log.push({type: 'worker-console', level: m.type(), text: m.text().slice(0, 2000)})); });
  p.setDefaultTimeout(240000);
  return p;
}
const js = (fn, arg) => page.evaluate(fn, arg);
async function wait(fn, arg, timeout = 180000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try { const r = await page.evaluate(fn, arg); if (r) return r; } catch { /* navigation in progress */ }
    await sleep(250);
  }
  let body = ''; try { body = await page.evaluate(() => document.body?.innerText.slice(0, 2000)); } catch {}
  throw new Error('Timeout: ' + fn.toString().slice(0, 200) + ' ' + body);
}
const ready = () => wait(() => { const e = document.querySelector('#offline-state'); return e?.dataset.ready === 'true' && e.dataset.release; });
async function offline(value) { await ctl(value ? 'block' : 'unblock'); await context.setOffline(value); }
const awaitWaiting = () => js(async () => {
  const r = await navigator.serviceWorker.getRegistration(); await r.update();
  const end = Date.now() + 150000;
  while (Date.now() < end) { if (r.waiting) return true; await new Promise(x => setTimeout(x, 200)); }
  return false;
});
// Diagnostic only (never gates): cache/registration state and direct status RPCs.
async function probe(label) {
  try {
    const state = await page.evaluate(async () => {
      const rpc = (worker) => new Promise(resolve => {
        if (!worker) return resolve(null);
        const ch = new MessageChannel(); const t = setTimeout(() => resolve('no reply in 30 s'), 30000);
        ch.port1.onmessage = e => { clearTimeout(t); resolve(e.data); };
        worker.postMessage({type: 'offline-status'}, [ch.port2]);
      });
      const r = await navigator.serviceWorker.getRegistration();
      const out = {offlineState: document.querySelector('#offline-state')?.textContent, controlled: !!navigator.serviceWorker.controller,
        active: r?.active?.state, waiting: r?.waiting?.state, installing: r?.installing?.state, caches: []};
      for (const name of await caches.keys()) { const keys = await (await caches.open(name)).keys(); out.caches.push({name: name.slice(-16), entries: keys.length, marker: keys.some(q => q.url.endsWith('__offline_ready__'))}); }
      try { const e = await navigator.storage.estimate(); out.storage = {usage: e.usage, quota: e.quota}; } catch (err) { out.storage = String(err); }
      try { out.persisted = await navigator.storage.persisted(); } catch {}
      out.waitingStatus = await rpc(r?.waiting); out.controllerStatus = await rpc(navigator.serviceWorker.controller);
      return out;
    });
    console.log('probe', label, JSON.stringify(state)); log.push({type: 'probe', label, state});
  } catch (e) { console.log('probe', label, 'unavailable', String(e)); }
}
async function closeClientReopen(url, origin) {
  const fresh = watch(await context.newPage());
  await page.close(); page = fresh;
  // Stay outside the app scope until the waiting worker activates (avoids acquiring the old controller).
  await page.goto(origin + '/activation.html');
  const started = Date.now(), end = started + 90000; let activated = false, last = null, lastLog = 0;
  while (Date.now() < end && !activated) {
    last = await js(async scope => {
      const r = await navigator.serviceWorker.getRegistration(scope);
      return {active: r?.active?.state ?? null, waiting: r?.waiting?.state ?? null, installing: r?.installing?.state ?? null};
    }, origin + '/app/').catch(e => ({error: String(e)}));
    activated = last.active === 'activated' && !last.waiting && !last.installing;
    if (!activated && Date.now() - lastLog > 5000) { lastLog = Date.now(); console.log('activation wait', Date.now() - started, 'ms', JSON.stringify(last)); }
    if (!activated) await sleep(200);
  }
  log.push({type: 'activation', ms: Date.now() - started, activated, last});
  console.log('activation', activated ? 'after' : 'not within', Date.now() - started, 'ms');
  if (!activated) throw new Error('Waiting service worker did not activate after old client closed: ' + JSON.stringify(last));
  await page.goto(url);
}

try {
  const port = Number(await nextLine());
  const origin = `http://127.0.0.1:${port}`;
  const engine = require('playwright')[browserName];
  browser = await engine.launch({headless: true});
  context = await browser.newContext({acceptDownloads: true});
  page = watch(await context.newPage());
  info = {name: browserName, version: browser.version(), playwright: require('playwright/package.json').version};

  await page.goto(origin + '/consumer/index.html');
  check(await wait(() => document.body.dataset.result) === 'PASS', 'clean npm package: actual SVG/PDF/MIDI');
  await page.goto(origin + '/vite/');
  check(await wait(() => document.body.dataset.result) === 'PASS', 'Vite build: actual local SVG');
  await page.goto(origin + '/native/host.html');
  check(await wait(() => document.querySelector('#result').dataset.status) === 'PASS', `bundled host probe in ${browserName}, without service worker`);
  await page.goto(origin + '/native/memory.html?ceilingMiB=1024');
  check(await wait(() => document.querySelector('#result').dataset.status) === 'PASS', 'memory probe: engine declaration, fresh instances, growth to 1 GiB');
  console.log('memory probe', JSON.stringify(JSON.parse(await page.textContent('#result'))));
  await page.goto(origin + '/app/');
  const release = await ready(); check(release.length === 64, 'fresh verified offline install');
  await probe('first release installed');

  // Save a real two-file project through the demo UI.
  await page.setInputFiles('input[aria-label="Add source files"]', {name: 'music.ily', mimeType: 'text/plain', buffer: Buffer.from("melody = { c'4 d' e' f' }")});
  await wait(() => [...document.querySelector('select[aria-label="Source file"]').options].some(o => o.value === 'music.ily'));
  await js(source => { const s = document.querySelector('#source'); s.value = source; s.dispatchEvent(new Event('input')); document.querySelector('#save').click(); },
    '\\version "2.26.0"\n#(ly:message "offline Scheme executed")\n\\include "music.ily"\n\\score { \\melody \\layout {} \\midi {} }');
  await wait(() => document.querySelector('#storage-state').textContent.startsWith('Saved locally'));
  const project = await js(() => document.querySelector('#source').value);

  // Offline reload: fresh JS and worker, real formats, no static requests during jobs.
  await offline(true); await page.reload();
  check(await ready() === release, 'offline reload controlled by same release with static origin disconnected');
  check(await js(() => document.querySelector('#source').value) === project, 'IndexedDB snapshot restored after offline reload');
  // A browser may check sw.js after navigation; let that settle before measuring jobs.
  await sleep(8000);
  const before = (await requestLog()).requestDetails.length;
  for (const [id, magic] of [['compile', '<svg'], ['pdf', '%PDF-'], ['midi', 'MThd'], ['svg', '<svg']]) {
    await js(x => document.querySelector('#' + x).click(), id);
    await wait(() => document.querySelector('#status').textContent !== 'Compiling…');
    check(await js(() => document.querySelector('#status').textContent.startsWith('succeeded')), 'offline multifile ' + id + ' compilation');
    if (id === 'compile') check(await js(() => document.querySelector('#logs').textContent.includes('offline Scheme executed')), 'Scheme evaluated during offline engraving');
    else check(await js(async m => { try { const a = document.querySelector('#downloads a'); return (await (await fetch(a.href)).text()).includes(m); } catch { return false; } }, magic), id + ' signature');
  }
  const all = (await requestLog()).requestDetails, during = all.slice(before);
  // Browser-managed service worker script checks are not engine fetches; identified by headers and denied.
  const swUpdate = r => r.denied && r.path === '/app/sw.js' && (r.serviceWorker === 'script' || r.fetchDest === 'serviceworker');
  check(during.every(swUpdate), 'zero compiler/app HTTP requests during offline jobs: ' + JSON.stringify(during));
  check(all.filter(r => r.denied).every(swUpdate), 'only browser-managed SW script check attempted at disconnected origin');

  // Eviction of one required asset, not the projects database.
  check(await js(async rel => { try { const key = (await caches.keys()).find(x => x.endsWith(rel)); return await (await caches.open(key)).delete(new URL('dist/runtime.data.bin', location.href)); } catch { return false; } }, release), 'eviction fixture removed runtime asset');
  await page.reload();
  check(await wait(() => document.querySelector('#offline-state')?.textContent.startsWith('Not offline ready')), 'partial cache rejects readiness offline');
  check(await js(() => document.querySelector('main').inert), 'compile blocked on missing asset');
  await offline(false); await js(() => document.querySelector('#recover').click());
  check(await ready() === release, 'online asset repair');
  check(await js(() => document.querySelector('#source').value) === project, 'repair retains saved project');

  // New version with one corrupted file: the old cache stays active.
  const current = join(root, 'app'), old = join(root, 'old-app');
  renameSync(current, old); cpSync(upgrade, current, {recursive: true});
  const damaged = join(current, 'dist/lilypond.mjs'), original = readFileSync(damaged);
  appendFileSync(damaged, '\n');
  check(await js(() => new Promise(done => {
    navigator.serviceWorker.getRegistration().then(async r => {
      r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'redundant') done(true); if (w.state === 'installed') done(false); }); });
      await r.update(); setTimeout(() => done(false), 120000);
    }).catch(() => done(false));
  })), 'corrupt update fails installation');
  check(await ready() === release, 'previous release still active after failed upgrade');
  writeFileSync(damaged, original);
  check(await awaitWaiting(), 'corrected upgrade waiting, no forced update');
  await probe('corrected upgrade waiting');
  check(await ready() === release, 'old release remains active in open client');
  await closeClientReopen(origin + '/app/', origin);
  await probe('reopened after upgrade');
  const upgraded = await ready(); check(upgraded !== release, 'new release activates after old client closes');
  check(await js(() => document.querySelector('#source').value) === project, 'upgrade retains project');
  // Restore the previous immutable version: rollback.
  rmSync(current, {recursive: true}); renameSync(old, current);
  check(await awaitWaiting(), 'previous release verifies as rollback');
  await closeClientReopen(origin + '/app/', origin);
  check(await ready() === release, 'rollback activates previous version');
  check(await js(() => document.querySelector('#source').value) === project, 'rollback retains project');

  // Actual download from the portable backup control, then independent IndexedDB loss.
  const [download] = await Promise.all([page.waitForEvent('download', {timeout: 20000}), js(() => document.querySelector('#backup').click())]);
  check(download.suggestedFilename() === 'lilyforge-project.json', 'actual portable project download');
  const downloadDir = join(dirname(root), 'downloads-' + browserName); mkdirSync(downloadDir, {recursive: true});
  const backup = join(downloadDir, 'lilyforge-project.json'); await download.saveAs(backup);
  const snapshot = readFileSync(backup, 'utf8');
  check(JSON.parse(snapshot).files.some(f => f.text === project), 'export contains saved multifile source');
  check(await js(() => new Promise(done => { const r = indexedDB.deleteDatabase('lilyforge-projects-v1'); r.onsuccess = () => done(true); r.onerror = r.onblocked = () => done(false); })), 'simulated project database eviction');
  await offline(true); await page.reload();
  check(await ready() === release, 'release still loads after project storage loss');
  check(await js(() => document.querySelector('#source').value) !== project, 'evicted project does not falsely appear restored');
  await page.setInputFiles('#restore', {name: 'lilyforge-project.json', mimeType: 'application/json', buffer: Buffer.from(snapshot)});
  await wait(() => document.querySelector('#storage-state').textContent.startsWith('Project imported'));
  check(await js(() => document.querySelector('#source').value) === project, 'portable backup restores project without network');
  await page.setInputFiles('#restore', {name: 'invalid.json', mimeType: 'application/json', buffer: Buffer.from('{}')});
  await wait(() => document.querySelector('#storage-state').textContent.startsWith('Import failed'));
  check(await js(() => document.querySelector('#source').value) === project, 'invalid import preserves restored project');
  await js(() => document.querySelector('#save').click());
  await wait(() => document.querySelector('#storage-state').textContent.startsWith('Saved locally'));
  await offline(false);

  // Fresh scope with a corrupt manifest fails closed.
  const broken = join(root, 'broken'); cpSync(current, broken, {recursive: true}); writeFileSync(join(broken, 'release.json'), '{}');
  await page.goto(origin + '/broken/');
  check(await wait(() => document.querySelector('#offline-state')?.textContent.includes('failed')), 'fresh manifest mismatch refuses install');
  check(await js(() => !document.querySelector('#offline-state').dataset.ready && document.querySelector('main').inert), 'fresh install never claims readiness');
  verdict = 'PASS';
  console.log(`Phase 08 offline acceptance PASS (${browserName} ${info.version}, Playwright ${info.playwright})`);
} catch (e) {
  checks.push(String(e)); console.error(e.stack || String(e));
  try {
    const state = await page.evaluate(async () => {
      const out = {url: location.href, offlineState: document.querySelector('#offline-state')?.textContent, controller: navigator.serviceWorker.controller?.scriptURL, registrations: [], caches: []};
      for (const r of await navigator.serviceWorker.getRegistrations()) out.registrations.push({scope: r.scope, active: r.active?.state, waiting: r.waiting?.state, installing: r.installing?.state});
      for (const name of await caches.keys()) { const keys = await (await caches.open(name)).keys(); out.caches.push({name: name.slice(-64), entries: keys.length, marker: keys.some(q => q.url.endsWith('__offline_ready__'))}); }
      return out;
    });
    console.error('state', JSON.stringify(state)); checks.push({state});
  } catch (err) { console.error('state unavailable', String(err)); }
  try { for (const r of (await requestLog()).requestDetails.slice(-25)) console.error('request', JSON.stringify(r)); } catch {}
  for (const entry of log.slice(-40)) console.error('page-log', JSON.stringify(entry));
} finally {
  let requests = {};
  try { requests = await requestLog(); } catch {}
  writeFileSync(join(evidence, 'browser.json'), JSON.stringify({status: verdict, browser: info, checks, ...requests, pageLog: log}, null, 2));
  if (browser) await browser.close().catch(() => {});
  try { server.stdin.write('quit\n'); } catch {}
  server.kill('SIGTERM');
  process.exit(verdict === 'PASS' ? 0 : 1);
}
