import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompiler} from '../../packages/compiler/index.mjs';
import {normalizeRequest} from '../../packages/compiler/protocol.mjs';
globalThis.location=new URL('https://example.test/');
class FakeWorker {
  static all=[];static holdInit=false;
  constructor(){FakeWorker.all.push(this);}
  postMessage(m,transfer=[]){this.last=structuredClone(m,{transfer});if(m.type==='init'&&!FakeWorker.holdInit)queueMicrotask(()=>this.emit('ready',{lilypondVersion:'2.26.0'}));}
  emit(type,fields={}){this.onmessage({data:{version:1,generation:this.last.generation,type,...fields}});}
  result(fields={}){this.emit('result',{jobId:this.last.request.jobId,sequence:this.last.sequence,status:'succeeded',logs:[],artifacts:[],...fields});}
  terminate(){this.terminated=true;}
}
globalThis.Worker=FakeWorker;
const req=(extra={})=>({entry:'main.ly',files:[{path:'main.ly',bytes:new Uint8Array([1,2])}],formats:['svg'],timeoutMs:1000,pointAndClick:false,...extra});
const compiler=()=>createCompiler({distURL:'/dist/'});
const tick=()=>new Promise(r=>setImmediate(r));
const last=()=>FakeWorker.all.at(-1);
test('input validation, traversal, collisions, copy',()=>{for(const p of ['../x','/x','a\\b','a//b','a/./b','https:x','a\0b'])assert.throws(()=>normalizeRequest(req({entry:p}),'j'));assert.throws(()=>normalizeRequest(req({files:[...req().files,{path:'main.ly/a',bytes:new Uint8Array()}]}),'j'));const r=req();const n=normalizeRequest(r,'j');r.files[0].bytes[0]=99;assert.equal(n.files[0].bytes[0],1);});
test('preload reuse, explicit busy, transfer ownership, result correlation',async()=>{const c=compiler();await c.preload();const r=req({jobId:'same',revision:'r1'});const p=c.compile(r);await assert.rejects(c.compile(req()),/busy/);await tick();const w=last();assert.equal(r.files[0].bytes.byteLength,2);assert.equal(w.last.request.files[0].bytes[0],1);w.result({sequence:-1});w.result();assert.equal((await p).revision,'r1');const p2=c.compile(req({jobId:'same'}));await tick();w.result({sequence:w.last.sequence-1});w.result();assert.equal((await p2).status,'succeeded');c.dispose();});
test('hard cancellation, stale worker, restart',async()=>{const c=compiler();const p=c.compile(req({jobId:'a'}));await tick();const old=last();assert.equal(c.cancel('other'),false);assert.equal(c.cancel('a'),true);assert.equal((await p).status,'cancelled');assert.equal(old.terminated,true);const p2=c.compile(req());await tick();old.result();last().result();assert.equal((await p2).status,'succeeded');c.dispose();});
test('timeout and worker crash recovery',async()=>{const c=compiler();const p=c.compile(req({timeoutMs:15}));await tick();assert.equal((await p).status,'timed-out');assert.equal(last().terminated,true);const p2=c.compile(req());await tick();last().onerror({message:'crash'});assert.equal((await p2).errorKind,'worker-crash');const p3=c.compile(req());await tick();last().result();assert.equal((await p3).status,'succeeded');c.dispose();});
test('abort, dispose during preload, reject after dispose',async()=>{const c=compiler();const a=new AbortController();a.abort();assert.equal((await c.compile(req(),a.signal)).status,'cancelled');FakeWorker.holdInit=true;try{const p=c.preload();c.dispose();c.dispose();await assert.rejects(p,/disposed/i);await assert.rejects(c.compile(req()),/disposed/i);}finally{FakeWorker.holdInit=false;}});
test('abort while running and preload timeout',async()=>{const c=compiler();const a=new AbortController();const p=c.compile(req(),a.signal);await tick();a.abort();assert.equal((await p).status,'cancelled');c.dispose();FakeWorker.holdInit=true;try{const d=createCompiler({distURL:'/dist/',preloadTimeoutMs:10});await assert.rejects(d.preload(),/timed out/);assert.equal(last().terminated,true);d.dispose();}finally{FakeWorker.holdInit=false;}});
