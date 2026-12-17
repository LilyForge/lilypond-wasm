import test from 'node:test';
import assert from 'node:assert/strict';
import {createScheduler,createCompiler} from '../../packages/compiler/index.mjs';
globalThis.location=new URL('https://example.test/');
class WorkerStub {
  static all=[];
  constructor(){WorkerStub.all.push(this);}
  postMessage(m,t=[]){this.last=structuredClone(m,{transfer:t});if(m.type==='init')queueMicrotask(()=>this.emit('ready',{lilypondVersion:'2.26.0'}));}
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
