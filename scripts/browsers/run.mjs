// Playwright desktop browser driver with the same page contract as scripts/phase01/browser_test.py:
// serve <root> with scripts/phase01/serve.py, open browser.html, poll #result until
// data-status is PASS or FAIL, optionally stop the server once data-network is "ready".
// Playwright desktop WebKit is not Safari, iPadOS Safari or WKWebView (plan phase 10).
import {spawn} from 'node:child_process';
import {createRequire} from 'node:module';
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {dirname, join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const ENGINES = {chromium: 'chromium', firefox: 'firefox', webkit: 'webkit'};

function parse(argv) {
  const a = {offline: false, timeout: 300, query: '', cache: false, rest: []};
  for (let i = 0; i < argv.length; i++) {
    const v = argv[i];
    if (v === '--offline-after-preload') a.offline = true;
    else if (v === '--cache') a.cache = true;
    else if (v === '--timeout') a.timeout = Number(argv[++i]);
    else if (v === '--query') a.query = argv[++i];
    else a.rest.push(v);
  }
  const [browser, root, evidence] = a.rest;
  if (!ENGINES[browser] || !root || !evidence || !(a.timeout > 0)) {
    throw new Error('usage: run.mjs chromium|firefox|webkit <root> <evidence> [--offline-after-preload] [--timeout s] [--query q] [--cache]');
  }
  return {...a, browser, root: resolve(root), evidence: resolve(evidence)};
}

const freePort = () => new Promise((ok, fail) => {
  const s = createServer().listen(0, '127.0.0.1', () => { const {port} = s.address(); s.close(() => ok(port)); }).on('error', fail);
});
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function main() {
  const a = parse(process.argv.slice(2));
  mkdirSync(a.evidence, {recursive: true});
  const {[ENGINES[a.browser]]: engine} = require('playwright');
  const playwrightVersion = require('playwright/package.json').version;
  const port = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const server = spawn('python3', [join(here, '..', 'phase01', 'serve.py'), a.root, '--port', String(port), ...(a.cache ? ['--cache'] : [])], {stdio: 'inherit'});
  const serverExit = new Promise(r => server.once('exit', r));
  const log = [];
  let browser;
  try {
    for (let i = 0; ; i++) {
      try { if ((await fetch(origin + '/browser.html')).ok) break; } catch {}
      if (i > 50) throw new Error('Static server did not start');
      await sleep(200);
    }
    browser = await engine.launch({headless: true});
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on('console', m => log.push({type: 'console', level: m.type(), text: m.text().slice(0, 2000)}));
    page.on('pageerror', e => log.push({type: 'pageerror', text: String(e).slice(0, 2000)}));
    page.on('worker', w => {
      log.push({type: 'worker', url: w.url()});
      w.on('console', m => log.push({type: 'worker-console', url: w.url(), level: m.type(), text: m.text().slice(0, 2000)}));
      w.on('close', () => log.push({type: 'worker-close', url: w.url()}));
    });
    page.on('crash', () => log.push({type: 'crash'}));
    page.setDefaultTimeout(240000);
    await page.goto(origin + '/browser.html' + (a.query ? '?' + a.query : ''), {waitUntil: 'load', timeout: 240000});
    const info = {name: a.browser, version: browser.version(), playwright: playwrightVersion, userAgent: await page.evaluate(() => navigator.userAgent)};
    const deadline = Date.now() + a.timeout * 1000;
    let offline = false, result = {};
    while (Date.now() < deadline) {
      result = await page.evaluate(() => { const e = document.getElementById('result'); return {status: e?.dataset.status, text: e?.textContent, network: e?.dataset.network}; });
      if (a.offline && !offline && result.network === 'ready') {
        server.kill('SIGTERM'); await serverExit; offline = true;
        await page.evaluate(() => { document.getElementById('result').dataset.network = 'offline'; });
        console.log('Static HTTP server stopped after Worker preload');
      }
      if (result.status === 'PASS' || result.status === 'FAIL') {
        let parsed; try { parsed = JSON.parse(result.text); } catch { parsed = result.text; }
        writeFileSync(join(a.evidence, 'browser.json'), JSON.stringify({browser: info, result: parsed}, null, 2));
        if (result.status !== 'PASS') throw new Error(`${a.browser} ${info.version}: ${result.text}`.slice(0, 4000));
        if (a.offline && !offline) throw new Error('Offline handshake not exercised');
        console.log(`Actual browser smoke PASS (${a.browser} ${info.version}, Playwright ${playwrightVersion})`);
        return;
      }
      await sleep(1000);
    }
    writeFileSync(join(a.evidence, 'timeout.json'), JSON.stringify({browser: info, result, log}, null, 2));
    throw new Error(`Browser smoke timed out (${a.browser} ${info.version})`);
  } finally {
    try { writeFileSync(join(a.evidence, 'page-log.json'), JSON.stringify(log, null, 2)); } catch {}
    if (browser) await browser.close().catch(() => {});
    if (server.exitCode === null && server.signalCode === null) { server.kill('SIGTERM'); await serverExit; }
  }
}

main().catch(e => {
  console.error(e.stack || String(e));
  // Make browser-side errors visible in the CI log as well as in page-log.json.
  try {
    const evidence = parse(process.argv.slice(2)).evidence;
    const entries = JSON.parse(readFileSync(join(evidence, 'page-log.json'), 'utf8'));
    for (const entry of entries.filter(x => x.type !== 'worker-console' || x.level !== 'log').slice(-40)) console.error('page-log', JSON.stringify(entry));
  } catch {}
  process.exit(1);
});
