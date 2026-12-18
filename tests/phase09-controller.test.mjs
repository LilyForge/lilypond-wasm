import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompiler} from '../packages/compiler/index.mjs';
globalThis.location=new URL('https://example.test/');
let mode='invalid';
class FakeWorker {
  terminate(){this.terminated=true;}
  postMessage(m){
    queueMicrotask(()=>{
      if(this.terminated)return;
      const base={version:m.version,generation:m.generation};
      if(m.type==='init')this.onmessage({data:{...base,type:'ready',lilypondVersion:'2.26.0'}});
      else if(mode!=='hang')this.onmessage({data:{...base,type:'result',jobId:m.request.jobId,sequence:m.sequence,status:'succeeded',logs:[],artifacts:[{path:mode==='invalid'?'../bad.svg':'score.svg',format:'svg',mime:'image/svg+xml',bytes:new Uint8Array([1])}]}});
    });
  }
}
globalThis.Worker=FakeWorker;
test('invalid worker artifact rejected; next job recovers',async()=>{
  const c=createCompiler({distURL:'https://example.test/dist/'});
  const r={entry:'a.ly',files:[{path:'a.ly',bytes:new Uint8Array([1])}],formats:['svg'],timeoutMs:1000,pointAndClick:false};
  try{
    const bad=await c.compile(r);
    assert.equal(bad.status,'runtime-error');
    assert.equal(bad.errorKind,'incompatibility');
    assert.deepEqual(bad.artifacts,[]);
    mode='valid';
    const good=await c.compile(r);
    assert.equal(good.status,'succeeded');
    assert.equal(good.artifacts[0].path,'score.svg');
  }finally{c.dispose();}
});

test('deadline terminates worker and subsequent job recovers',async()=>{
  mode='hang';
  const c=createCompiler({distURL:'https://example.test/dist/'});
  const r={entry:'a.ly',files:[{path:'a.ly',bytes:new Uint8Array([1])}],formats:['svg'],timeoutMs:30,pointAndClick:false};
  try{
    const bad=await c.compile(r);
    assert.equal(bad.status,'timed-out');
    assert.equal(bad.errorKind,'timeout');
    mode='valid';
    assert.equal((await c.compile({...r,timeoutMs:1000})).status,'succeeded');
  }finally{c.dispose();}
});
