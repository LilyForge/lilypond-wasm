import test from 'node:test';
import assert from 'node:assert/strict';
import {validateProject,parseProject,loadProject,saveProject} from '../../packages/compiler/project-store.mjs';
const valid={schemaVersion:1,entry:'score.ly',active:'music.ily',files:[{path:'score.ly',text:'\\include "music.ily"'},{path:'music.ily',text:'c\'4'}]};
test('portable snapshot round trip and independent copy',()=>{
 const copy=parseProject(JSON.stringify(valid));assert.deepEqual(copy,valid);copy.files[0].text='other';assert.notEqual(copy.files[0].text,valid.files[0].text);
});
test('reject invalid, duplicate, traversal, missing active and entry',()=>{
 for(const bad of [{...valid,schemaVersion:2},{...valid,active:'absent.ily'},{...valid,files:[valid.files[1]]},{...valid,files:[...valid.files,valid.files[0]]},{...valid,files:[...valid.files,{path:'../evil.ily',text:'x'}]},{...valid,files:[{path:'score.ly',text:4}]}])assert.throws(()=>validateProject(bad));
});
test('storage unsupported leaves caller with explicit export fallback',async()=>{
 if(!globalThis.indexedDB){await assert.rejects(loadProject(),/IndexedDB unavailable/);await assert.rejects(saveProject(valid),/IndexedDB unavailable/);}
});
