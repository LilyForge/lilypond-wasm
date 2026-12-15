import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeRequest} from '../../packages/compiler/protocol.mjs';
import {makeSync,applySync} from '../../packages/compiler/snapshot.mjs';
const f=(path,bytes=[1])=>({path,bytes:new Uint8Array(bytes)});
const req=(files,revision='r',projectId='a')=>normalizeRequest({projectId,revision,entry:'main.ly',files,formats:['svg'],timeoutMs:1000,pointAndClick:false},'j');
const apply=(previous,r,sync,token)=>applySync(previous,r,sync,token).snapshot;
test('full, exact delta, rename, delete, binary, unchanged, isolation',()=>{
  const a=req([f('main.ly'),f('dir/é space.ily',[0,255]),f('asset.bin',new Uint8Array(100000))]);
  const first=makeSync(null,a,1);assert.equal(first.metrics.transferredBytes,100003);
  const old=apply(null,a,first.sync,1);
  const b=req([f('main.ly',[2]),f('dir/new.ily',[0,255]),f('asset.bin',new Uint8Array(100000))],'r2');
  const delta=makeSync({...old,files:a.files},b,2);assert.deepEqual(delta.metrics,{mode:'diff',inputBytes:100003,transferredBytes:3,changedFiles:2,removedFiles:1});
  const next=apply(old,b,delta.sync,2);assert.deepEqual(next.files.map(x=>x.path).sort(),b.files.map(x=>x.path).sort());
  assert.equal(makeSync(next,b,3).metrics.transferredBytes,0);
  assert.equal(makeSync(next,req(b.files,'r3','b'),3).sync.mode,'full');
  assert.equal(makeSync(null,b,4).sync.mode,'full');
  assert.equal(old.files.find(x=>x.path==='main.ly').bytes[0],1);
  assert.equal(next.files.find(x=>x.path==='main.ly').bytes[0],2);
});
test('atomic rejection, traversal, collisions, canonical Unicode',()=>{
  const a=req([f('main.ly'),f('dir/a')]);const old=apply(null,a,makeSync(null,a,1).sync,1);
  const b=req([f('main.ly'),f('dir/b')],'r2');const {sync}=makeSync(old,b,2);
  assert.throws(()=>apply(old,b,{...sync,base:0},2),/base/);
  assert.throws(()=>apply(old,b,{...sync,changed:[f('../escape')]},2),/path/i);
  assert.throws(()=>apply(old,b,{...sync,changed:[f('main.ly/child')]},2),/collision/);
  assert.throws(()=>apply(old,b,{...sync,removed:['missing']},2),/deletion/);
  assert.equal(old.files.length,2);
  for(const path of ['/abs','x/../y','http:x','x//y','e\u0301.ily','x\uD800','x'.repeat(256)])assert.throws(()=>req([f('main.ly'),f(path)]));
});
test('transferred copies never detach canonical data',()=>{
  const a=req([f('main.ly',[7,8])]);const {sync}=makeSync(null,a,1);
  structuredClone(sync,{transfer:sync.changed.map(f=>f.bytes.buffer)});
  assert.deepEqual([...a.files[0].bytes],[7,8]);
});
