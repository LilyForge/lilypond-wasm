import {createCompiler} from './packages/compiler/index.mjs';
import {createReusableCompiler} from './reference/src/index.mjs';
import {svgReady} from './measure.mjs';
const target=document.getElementById('result'), phases=[];
const engine=new URL(location.href).searchParams.get('engine');
let worker;
const get=async path=>{const r=await fetch(new URL(path,import.meta.url));if(!r.ok)throw Error('Missing '+path);return r;};
const marker=async(name)=>{
  const u=new URL('./phase-marker.txt',import.meta.url);u.searchParams.set('phase',name);
  const r=await fetch(u,{cache:'no-store'});if(!r.ok)throw Error('Marker HTTP '+r.status);await r.arrayBuffer();
};
const sha=async data=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),b=>b.toString(16).padStart(2,'0')).join('');
try{
  if(!['candidate','reference'].includes(engine))throw Error('Missing engine');
  const f=(await (await get('./corpus/corpus.json')).json()).find(x=>x.id==='monody');
  if(!f)throw Error('Monody fixture missing');
  const files=await Promise.all(f.files.map(async path=>({path,bytes:new Uint8Array(await (await get('./corpus/fixtures/'+f.id+'/'+path)).arrayBuffer())})));
  const source=new TextDecoder().decode(files.find(x=>x.path===f.entry).bytes);
  for(const name of ['cold','cached']){
    await marker(name+'-start');
    worker=engine==='candidate'?createCompiler({distURL:new URL('./dist/',import.meta.url)}):createReusableCompiler();
    let t=performance.now();
    if(engine==='candidate')await worker.preload(AbortSignal.timeout(60000));
    else await worker.preload({signal:AbortSignal.timeout(60000)});
    const preloadMs=performance.now()-t;
    await marker(name+'-preloaded');
    t=performance.now();
    let outputs;
    if(engine==='candidate'){
      const r=await worker.compile({entry:f.entry,files,formats:['svg'],timeoutMs:60000,pointAndClick:false});
      if(!r.status.startsWith('succeeded'))throw Error(r.logs.join('\n'));
      outputs=r.artifacts.filter(a=>a.format==='svg').map(a=>[a.path,a.bytes]);
    }else{
      const r=await worker.compile(source,{filename:f.entry,files:Object.fromEntries(files.filter(x=>x.path!==f.entry).map(x=>[x.path,x.bytes])),format:'svg',signal:AbortSignal.timeout(60000)});
      outputs=Object.entries(r.files).filter(([p])=>p.endsWith('.svg'));
    }
    const compileMs=performance.now()-t;
    if(!outputs.length||outputs.some(([,b])=>!b.length))throw Error('Missing SVG output');
    t=performance.now();await svgReady(outputs[0][1]);const decodeMs=performance.now()-t;
    phases.push({name,preloadMs,compileMs,decodeMs,artifacts:await Promise.all(outputs.map(async([path,b])=>({path,bytes:b.byteLength,sha256:await sha(b)})))});
    worker.dispose();worker=null;
    await marker(name+'-end');
  }
  target.textContent=JSON.stringify({status:'PASS',engine,browser:navigator.userAgent,phases});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',engine,error:String(e?.stack||e),phases});target.dataset.status='FAIL';}finally{worker?.dispose();}
