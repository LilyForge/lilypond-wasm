import {createCompiler} from './packages/compiler/index.mjs';
import {createReusableCompiler} from './reference/src/index.mjs';
import {summary,svgReady,pointLinks} from './measure.mjs';
const target=document.getElementById('result'), trials=[], corpusResults=[], links=[];
const now=()=>performance.now(), enc=new TextEncoder(), dec=new TextDecoder();
const get=async path=>{const r=await fetch(new URL(path,import.meta.url));if(!r.ok)throw Error('Missing '+path);return r;};
const fixtures=await (await get('./corpus/corpus.json')).json();
const sourceFiles=new Map();
for(const f of fixtures)sourceFiles.set(f.id,await Promise.all(f.files.map(async path=>({path,bytes:new Uint8Array(await (await get('./corpus/fixtures/'+f.id+'/'+path)).arrayBuffer())}))));
const order=i=>i%2?['reference','candidate']:['candidate','reference'];
const make=name=>name==='candidate'?createCompiler({distURL:new URL('./dist/',import.meta.url)}):createReusableCompiler();
const deadline=()=>AbortSignal.timeout(60000);
async function preload(name,c){if(name==='candidate')await c.preload(deadline());else await c.preload({signal:deadline()});}
async function compile(name,c,f,format,pointAndClick=false){
  const files=sourceFiles.get(f.id), start=now();
  if(name==='candidate'){
    const r=await c.compile({entry:f.entry,files,formats:[format],timeoutMs:60000,pointAndClick});
    return {elapsedMs:now()-start,status:r.status,logs:r.logs,outputs:r.artifacts.map(a=>[a.path,a.bytes])};
  }
  if(pointAndClick)throw Error('Sightread public API does not expose point-and-click');
  try{
    const r=await c.compile(dec.decode(files.find(x=>x.path===f.entry).bytes),{filename:f.entry,files:Object.fromEntries(files.filter(x=>x.path!==f.entry).map(x=>[x.path,x.bytes])),format,signal:deadline()});
    return {elapsedMs:now()-start,status:'succeeded',logs:r.logs,outputs:Object.entries(r.files)};
  }catch(e){if(!Number.isInteger(e.exitCode))throw e;return {elapsedMs:now()-start,status:'failed',logs:e.logs,outputs:[]};}
}
const valid=(f,r,format)=>{
  if(f.expect==='error'){if(r.status!=='failed'||!r.logs.some(s=>/\berror:/i.test(s)))throw Error('Expected compiler diagnostic '+f.id);return [];}
  if(!r.status.startsWith('succeeded'))throw Error(f.id+': '+r.logs.join('\n'));
  if(f.expect==='warning'&&!r.logs.some(s=>s.includes('Phase04 intentional warning')))throw Error('Missing warning');
  const outputs=r.outputs.filter(([path])=>format==='midi'?/\.midi?$/.test(path):path.endsWith('.'+format));
  if(!outputs.length||outputs.some(([,b])=>!b.length))throw Error('Missing artifact '+f.id+'/'+format);
  return outputs;
};
async function trial(name,c,f,scenario,i){
  const r=await compile(name,c,f,'svg');const outputs=valid(f,r,'svg');
  const t=now();await svgReady(outputs[0][1]);const ready=now()-t;
  trials.push({engine:name,fixture:f.id,scenario,trial:i,elapsedMs:r.elapsedMs,decodeMs:ready,hostReadyMs:r.elapsedMs+ready,outputBytes:outputs.reduce((n,[,b])=>n+b.length,0)});
}
let active=[];
try{
  const mode=new URL(location.href).searchParams.get('mode')??'warm';
  const simple=fixtures.find(f=>f.id==='monody');
  if(mode==='startup'){
    const i=Number(new URL(location.href).searchParams.get('trial')??0);
    // Each engine has a separate browser session and profile, selected by driver.
    const name=new URL(location.href).searchParams.get('engine');
    if(!['candidate','reference'].includes(name))throw Error('Missing engine');
    for(const scenario of ['cold-profile','cached-new-worker']){
      const c=make(name);active.push(c);const t=now();await preload(name,c);
      trials.push({engine:name,fixture:simple.id,scenario,trial:i,elapsedMs:now()-t});
      await trial(name,c,simple,scenario+'-first-compile',i);
      c.dispose();active=[];
    }
  }else{
    const cs={};for(const name of order(0)){cs[name]=make(name);active.push(cs[name]);await preload(name,cs[name]);}
    // Full real-browser corpus, one observation per engine/format. Not a latency distribution.
    for(const [i,f] of fixtures.entries())for(const format of f.formats)for(const name of order(i)){
      const r=await compile(name,cs[name],f,format);const outputs=valid(f,r,format), artifacts=[];
      for(const [path,b] of outputs){
        if(format==='svg')await svgReady(b);
        artifacts.push({path,bytes:b.length,sha256:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('')});
      }
      corpusResults.push({engine:name,fixture:f.id,format,status:r.status,elapsedMs:r.elapsedMs,logs:r.logs,artifacts});
    }
    for(const id of ['monody','quartet']){
      const f=fixtures.find(x=>x.id===id);
      for(const name of order(0))await trial(name,cs[name],f,'warmup',0);
      for(let i=0;i<30;i++)for(const name of order(i))await trial(name,cs[name],f,'warm',i);
    }
    const f=fixtures.find(x=>x.id==='includes');
    const on=await compile('candidate',cs.candidate,f,'svg',true), off=await compile('candidate',cs.candidate,f,'svg',false);
    for(const [,bytes] of valid(f,on,'svg'))links.push(...pointLinks(dec.decode(bytes),f.files));
    if(!links.some(x=>x.file==='notes.ily'))throw Error('No link to nested included note source');
    for(const link of links){
      const text=dec.decode(sourceFiles.get(f.id).find(x=>x.path===link.file).bytes);
      if(link.line>text.split('\n').length)throw Error('Source line outside file');
    }
    for(const [,bytes] of valid(f,off,'svg'))if(pointLinks(dec.decode(bytes),f.files).length)throw Error('Point-and-click disabled but URI present');
  }
  const grouped={};for(const t of trials){const key=[t.engine,t.fixture,t.scenario].join('/');(grouped[key]??=[]).push(t.elapsedMs);}
  target.textContent=JSON.stringify({status:'PASS',mode,browser:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,deviceMemoryGiB:navigator.deviceMemory??null,trials,summary:Object.fromEntries(Object.entries(grouped).map(([k,v])=>[k,summary(v)])),corpusResults,pointAndClick:{links,scope:'URI and included source line; editor navigation and PDF links not tested'}});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),trials,corpusResults,links});target.dataset.status='FAIL';}finally{for(const c of active)c.dispose();}
