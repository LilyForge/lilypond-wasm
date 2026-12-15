import test from 'node:test';
import assert from 'node:assert/strict';
import {createCompiler} from '../../packages/compiler/index.mjs';
globalThis.location=new URL('https://example.test/');
class WorkerDouble{
  static all=[];
  constructor(){WorkerDouble.all.push(this);}
  postMessage(m,transfer=[]){this.last=structuredClone(m,{transfer});if(m.type==='init')queueMicrotask(()=>this.emit('ready',{lilypondVersion:'2.26.0'}));}
  emit(type,fields){this.onmessage({data:{version:1,generation:this.last.generation,type,...fields}});}
  ack(token=this.last.sequence){this.emit('result',{jobId:this.last.request.jobId,sequence:this.last.sequence,snapshotToken:token,status:'succeeded',logs:[],artifacts:[]});}
  terminate(){}
}
globalThis.Worker=WorkerDouble;
const request=(n,id='p')=>({projectId:id,revision:String(n),entry:'main.ly',files:[{path:'main.ly',bytes:new Uint8Array([n])},{path:'large.bin',bytes:new Uint8Array(65536)}],formats:['svg'],timeoutMs:1000,pointAndClick:false});
const tick=()=>new Promise(r=>setImmediate(r));
test('controller transfers delta, checks acknowledgement, resets to full',async()=>{
  const c=createCompiler({distURL:'/dist/'});let p=c.compile(request(1));await tick();let w=WorkerDouble.all.at(-1);
  assert.equal(w.last.sync.mode,'full');w.ack();assert.equal((await p).synchronization.transferredBytes,65537);
  p=c.compile(request(2));await tick();assert.equal(w.last.sync.mode,'diff');assert.equal(w.last.sync.changed.length,1);w.ack();assert.equal((await p).synchronization.transferredBytes,1);
  p=c.compile(request(3));await tick();w.ack(-1);assert.equal((await p).errorKind,'incompatibility');
  p=c.compile(request(3));await tick();w=WorkerDouble.all.at(-1);assert.equal(w.last.sync.mode,'full');w.ack();await p;
  p=c.compile(request(4));await tick();c.cancel();assert.equal((await p).status,'cancelled');
  p=c.compile(request(4));await tick();w=WorkerDouble.all.at(-1);assert.equal(w.last.sync.mode,'full');w.ack();await p;c.dispose();
});
