import {protocolVersion,lilypondVersion,envelope,normalizeRequest} from './protocol.mjs';
import {loadEngine,runJob} from './engine.mjs';
let generation,engine,state='idle';
const send=(type,fields={},transfer=[])=>self.postMessage(envelope(generation,type,fields),transfer);
self.onmessage=async({data:m})=>{
  if(m?.type==='init'&&state==='idle'){
    generation=m.generation;state='loading';try{if(m.version!==protocolVersion)throw Error('Protocol mismatch');engine=await loadEngine(m.distURL,progress=>send('progress',{progress}));state='ready';send('ready',{lilypondVersion});}catch(e){state='failed';send('fatal',{kind:e.kind??'io',message:String(e)});}return;
  }
  if(m?.version!==protocolVersion||m.generation!==generation||m.type!=='compile'||state!=='ready'){send('fatal',{kind:'incompatibility',message:'Unexpected protocol message'});return;}
  state='running';const jobId=m.request?.jobId,sequence=m.sequence;
  try{const r=normalizeRequest(m.request,jobId,false);const result=await runJob(engine,r);state='ready';send('result',{jobId,sequence,...result},result.artifacts.map(a=>a.bytes.buffer));}
  catch(e){state='failed';send('result',{jobId,sequence,status:'runtime-error',errorKind:e.kind??'worker-crash',logs:[String(e).slice(0,4096)],artifacts:[]});}
};
