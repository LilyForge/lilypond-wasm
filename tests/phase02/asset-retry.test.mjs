import test from 'node:test';
import assert from 'node:assert/strict';
import {fetchAsset} from '../../packages/compiler/engine.mjs';

const url='https://example.test/app/dist/lilypond.wasm';
const bytes=new Uint8Array([1,2,3,4]);
// Each step is a status, a Response factory or an Error thrown by fetch itself.
function harness(...steps){
  const waits=[],progress=[];let calls=0;
  const deps={
    fetch:async(u,init)=>{
      assert.equal(String(u),url);
      assert.deepEqual(init,{credentials:'same-origin',redirect:'error'});
      const step=steps[Math.min(calls++,steps.length-1)];
      if(step instanceof Error)throw step;
      return typeof step==='function'?step():new Response(step===200?bytes:'busy',{status:step});
    },
    sleep:async ms=>{waits.push(ms);},
  };
  return {run:(max=16)=>fetchAsset(new URL(url),max,n=>progress.push(n),deps),waits,progress,calls:()=>calls};
}
const broken=()=>new Response(new ReadableStream({
  start(c){c.enqueue(bytes.slice(0,2));},
  pull(c){c.error(new TypeError('connection lost'));},
},{highWaterMark:0}));

test('a first successful answer is returned without waiting',async()=>{
  const h=harness(200);
  assert.deepEqual(await h.run(),bytes);
  assert.equal(h.calls(),1);assert.deepEqual(h.waits,[]);assert.deepEqual(h.progress,[4]);
});
for(const status of [408,425,429,500,502,503,504])test(`HTTP ${status} is retried`,async()=>{
  const h=harness(status,200);
  assert.deepEqual(await h.run(),bytes);
  assert.equal(h.calls(),2);assert.deepEqual(h.waits,[500]);
});
test('a network failure before the answer is retried',async()=>{
  const h=harness(new TypeError('Load failed'),503,200);
  assert.deepEqual(await h.run(),bytes);
  assert.deepEqual(h.waits,[500,1500]);
});
test('a connection lost during the body restarts from zero, without partial bytes',async()=>{
  const h=harness(broken,200);
  assert.deepEqual(await h.run(),bytes);
  assert.deepEqual(h.progress,[2,0,4]);
});
test('retries are bounded and the error names the asset',async()=>{
  const h=harness(503);
  await assert.rejects(h.run(),e=>e.kind==='io'&&e.message==='Asset HTTP 503: lilypond.wasm (4 attempts)');
  assert.equal(h.calls(),4);assert.deepEqual(h.waits,[500,1500,3000]);
  const n=harness(new TypeError('Load failed'));
  await assert.rejects(n.run(),e=>e.kind==='io'&&e.message==='Asset download failed: lilypond.wasm: Load failed (4 attempts)');
  assert.equal(n.calls(),4);
});
for(const status of [403,404,410])test(`HTTP ${status} fails at once`,async()=>{
  const h=harness(status,200);
  await assert.rejects(h.run(),e=>e.kind==='io'&&e.message===`Asset HTTP ${status}: lilypond.wasm`);
  assert.equal(h.calls(),1);assert.deepEqual(h.waits,[]);
});
test('an oversized asset is refused without another download',async()=>{
  const h=harness(200);
  await assert.rejects(h.run(3),e=>e.kind==='resource');
  assert.equal(h.calls(),1);assert.deepEqual(h.waits,[]);
});
