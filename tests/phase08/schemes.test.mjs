import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompiler} from '../../packages/compiler/index.mjs';
import {allowedSchemeList, isTrustedDist, defaultSchemes} from '../../packages/compiler/protocol.mjs';

const inits = [];
class InitWorker {
  terminate() {}
  postMessage(m) { if (m.type === 'init') { inits.push(m); queueMicrotask(() => this.onmessage({data: {version: m.version, generation: m.generation, type: 'ready', lilypondVersion: '2.26.0'}})); } }
}
globalThis.Worker = InitWorker;
const at = href => { globalThis.location = new URL(href); };
const rejected = config => assert.throws(() => createCompiler(config), e => e.kind === 'input');

test('default schemes unchanged: same-origin http(s) only', () => {
  assert.deepEqual([...defaultSchemes], ['http:', 'https:']);
  at('https://example.test/app/index.html');
  createCompiler({distURL: './dist/'}).dispose();
  rejected({distURL: 'https://other.test/dist/'});
  rejected({distURL: 'https://example.test:8443/dist/'});
  rejected({distURL: './dist'});
  rejected({distURL: './dist/?x=1'});
  at('app://bundle/index.html');
  rejected({distURL: './dist/'});
});

test('custom scheme only when allowed, with same scheme, host and port', async () => {
  at('app://bundle/index.html');
  inits.length = 0;
  const c = createCompiler({distURL: './dist/', allowedSchemes: ['app:']});
  await c.preload();
  assert.equal(inits[0].distURL, 'app://bundle/dist/');
  assert.deepEqual(inits[0].allowedSchemes, ['app:']);
  c.dispose();
  rejected({distURL: 'app://other/dist/', allowedSchemes: ['app:']});
  rejected({distURL: 'https://bundle/dist/', allowedSchemes: ['app:', 'https:']});
  at('https://example.test/');
  rejected({distURL: 'app://bundle/dist/', allowedSchemes: ['app:', 'https:']});
  rejected({distURL: './dist/', allowedSchemes: ['app:']});
});

test('opaque, dangerous and malformed allowlists refused', () => {
  for (const bad of [[], ['file:'], ['data:'], ['blob:'], ['javascript:'], ['about:'], ['APP:'], ['app'], ['app:', 'app:'], 'app:', [1], Array(9).fill(0).map((_, i) => `s${i}:`)])
    assert.throws(() => allowedSchemeList(bad), e => e.kind === 'input', JSON.stringify(bad));
  const schemes = allowedSchemeList(['app:']);
  assert.equal(isTrustedDist(new URL('app:dist/'), new URL('app:index.html'), schemes), false, 'opaque URL without host');
  assert.equal(isTrustedDist(new URL('app://bundle/dist/'), new URL('app://bundle/'), schemes), true);
  assert.equal(isTrustedDist(new URL('app://u:p@bundle/dist/'), new URL('app://bundle/'), schemes), false, 'credentials');
  assert.equal(isTrustedDist(new URL('app://bundle/dist/#x'), new URL('app://bundle/'), schemes), false, 'fragment');
});
