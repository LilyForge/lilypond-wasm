import test from 'node:test';
import assert from 'node:assert/strict';
import {linearMemoryOf} from '../../packages/compiler/engine.mjs';

const wasm=hex=>new WebAssembly.Module(Buffer.from(hex,'hex'));
const header='0061736d01000000';
test('observes exported linear memory regardless of its minified name, including growth',()=>{
  const module=wasm(header+'0503010001'+'070501016d0200');
  const instance=new WebAssembly.Instance(module);
  const memory=linearMemoryOf(module,instance,{});
  assert.equal(memory,instance.exports.m);
  assert.equal(memory.buffer.byteLength,65536);
  memory.grow(2);
  assert.equal(memory.buffer.byteLength,3*65536);
});
test('observes imported unexported memory and deduplicates re-exported memory',()=>{
  const memory=new WebAssembly.Memory({initial:1});
  const imports={m:{m:memory}};
  for(const suffix of ['', '070501016d0200']){
    const module=wasm(header+'020801016d016d020001'+suffix);
    const instance=new WebAssembly.Instance(module,imports);
    assert.equal(linearMemoryOf(module,instance,imports),memory);
  }
  memory.grow(1);
  assert.equal(memory.buffer.byteLength,2*65536);
});
test('does not fabricate a memory value for a module without memory',()=>{
  const module=wasm(header);
  assert.equal(linearMemoryOf(module,new WebAssembly.Instance(module),{}),null);
});
