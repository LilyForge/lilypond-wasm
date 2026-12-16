import {loadEngine,runJob} from './packages/compiler/engine.mjs';
let engine;
self.onmessage=async({data:m})=>{
  try{
    const samples=[];
    const observe=(phase,fields)=>samples.push({phase,...fields});
    const start=performance.now();
    if(m.type==='preload'){
      engine=await loadEngine(new URL('./dist/',import.meta.url),()=>{},observe);
      self.postMessage({ok:true,samples,elapsedMs:performance.now()-start});return;
    }
    const r=await runJob(engine,m.request,observe);
    self.postMessage({ok:true,samples,elapsedMs:performance.now()-start,status:r.status,logs:r.logs,artifacts:r.artifacts},r.artifacts.map(a=>a.bytes.buffer));
  }catch(e){self.postMessage({ok:false,error:String(e?.stack||e)});}
};
