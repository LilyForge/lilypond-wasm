// PWA / offline scenario on one target: interrupted install, retry, origin gone, reload and
// compile, cache deletion (simulated eviction), repair. The script owns the server, so
// "offline" means the origin really stops answering. It is not Airplane Mode: that and
// installation to the Home Screen stay manual checks.
//
//   offline.mjs playwright chrome|firefox|webkit SITE OUT.json
//   offline.mjs webdriver PORT CAPABILITIES_JSON SITE OUT.json --host IP --cert C --key K
//   offline.mjs cdp SERIAL SITE OUT.json
import {execFileSync, spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdirSync, rmSync, writeFileSync} from 'node:fs';
import {dirname, join, resolve} from 'node:path';
import {tmpdir} from 'node:os';
import {devtools} from './run.mjs';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const args = process.argv.slice(2);
const option = name => { const i = args.indexOf('--' + name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const host = option('host') ?? '127.0.0.1', cert = option('cert'), key = option('key');
const [mode, ...rest] = args;
const out = rest.pop(), site = rest.pop();
const port = 8760 + Math.floor(Math.random() * 30);
const origin = `${cert ? 'https' : 'http'}://${mode === 'cdp' ? 'localhost' : host}:${port}`;
const control = join(tmpdir(), `phase10-control-${port}.json`);
const setControl = rules => writeFileSync(control, JSON.stringify(rules));
let server = null;
async function startServer() {
  server = spawn('python3', [new URL('./server.py', import.meta.url).pathname, site, '--host', host, '--port', String(port), '--control', control, ...(cert ? ['--cert', cert, '--key', key] : [])], {stdio: 'ignore'});
  await sleep(1000);
}
async function stopServer() {
  server?.kill();
  await new Promise(r => (server.exitCode === null && server.signalCode === null ? server.once('exit', r) : r()));
}

async function open() {
  if (mode === 'playwright') {
    const [name] = rest;
    const playwright = createRequire(new URL('../browsers/package.json', import.meta.url))('playwright');
    const browser = name === 'chrome' ? await playwright.chromium.launch({channel: 'chrome'}) : await playwright[name].launch();
    const page = await browser.newPage();
    return {info: {browser: name, version: browser.version()}, goto: url => page.goto(url), evaluate: e => page.evaluate(e), close: () => browser.close()};
  }
  if (mode === 'webdriver') {
    const [driverPort, capabilities] = rest;
    const call = async (method, path, body) => {
      const r = await fetch(`http://127.0.0.1:${driverPort}${path}`, {method, body: body && JSON.stringify(body), signal: AbortSignal.timeout(420000)});
      const json = await r.json();
      if (!r.ok) throw Error(JSON.stringify(json.value).slice(0, 300));
      return json.value;
    };
    const session = await call('POST', '/session', {capabilities: {alwaysMatch: JSON.parse(capabilities)}});
    const base = '/session/' + session.sessionId;
    await call('POST', base + '/timeouts', {script: 400000});
    return {
      info: {capabilities: session.capabilities},
      goto: url => call('POST', base + '/url', {url}),
      evaluate: expr => call('POST', base + '/execute/async', {script: `const done = arguments[0]; Promise.resolve(${expr}).then(v => done({v}), e => done({e: String(e)}));`, args: []}).then(r => { if (r.e) throw Error(r.e); return r.v; }),
      close: () => call('DELETE', base),
    };
  }
  const [serial] = rest;
  const adbPath = process.env.ADB ?? `${process.env.HOME}/Library/Android/sdk/platform-tools/adb`;
  const adb = (...cmd) => execFileSync(adbPath, ['-s', serial, ...cmd], {encoding: 'utf8'});
  adb('reverse', `tcp:${port}`, `tcp:${port}`);
  const first = origin + '/harness.html';
  adb('shell', `am start -a android.intent.action.VIEW -d '${first}' com.android.chrome`);
  await sleep(4000);
  const page = await devtools(serial, 'chrome', first);
  return {
    info: {serial, model: adb('shell', 'getprop', 'ro.product.model').trim()},
    goto: async url => { await page.send('Page.navigate', {url}); await sleep(2500); },
    evaluate: page.evaluate,
    // Removing the reverse mapping also cuts the device's path to the origin.
    close: async () => {
      // Remove what this test installed on the device: caches, worker registration, storage.
      await page.send('Storage.clearDataForOrigin', {origin, storageTypes: 'all'}).catch(() => {});
      await page.send('Page.close').catch(() => {});
      page.close();
      adb('reverse', '--remove', `tcp:${port}`);
    },
  };
}

const steps = [];
async function step(name, fn) {
  const started = Date.now();
  try {
    const detail = await fn();
    steps.push({step: name, ok: detail?.ok ?? true, ms: Date.now() - started, ...detail});
  } catch (e) {
    steps.push({step: name, ok: false, ms: Date.now() - started, error: String(e).slice(0, 400)});
  }
  console.log(steps.at(-1).ok ? 'ok  ' : 'FAIL', name, steps.at(-1).error ?? '');
}
const INSTALL = "import('./harness.mjs').then(m => m.install())";
const COMPILE = `(async () => {
  const {createCompiler} = await import('./packages/compiler/index.mjs');
  const c = createCompiler({distURL: new URL('./dist/', location.href)});
  try {
    const r = await c.compile({entry: 'a.ly', files: [{path: 'a.ly', bytes: new TextEncoder().encode("{ c'4 d' e' f' }")}], formats: ['svg'], timeoutMs: 300000, pointAndClick: false});
    return {ok: r.status.startsWith('succeeded'), status: r.status, compileMs: Math.round(r.elapsedMs), logs: r.status.startsWith('succeeded') ? undefined : r.logs.slice(-3)};
  } finally { c.dispose(); }
})()`;

await startServer();
const target = await open();
const load = () => target.goto(origin + '/harness.html');
let environment = null;
try {
  await step('interrupted-download-is-rejected', async () => {
    setControl({cut: ['dist/lilypond.wasm']});
    await load();
    try { await target.evaluate(INSTALL); } catch (e) { return {ok: true, refused: String(e).slice(0, 200)}; }
    return {ok: false, error: 'Installation reported ready with a truncated engine'};
  });
  await step('retry-installs', async () => {
    setControl({});
    await load();
    return {ok: true, ...(await target.evaluate(INSTALL))};
  });
  environment = await target.evaluate("JSON.parse(JSON.stringify({userAgent: navigator.userAgent}))");
  await step('origin-stopped-reload-compile', async () => {
    await stopServer();
    await load();
    const reachable = await target.evaluate("fetch('./recover.mjs', {cache: 'no-store'}).then(r => r.ok, () => false)");
    const result = await target.evaluate(COMPILE);
    return {...result, ok: result.ok && !reachable, originReachable: reachable};
  });
  await step('cache-deleted-offline-fails-closed', async () => {
    await target.evaluate('caches.keys().then(keys => Promise.all(keys.map(k => caches.delete(k))))');
    const status = await target.evaluate("fetch('./dist/manifest.json').then(r => r.status, () => 0)");
    return {ok: status === 503, httpStatus: status};
  });
  await step('repair-when-origin-returns', async () => {
    await startServer();
    await target.goto(origin + '/recover.html');
    const reply = await target.evaluate(`new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      setTimeout(() => reject(Error('repair timed out')), 300000);
      channel.port1.onmessage = e => resolve(e.data);
      navigator.serviceWorker.controller.postMessage({type: 'offline-repair'}, [channel.port2]);
    })`);
    await load();
    const result = await target.evaluate(COMPILE);
    return {...result, ok: reply.ready && result.ok, repaired: reply.ready};
  });
} finally {
  await target.close().catch(() => {});
  await stopServer().catch(() => {});
  rmSync(control, {force: true});
  mkdirSync(dirname(resolve(out)), {recursive: true});
  writeFileSync(out, JSON.stringify({scenario: 'offline', driver: mode, at: new Date().toISOString(), ...target.info, environment, steps}, null, 1) + '\n');
}
process.exitCode = steps.every(s => s.ok) && steps.length === 5 ? 0 : 1;
