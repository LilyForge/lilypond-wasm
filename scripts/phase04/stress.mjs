import {createCompiler} from './packages/compiler/index.mjs';
import {summary} from './measure.mjs';
const target=document.getElementById('result'), trials=[], profile=[];
const enc=new TextEncoder(), dec=new TextDecoder(), now=()=>performance.now();
const source=n=>'\\version "2.26.0"\n\\score { { '+(n%2?"d'":"c'")+"4 e' f' g' } \\layout {} \\midi {} }";
const request=n=>({entry:'main.ly',files:[{path:'main.ly',bytes:enc.encode(source(n))}],formats:['svg','midi'],includePaths:[],timeoutMs:60000,pointAndClick:false});
let c,worker;
const rpc=m=>new Promise((resolve,reject)=>{
  const timer=setTimeout(()=>{worker.terminate();reject(Error('Profile timeout'));},60000);
  worker.onmessage=({data})=>{clearTimeout(timer);data.ok?resolve(data):reject(Error(data.error));};
  worker.onerror=e=>{clearTimeout(timer);reject(Error(e.message));};worker.postMessage(m);
});
async function digest(b){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');}
async function check(r){
  if(!r.status.startsWith('succeeded'))throw Error(r.logs.join('\n'));
  const svg=r.artifacts.find(x=>x.format==='svg'), midi=r.artifacts.find(x=>x.format==='midi');
  if(!svg||!midi||!dec.decode(svg.bytes).includes('<svg')||dec.decode(midi.bytes.subarray(0,4))!=='MThd')throw Error('Missing or invalid artifacts');
  return digest(midi.bytes);
}
try{
  // Establish independent output fingerprints via the production public API.
  c=createCompiler({distURL:new URL('./dist/',import.meta.url)});await c.preload();
  const expected=[await check(await c.compile(request(0))),await check(await c.compile(request(1)))];
  if(expected[0]===expected[1])throw Error('Alternating musical fixtures identical');
  c.dispose();c=null;
  // Separate instrumented internal path, same engine; sample linear memory per fresh instance.
  worker=new Worker(new URL('./profile-worker.mjs',import.meta.url),{type:'module'});
  const preload=await rpc({type:'preload'});profile.push({scenario:'preload',elapsedMs:preload.elapsedMs,samples:preload.samples});
  for(let i=0;i<30;i++){
    const r=await rpc({type:'compile',request:request(i)});const hash=await check(r);
    if(hash!==expected[i%2])throw Error('Profile output differs');
    profile.push({scenario:'warm',trial:i,elapsedMs:r.elapsedMs,samples:r.samples});
    const passes=r.samples.filter(s=>s.phase==='pass');
    const pageSize=65536;
    const valid=n=>Number.isSafeInteger(n)&&n>0&&n%pageSize===0;
    if(passes.length!==1||passes.some(s=>!valid(s.initialLinearBytes)||!valid(s.finalLinearBytes)||s.finalLinearBytes<s.initialLinearBytes))
      throw Error('Linear memory unavailable or unexpected shrinking: '+JSON.stringify(passes));
  }
  worker.terminate();worker=null;
  // Use a new public worker after profiling, with two checked warmups and no
  // concurrent profiling worker, before retaining all 1,000 sequential jobs.
  c=createCompiler({distURL:new URL('./dist/',import.meta.url)});await c.preload();
  for(let i=0;i<2;i++)if(await check(await c.compile(request(i)))!==expected[i])throw Error('Stress warmup output differs');
  for(let i=0;i<1000;i++){
    const t=now(),r=await c.compile(request(i)), hash=await check(r);
    if(hash!==expected[i%2])throw Error('State contamination at job '+i);
    trials.push({job:i,elapsedMs:r.elapsedMs,hostCheckMs:now()-t,midiSha256:hash});
    if(i%10===0){target.textContent=JSON.stringify({status:'RUNNING',completed:i+1,trials});}
  }
  c.dispose();c=null;
  target.textContent=JSON.stringify({status:'PASS',browser:navigator.userAgent,trials,summary:summary(trials.map(t=>t.elapsedMs)),profile,memoryScope:'Actual WebAssembly.Memory.buffer.byteLength at callMain boundaries; final size is peak for nonshrinking unshared linear memory during successful callMain, not RSS or total JS heap. No retained memory or GC attribution.'});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),trials,profile});target.dataset.status='FAIL';}finally{c?.dispose();worker?.terminate();}
