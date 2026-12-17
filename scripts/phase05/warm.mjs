import {createCompiler} from './packages/compiler/index.mjs';
import {summary,svgReady} from './measure.mjs';
const target=document.getElementById('result'), trials=[], workers=new Map();
const get=async path=>{const r=await fetch(new URL(path,import.meta.url));if(!r.ok)throw Error('Missing '+path);return r;};
try {
  const profiles=await (await get('./profiles.json')).json();
  if(profiles[0]!=='baseline'||profiles.length!==4||new Set(profiles).size!==profiles.length)throw Error('Need baseline and all three candidates');
  if(profiles.some(p=>!['baseline','link-oz','memory-128','oz-memory-128'].includes(p)))throw Error('Unexpected profile');
  const fixtures=await (await get('./corpus/corpus.json')).json();
  const now=()=>performance.now();
  const order=i=>{const j=i%profiles.length, rotated=[...profiles.slice(j),...profiles.slice(0,j)];return Math.floor(i/profiles.length)%2?rotated.reverse():rotated;};
  for(const name of profiles){const c=createCompiler({distURL:new URL('./profiles/'+name+'/dist/',import.meta.url)});workers.set(name,c);const t=now();await c.preload(AbortSignal.timeout(60000));trials.push({profile:name,scenario:'warm-preload',elapsedMs:now()-t});}
  for(const id of ['monody','quartet']){
    const f=fixtures.find(x=>x.id===id);
    const files=await Promise.all(f.files.map(async path=>({path,bytes:new Uint8Array(await (await get('./corpus/fixtures/'+id+'/'+path)).arrayBuffer())})));
    let expected;
    for(let i=-1;i<30;i++)for(const name of order(i<0?0:i)){
      const t=now(), r=await workers.get(name).compile({entry:f.entry,files,formats:['svg'],timeoutMs:60000,pointAndClick:false});
      const elapsedMs=now()-t;
      if(!r.status.startsWith('succeeded'))throw Error(name+'/'+id+': '+r.logs.join('\n'));
      const a=r.artifacts.filter(a=>a.format==='svg');if(!a.length)throw Error('Missing SVG');
      const d=now();await svgReady(a[0].bytes);const decodeMs=now()-d;
      const fingerprints=await Promise.all(a.map(async x=>[x.path,Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',x.bytes)),b=>b.toString(16).padStart(2,'0')).join('')]));
      const fingerprint=JSON.stringify(fingerprints.sort((a,b)=>a[0].localeCompare(b[0])));
      if(i===-1&&name==='baseline')expected=fingerprint;
      if(fingerprint!==expected)throw Error('Browser SVG byte regression '+name+'/'+id);
      trials.push({profile:name,fixture:id,scenario:i===-1?'warmup':'warm',trial:i,elapsedMs,decodeMs,hostReadyMs:elapsedMs+decodeMs,fingerprints});
    }
  }
  const groups={};for(const row of trials.filter(r=>r.scenario==='warm'))(groups[row.profile+'/'+row.fixture]??=[]).push(row);
  target.textContent=JSON.stringify({status:'PASS',browser:navigator.userAgent,trials,summary:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,{compile:summary(v.map(r=>r.elapsedMs)),firstSvgReady:summary(v.map(r=>r.hostReadyMs))}]))});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),trials});target.dataset.status='FAIL';}
finally{for(const c of workers.values())c.dispose();}
