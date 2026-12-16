import {createCompiler} from './packages/compiler/index.mjs';
const target=document.getElementById('result'), trials=[];
const encode=new TextEncoder();
const source=String.raw`\version "2.26.0"
\score { { c'4 d' e' f' } \layout {} \midi {} }`;
const request={entry:'main.ly',files:[{path:'main.ly',bytes:encode.encode(source)}],formats:['svg'],timeoutMs:60000,pointAndClick:false};
const now=()=>performance.now();
const stats=values=>{const a=[...values].sort((x,y)=>x-y);return {n:a.length,min:a[0],p50:a[Math.ceil(a.length*.5)-1],p95:a[Math.ceil(a.length*.95)-1],max:a.at(-1)};};
let c;
try{
  // Static server uses no-store: this is worker cold startup, not persistent HTTP cache.
  for(let i=0;i<5;i++){
    c=createCompiler({distURL:new URL('./dist/',import.meta.url)});
    let t=now();await c.preload();trials.push({scenario:'new-worker-no-store',trial:i,elapsedMs:now()-t});
    t=now();const r=await c.compile(request);if(!r.status.startsWith('succeeded'))throw Error(r.logs.join('\n'));
    trials.push({scenario:'first-compile',trial:i,elapsedMs:now()-t,engineElapsedMs:r.elapsedMs});c.dispose();c=null;
  }
  c=createCompiler({distURL:new URL('./dist/',import.meta.url)});await c.preload();
  const warm=await c.compile(request);if(!warm.status.startsWith('succeeded'))throw Error(warm.logs.join('\n'));
  for(let i=0;i<30;i++){
    const t=now(),r=await c.compile(request);
    if(!r.status.startsWith('succeeded'))throw Error(r.logs.join('\n'));
    const bytes=r.artifacts.find(x=>x.format==='svg').bytes;
    const xml=new DOMParser().parseFromString(new TextDecoder().decode(bytes),'image/svg+xml');
    if(xml.documentElement.localName!=='svg'||xml.querySelector('parsererror'))throw Error('Invalid SVG');
    trials.push({scenario:'warm-compile',trial:i,elapsedMs:r.elapsedMs,hostReadyMs:now()-t,outputBytes:bytes.length});
  }
  const scenarios=Object.fromEntries([...new Set(trials.map(t=>t.scenario))].map(s=>[s,stats(trials.filter(t=>t.scenario===s).map(t=>t.elapsedMs))]));
  target.textContent=JSON.stringify({status:'PASS',browser:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,deviceMemoryGiB:navigator.deviceMemory??null,scenarioNote:'No-store HTTP; same profile; one unmeasured warmup; no physical mobile or peak memory claim',trials,scenarios});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),trials});target.dataset.status='FAIL';}finally{c?.dispose();}
