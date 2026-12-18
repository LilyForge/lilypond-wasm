import test from 'node:test';
import assert from 'node:assert/strict';
import {createScheduler,createCompiler} from '../../packages/compiler/index.mjs';
globalThis.location=new URL('https://example.test/');
class WorkerStub {
  static all=[];static ready={};static readyDelay=0;
  constructor(){WorkerStub.all.push(this);}
  postMessage(m,t=[]){this.last=structuredClone(m,{transfer:t});if(m.type==='init'){this.init=this.last;const ready=()=>this.emit('ready',{lilypondVersion:'2.26.0',...WorkerStub.ready});WorkerStub.readyDelay?setTimeout(ready,WorkerStub.readyDelay):queueMicrotask(ready);}}
  emit(type,fields={}){this.onmessage({data:{version:1,generation:this.last.generation,type,...fields}});}
  result(fields={}){const {request,sequence}=this.last;this.emit('result',{jobId:request.jobId,sequence,snapshotToken:sequence,status:'succeeded',logs:[],artifacts:[],linearMemory:{peakBytes:128*1024*1024},...fields});}
  terminate(){this.terminated=true;}
}
globalThis.Worker=WorkerStub;
const last=()=>WorkerStub.all.at(-1), tick=()=>new Promise(r=>setImmediate(r)), sleep=ms=>new Promise(r=>setTimeout(r,ms));
const r=(revision,extra={})=>({projectId:'p',revision:String(revision),entry:'main.ly',files:[{path:'main.ly',bytes:new Uint8Array([1,2])}],formats:['svg'],pointAndClick:false,timeoutMs:1000,...extra});
const scheduler=extra=>createScheduler({distURL:'/dist/',debounceMs:0,observeVisibility:false,...extra});
test('debounce, bounded latest slot, snapshot immutable, revision guard',async()=>{
  const s=scheduler({debounceMs:30});const a=s.preview(r(1));const req=r(2),b=s.preview(req);req.files[0].bytes[0]=42;
  assert.equal((await a).outcome,'superseded');assert.equal(s.getState().pendingJobs,1);
  await sleep(45);assert.equal(last().last.sync.changed[0].bytes[0],1);last().result();
  assert.equal((await b).result.revision,'2');s.dispose();
});
test('active preview hard cancellation, stale worker cannot publish, export priority FIFO',async()=>{
  const s=scheduler();const a=s.preview(r(1));await tick();const old=last();
  const b=s.export(r(2)),c=s.export(r(3)),d=s.preview(r(4));
  assert.equal((await a).outcome,'superseded');assert.equal(old.terminated,true);
  await tick();old.result();assert.equal(last().last.request.revision,'2');
  last().result();assert.equal((await b).revision,'2');await tick();assert.equal(last().last.request.revision,'3');
  last().result();await c;await tick();assert.equal(last().last.request.revision,'4');last().result();
  assert.equal((await d).result.revision,'4');s.dispose();
});
test('backpressure, abort queued, visibility suspend cancels and resumes full snapshot',async()=>{
  const s=scheduler({maxPendingJobs:1,maxPendingBytes:2});const a=s.export(r(1));await tick();const old=last();
  const signal=new AbortController(),b=s.preview(r(2),signal.signal);await assert.rejects(s.export(r(3)),e=>e.kind==='resource');
  signal.abort();assert.equal((await b).outcome,'cancelled');const c=s.preview(r(4));
  s.suspend();assert.equal((await a).outcome,'cancelled');assert.equal(old.terminated,true);assert.equal(s.getState().pendingJobs,1);
  s.resume();await tick();assert.equal(last().last.sync.mode,'full');last().result();assert.equal((await c).result.revision,'4');s.dispose();
});
test('timeout, crash, recycle by job count and memory; full replay',async()=>{
  const c=createCompiler({distURL:'/dist/',recycleAfterJobs:2,recycleLinearBytes:256*1024*1024});
  let p=c.compile(r(1));await tick();const w=last();w.result();assert.equal((await p).linearMemory.peakBytes,128*1024*1024);
  p=c.compile(r(2));await tick();assert.equal(last(),w);w.result();await p;assert.equal(w.terminated,true);
  p=c.compile(r(3));await tick();const x=last();assert.equal(x.last.sync.mode,'full');x.result({linearMemory:{peakBytes:256*1024*1024}});await p;assert.equal(x.terminated,true);
  p=c.compile(r(4,{timeoutMs:15}));await tick();assert.equal((await p).status,'timed-out');
  p=c.compile(r(5));await tick();last().onerror({message:'crash'});assert.equal((await p).errorKind,'worker-crash');
  p=c.compile(r(6));await tick();assert.equal(last().last.sync.mode,'full');last().result();assert.equal((await p).status,'succeeded');c.dispose();
});
test('dispose/cancel do not launch queued work; stale previews coalesce before worker dispatch',async()=>{
  const s=scheduler({debounceMs:50});const jobs=Array.from({length:1000},(_,i)=>s.preview(r(i)));
  s.cancel();const results=await Promise.all(jobs);assert.equal(results.filter(x=>x.outcome==='superseded').length,999);assert.equal(results.at(-1).outcome,'cancelled');
  assert.equal(s.getState().pendingBytes,0);s.dispose();await assert.rejects(s.preview(r(1001)),e=>e.kind==='cancelled');
});
test('unknown memory observation triggers conservative recycle when enabled',async()=>{
  const c=createCompiler({distURL:'/dist/',recycleLinearBytes:256*1024*1024});
  const p=c.compile(r(1));await tick();const w=last();w.result({linearMemory:undefined});await p;assert.equal(w.terminated,true);c.dispose();
});
test('edit after an idle cancel retains hot worker; timings distinguish cold and warm',async()=>{
  const s=scheduler(), sample={workerJobMs:27,passes:[{format:'svg',instantiateAndSetupMs:11,fsSetupMs:4,mainMs:15,extractMs:1,initialLinearBytes:128*1024*1024,finalLinearBytes:128*1024*1024}]};
  let p=s.preview(r(1));await tick();const w=last();w.result({timings:sample});
  let result=(await p).result;assert.equal(result.timings.workerWasReady,false);assert.equal(result.timings.workerJobMs,27);assert.ok(result.timings.preloadMs>=0);
  await tick();s.cancel();assert.equal(w.terminated,undefined);
  p=s.preview(r(2));await tick();assert.equal(last(),w);assert.equal(w.last.sync.changed.length,0);w.result({timings:sample});
  result=(await p).result;assert.equal(result.timings.workerWasReady,true);assert.equal(result.synchronization.changedFiles,0);
  await tick();s.cancel();const changed=r(3);changed.files[0].bytes[0]=42;p=s.preview(changed);
  await tick();assert.equal(last(),w);assert.equal(w.last.sync.changed.length,1);w.result({timings:sample});
  result=(await p).result;assert.equal(result.timings.workerWasReady,true);assert.equal(result.synchronization.changedFiles,1);assert.deepEqual(result.timings.passes,sample.passes);s.dispose();
});

const wasmModule=new WebAssembly.Module(new Uint8Array([0,97,115,109,1,0,0,0])),sha='ab'.repeat(32);
const timed={timings:{workerJobMs:1,passes:[]}};
test('compiled Module retained across worker restarts, bound to digest, releasable',async()=>{
  WorkerStub.ready={module:wasmModule,wasmSha256:sha,moduleReused:false};
  try{
    const c=createCompiler({distURL:'/dist/'});
    let p=c.compile(r(1));await tick();const w=last();assert.equal(w.init.module,undefined);w.result(timed);
    assert.equal((await p).timings.moduleReused,false);assert.equal(c.getDiagnostics().retainedModule,true);
    c.reset('recycle-test');WorkerStub.ready={module:wasmModule,wasmSha256:sha,moduleReused:true};
    p=c.compile(r(2));await tick();const x=last();assert.notEqual(x,w);assert.equal(w.terminated,true);
    assert.ok(x.init.module instanceof WebAssembly.Module);assert.equal(x.init.wasmSha256,sha);x.result(timed);
    assert.equal((await p).timings.moduleReused,true);
    assert.deepEqual(c.getDiagnostics(),{workerStarts:2,moduleReuses:1,retainedModule:true,terminations:{'recycle-test':1}});
    c.releaseModule();c.reset();p=c.compile(r(3));await tick();assert.equal(last().init.module,undefined);last().result();await p;
    WorkerStub.ready={module:wasmModule,wasmSha256:'not-a-digest'};c.reset();p=c.compile(r(4));await tick();last().result();await p;
    assert.equal(c.getDiagnostics().retainedModule,false);
    WorkerStub.ready={module:wasmModule,wasmSha256:sha};c.reset();p=c.compile(r(5));await tick();last().result();await p;
    assert.equal(c.getDiagnostics().retainedModule,true);last().emit('fatal',{kind:'incompatibility',message:'x'});
    assert.equal(c.getDiagnostics().retainedModule,false);c.dispose();
    const off=createCompiler({distURL:'/dist/',retainModule:false});p=off.compile(r(6));await tick();last().result();await p;
    off.reset();p=off.compile(r(7));await tick();assert.equal(last().init.module,undefined);last().result();await p;off.dispose();
    WorkerStub.ready={moduleReused:'yes'};const bad=createCompiler({distURL:'/dist/'});p=bad.compile(r(8));await tick();
    assert.equal((await p).errorKind,'incompatibility');bad.dispose();
    assert.throws(()=>createCompiler({distURL:'/dist/',retainModule:1}),e=>e.kind==='input');
  }finally{WorkerStub.ready={};}
});
test('suspension releases the compiled Module by default; keeping it is opt-in',async()=>{
  WorkerStub.ready={module:wasmModule,wasmSha256:sha};
  try{
    for(const releaseModuleOnSuspend of [false,true,undefined]){
      const s=scheduler(releaseModuleOnSuspend===undefined?{}:{releaseModuleOnSuspend});const p=s.preview(r(1));await tick();last().result();await p;
      const release=releaseModuleOnSuspend??true;
      s.suspend();assert.equal(s.getDiagnostics().retainedModule,!release);assert.equal(s.getDiagnostics().terminations.suspend,1);
      s.resume();const q=s.preview(r(2));await tick();assert.equal(last().init.module===undefined,release);last().result();await q;s.dispose();
    }
    assert.throws(()=>scheduler({supersede:'never'}),e=>e.kind==='input');
    assert.throws(()=>scheduler({releaseModuleOnSuspend:'yes'}),e=>e.kind==='input');
  }finally{WorkerStub.ready={};}
});
test('adaptive supersede finishes a nearly done preview instead of restarting; overrun still terminates',async()=>{
  WorkerStub.readyDelay=80;
  try{
    assert.equal(scheduler().getDiagnostics().supersede.policy,'terminate');
    const s=scheduler({supersede:'adaptive'});
    let p=s.preview(r(1));await sleep(100);const w=last();await sleep(30);w.result(timed);await p;   // expected ~30 ms, restart ~80 ms
    p=s.preview(r(2));await tick();assert.equal(w.last.request.revision,'2');
    const next=s.preview(r(3));assert.equal((await p).outcome,'superseded');assert.equal(w.terminated,undefined);
    assert.deepEqual(s.getDiagnostics().supersede,{policy:'adaptive',finish:1,terminate:0});
    w.result(timed);await tick();assert.equal(last(),w);assert.equal(w.last.sync.mode,'diff');await sleep(30);w.result(timed);
    assert.equal((await next).result.revision,'3');
    p=s.preview(r(4));await tick();const n2=s.preview(r(5));assert.equal((await p).outcome,'superseded');
    await sleep(150);assert.equal(w.terminated,true);assert.equal(s.getDiagnostics().terminations['supersede-overrun'],1);
    await sleep(100);last().result(timed);assert.equal((await n2).result.revision,'5');s.dispose();
    const t=scheduler({supersede:'terminate'});p=t.preview(r(1));await sleep(100);const y=last();y.result(timed);await p;
    p=t.preview(r(2));await tick();t.preview(r(3));assert.equal((await p).outcome,'superseded');assert.equal(y.terminated,true);
    assert.equal(t.getDiagnostics().supersede.terminate,1);t.dispose();
  }finally{WorkerStub.readyDelay=0;}
});
