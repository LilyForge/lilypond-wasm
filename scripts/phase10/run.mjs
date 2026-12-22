// Drivers for the phase 10 harness. They open the harness URL (which starts itself from the
// URL fragment), wait, and save the records the page persisted. No page code is changed.
//
//   run.mjs playwright chrome|chromium|firefox|webkit URL OUT.json   (chrome: installed Google Chrome)
//   run.mjs webdriver PORT CAPABILITIES_JSON URL OUT.json     (safaridriver: macOS or iPad)
//   run.mjs cdp SERIAL chrome|webview URL OUT.json            (adb; samples process memory)
//
// Environment: PHASE10_TIMEOUT_MIN (default 90).
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, resolve} from 'node:path';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const limitMs = Number(process.env.PHASE10_TIMEOUT_MIN ?? 90) * 60000;
const PROBE = 'JSON.stringify(globalThis.__phase10 ? {done: __phase10.done, count: __phase10.state()?.records.length ?? 0, last: __phase10.state()?.records.at(-1)} : null)';
const DUMP = 'JSON.stringify(globalThis.__phase10?.state() ?? null)';
const [mode, ...args] = process.argv.slice(2);

async function follow(evaluate, out, extra = {}, tick = () => {}) {
  const started = Date.now();
  let seen = -1, progressed = Date.now(), last = null, failure = null;
  for (;;) {
    await sleep(2000);
    try {
      tick();
      const p = JSON.parse((await evaluate(PROBE)) ?? 'null');
      if (p && p.count !== seen) {
        seen = p.count;
        progressed = Date.now();
        process.stdout.write(`\r${seen} records: ${p.last?.scenario ?? ''} ${p.last?.case ?? ''}                    `);
      }
      if (p) {
        const state = JSON.parse(await evaluate(DUMP));
        if (state) last = state;
        if (p.done) break;
      }
    } catch (e) {
      failure = String(e).slice(0, 300);
    }
    if (Date.now() - started > limitMs) { failure = 'driver timeout'; break; }
    if (Date.now() - progressed > 420000) { failure = 'no new record for 420 s; ' + (failure ?? ''); break; }
  }
  process.stdout.write('\n');
  mkdirSync(dirname(resolve(out)), {recursive: true});
  writeFileSync(out, JSON.stringify({driver: mode, completed: !!last && !last.running, driverError: failure, ...extra, ...(typeof extra.collect === 'function' ? extra.collect() : {}), result: last}, null, 1) + '\n');
  const bad = last?.records.filter(r => !r.ok) ?? [];
  console.log(`${out}: ${last?.records.length ?? 0} records, ${bad.length} not ok${failure ? ', driver: ' + failure : ''}`);
  for (const r of bad.slice(0, 12)) console.log('  ', r.scenario, r.case, r.status ?? r.error ?? '');
  process.exitCode = last && !last.running ? 0 : 1;
}

async function playwright([name, url, out]) {
  const require = createRequire(new URL('../browsers/package.json', import.meta.url));
  const playwright = require('playwright');
  const browser = name === 'chrome' ? await playwright.chromium.launch({channel: 'chrome'}) : await playwright[name].launch();
  const page = await browser.newPage({viewport: {width: 1180, height: 820}});
  const errors = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push(String(e).slice(0, 300)));
  await page.goto(url);
  await follow(expr => page.evaluate(expr), out, {browser: name, browserVersion: browser.version(), consoleErrors: errors});
  await browser.close();
}

async function webdriver([port, capabilities, url, out]) {
  const call = async (method, path, body) => {
    const r = await fetch(`http://127.0.0.1:${port}${path}`, {method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(120000)});
    const json = await r.json();
    if (!r.ok) throw Error(JSON.stringify(json.value).slice(0, 300));
    return json.value;
  };
  const session = await call('POST', '/session', {capabilities: {alwaysMatch: JSON.parse(capabilities)}});
  const base = '/session/' + session.sessionId;
  try {
    await call('POST', base + '/url', {url});
    await follow(expr => call('POST', base + '/execute/sync', {script: 'return ' + expr, args: []}), out, {capabilities: session.capabilities});
  } finally {
    await call('DELETE', base).catch(() => {});
  }
}

const adbPath = process.env.ADB ?? `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`;
const adb = (serial, ...cmd) => execFileSync(adbPath, ['-s', serial, ...cmd], {encoding: 'utf8', maxBuffer: 1 << 26});

// Close leftover harness tabs of this origin only; other tabs are never touched.
async function closeHarnessTabs(serial, origin, localPort = 9333) {
  adb(serial, 'forward', `tcp:${localPort}`, 'localabstract:chrome_devtools_remote');
  const list = await fetch(`http://127.0.0.1:${localPort}/json/list`).then(r => r.json()).catch(() => []);
  for (const t of list) if (t.type === 'page' && t.url.startsWith(origin + '/')) await fetch(`http://127.0.0.1:${localPort}/json/close/${t.id}`).catch(() => {});
  adb(serial, 'forward', '--remove', `tcp:${localPort}`);
}

export async function devtools(serial, kind, url, localPort = 9333) {
  const socket = kind === 'chrome' ? 'chrome_devtools_remote'
    : 'webview_devtools_remote_' + adb(serial, 'shell', 'pidof', 'org.lilyforge.phase10harness').trim().split(/\s+/)[0];
  adb(serial, 'forward', `tcp:${localPort}`, 'localabstract:' + socket);
  let target;
  for (let i = 0; i < 40 && !target; i++) {
    const list = await fetch(`http://127.0.0.1:${localPort}/json/list`).then(r => r.json()).catch(() => []);
    // Only the tab this run opened: never attach to other tabs of the user's browser.
    target = list.find(t => t.type === 'page' && t.url === url);
    if (!target) await sleep(500);
  }
  if (!target) throw Error('Harness tab not found over DevTools');
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ok, ko) => { ws.onopen = ok; ws.onerror = () => ko(Error('DevTools socket failed')); });
  let id = 0;
  const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); pending.get(m.id)?.(m); pending.delete(m.id); };
  const send = (method, params = {}) => new Promise((ok, ko) => {
    const n = ++id;
    const timer = setTimeout(() => { pending.delete(n); ko(Error(method + ' timed out')); }, 420000);
    pending.set(n, m => { clearTimeout(timer); m.error ? ko(Error(m.error.message)) : ok(m.result); });
    ws.send(JSON.stringify({id: n, method, params}));
  });
  const evaluate = async expression => {
    const reply = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
    // A rejected promise is not an error of the protocol call: surface it.
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description ?? reply.exceptionDetails.text);
    return reply.result.value;
  };
  return {send, evaluate, close: () => { ws.close(); try { adb(serial, 'forward', '--remove', `tcp:${localPort}`); } catch {} }};
}

// PSS of the browser's processes from `dumpsys meminfo` (KiB). Renderer processes are the
// sandboxed ones; a WebView without multiprocess support runs inside the app process.
function memorySampler(serial, pattern) {
  const peak = {rendererKiB: 0, allKiB: 0, samples: 0};
  let next = 0;
  return {
    tick() {
      if (Date.now() < next) return;
      next = Date.now() + 8000;
      try {
        const text = adb(serial, 'shell', 'dumpsys', 'meminfo');
        const section = text.split('Total PSS by process:')[1]?.split('Total PSS by OOM adjustment:')[0] ?? '';
        let renderer = 0, all = 0;
        for (const m of section.matchAll(/^\s*([\d,]+)K: (\S+)/gm)) {
          if (!pattern.test(m[2])) continue;
          const kib = Number(m[1].replaceAll(',', ''));
          all += kib;
          if (/sandboxed/.test(m[2])) renderer = Math.max(renderer, kib);
        }
        peak.rendererKiB = Math.max(peak.rendererKiB, renderer);
        peak.allKiB = Math.max(peak.allKiB, all);
        peak.samples++;
      } catch {}
    },
    peak,
  };
}

async function cdp([serial, kind, url, out]) {
  const prop = name => adb(serial, 'shell', 'getprop', name).trim();
  const device = {
    manufacturer: prop('ro.product.manufacturer'), model: prop('ro.product.model'), android: prop('ro.build.version.release'),
    sdk: prop('ro.build.version.sdk'), abi: prop('ro.product.cpu.abi'),
    memTotalKiB: Number(/MemTotal:\s+(\d+)/.exec(adb(serial, 'shell', 'cat', '/proc/meminfo'))?.[1]),
  };
  const battery = () => adb(serial, 'shell', 'dumpsys', 'battery').replace(/\s+/g, ' ').slice(0, 300);
  const thermal = () => { try { return /Thermal Status: \d+/.exec(adb(serial, 'shell', 'dumpsys thermalservice 2>/dev/null'))?.[0] ?? null; } catch { return null; } };
  const before = {battery: battery(), thermal: thermal()};
  if (kind === 'chrome') await closeHarnessTabs(serial, new URL(url).origin);
  if (kind === 'chrome')
    adb(serial, 'shell', `am start -a android.intent.action.VIEW -d '${url}' com.android.chrome`);
  else {
    adb(serial, 'shell', 'am', 'force-stop', 'org.lilyforge.phase10harness');
    adb(serial, 'shell', `am start -n org.lilyforge.phase10harness/.MainActivity --es url '${url}'`);
  }
  await sleep(3000);
  const page = await devtools(serial, kind, url);
  const version = await page.send('Browser.getVersion').catch(() => null);
  const memory = memorySampler(serial, kind === 'chrome' ? /^com\.android\.chrome/ : /phase10harness|webview.*sandboxed/);
  await follow(page.evaluate, out, {device, version, before, collect: () => ({processMemory: memory.peak, after: {battery: battery(), thermal: thermal()}})}, memory.tick);
  page.close();
  if (kind === 'chrome') await closeHarnessTabs(serial, new URL(url).origin);
}

if (import.meta.filename === resolve(process.argv[1] ?? '')) {
  const drivers = {playwright, webdriver, cdp};
  if (!drivers[mode]) { console.error('usage: see the header of run.mjs'); process.exit(2); }
  await drivers[mode](args);
}
