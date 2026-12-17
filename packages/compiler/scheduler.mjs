import {createCompiler} from './index.mjs';
import {CompilerError,normalizeRequest} from './protocol.mjs';

// One worker, one active job; exports are FIFO, preview is a single replaceable slot.
// The caller owns durable snapshots and may resubmit the latest complete snapshot on resume.
export function createScheduler(config){
  const debounce=config.debounceMs??150,maxJobs=config.maxPendingJobs??4,maxBytes=config.maxPendingBytes??48*1024*1024;
  for(const [n,min,max] of [[debounce,0,5000],[maxJobs,1,32],[maxBytes,1,128*1024*1024]])
    if(!Number.isSafeInteger(n)||n<min||n>max)throw new CompilerError('input','Invalid scheduler limits');
  const compiler=createCompiler({...config,recycleAfterJobs:config.recycleAfterJobs??50,recycleLinearBytes:config.recycleLinearBytes??384*1024*1024});
  let preview=null,exports=[],active=null,timer=null,seq=0,closed=false,suspended=false,latest=0;
  const bytes=j=>j?.bytes??0;
  const pendingBytes=()=>bytes(preview)+exports.reduce((n,j)=>n+bytes(j),0);
  const state=()=>({suspended,disposed:closed,active:active?.kind??null,pendingJobs:exports.length+Number(!!preview),pendingBytes:pendingBytes()});
  const emit=()=>{const s=state();queueMicrotask(()=>{try{config.onState?.(s);}catch{/* observer isolation */}});};
  const clear=()=>{if(timer!==null){clearTimeout(timer);timer=null;}};
  function settle(j,outcome,result){
    if(j.settled)return;j.settled=true;j.signal?.removeEventListener('abort',j.abort);
    j.resolve({outcome,jobId:j.request.jobId,revision:j.request.revision,...(result?{result}:{})});
  }
  function stop(j,outcome){
    if(preview===j)preview=null;
    exports=exports.filter(x=>x!==j);
    if(active===j){j.discard=outcome;compiler.cancel(j.request.jobId);}
    settle(j,outcome);emit();pump();
  }
  function pump(){
    clear();if(closed||suspended||active)return;
    const j=exports.shift()??preview;
    if(!j){emit();return;}
    if(j.kind==='preview'){
      const wait=j.notBefore-Date.now();
      if(wait>0){timer=setTimeout(pump,wait);emit();return;}
      preview=null;
    }
    active=j;emit();
    const deadline=Date.now()+j.request.timeoutMs, monotonicDeadline=performance.now()+j.request.timeoutMs;
    const compilation=compiler.compile(j.request);
    // Compiler synchronously owns the normalized snapshot. Drop the scheduler
    // copy while active; retain only metadata for correlation and cancellation.
    j.request={...j.request,files:[]};j.bytes=0;
    compilation.then(result=>{
      if(j.discard)return;
      if(j.kind==='preview'&&j.id!==latest)settle(j,'superseded');
      // A timer can be delayed across a page freeze: never publish a late artifact.
      else if((Date.now()>deadline||performance.now()>monotonicDeadline)&&result.status!=='timed-out'){
        compiler.reset();settle(j,'completed',{...result,status:'timed-out',errorKind:'timeout',artifacts:[],logs:['Compilation deadline exceeded'],diagnostics:[]});
      }else if(result.revision!==j.request.revision||result.jobId!==j.request.jobId){
        settle(j,'cancelled');
      }else settle(j,'completed',result);
    },e=>{if(!j.settled){j.settled=true;j.signal?.removeEventListener('abort',j.abort);j.reject(e);}}).finally(()=>{
      if(active===j)active=null;emit();pump();
    });
  }
  function submit(kind,request,signal){
    if(closed)return Promise.reject(new CompilerError('cancelled','Scheduler disposed'));
    let r;const id=++seq;
    try{
      r=normalizeRequest(request,request?.jobId??'scheduled-'+id,false);
      if(kind==='preview'&&(!r.projectId||!r.revision))throw new CompilerError('input','Preview requires projectId and revision');
      const size=r.files.reduce((n,f)=>n+f.bytes.byteLength,0);
      const replace=kind==='preview'?preview:null;
      if(exports.length+Number(!!preview)-Number(!!replace)>=maxJobs||pendingBytes()-bytes(replace)+size>maxBytes)
        throw new CompilerError('resource','Scheduler backpressure: pending job/byte limit');
      if(signal?.aborted)return Promise.resolve({outcome:'cancelled',jobId:r.jobId,revision:r.revision});
      // Copy accepted snapshots on submission; later edits cannot mutate a queued revision.
      r=normalizeRequest(r,r.jobId);
      return new Promise((resolve,reject)=>{
        const j={id,kind,request:r,bytes:size,notBefore:Date.now()+debounce,resolve,reject,signal};
        j.abort=()=>stop(j,'cancelled');signal?.addEventListener('abort',j.abort,{once:true});
        if(kind==='preview'){
          latest=id;if(preview)settle(preview,'superseded');preview=j;
          if(active?.kind==='preview')stop(active,'superseded');
        }else{
          exports.push(j);
          if(active?.kind==='preview')stop(active,'superseded');
        }
        emit();pump();
      });
    }catch(e){return Promise.reject(e);}
  }
  function suspend(){
    if(closed||suspended)return;suspended=true;clear();
    // A real worker termination, not a background timer. Exports are never silently retried.
    if(active)stop(active,'cancelled');compiler.reset();emit();
  }
  function resume(){if(closed||!suspended)return;suspended=false;emit();pump();}
  const doc=globalThis.document,win=globalThis.window;
  const visibility=()=>doc?.visibilityState==='hidden'?suspend():resume();
  const hide=()=>suspend(),show=()=>visibility();
  if(config.observeVisibility!==false){doc?.addEventListener('visibilitychange',visibility);win?.addEventListener('pagehide',hide);win?.addEventListener('pageshow',show);visibility();}
  return Object.freeze({
    preview:(r,s)=>submit('preview',r,s),export:(r,s)=>submit('export',r,s),
    suspend,resume,getState:state,
    cancel(){if(active)stop(active,'cancelled');if(preview){settle(preview,'cancelled');preview=null;}for(const j of exports)settle(j,'cancelled');exports=[];clear();emit();},
    dispose(){if(closed)return;closed=true;clear();if(active)stop(active,'cancelled');if(preview)settle(preview,'cancelled');preview=null;for(const j of exports)settle(j,'cancelled');exports=[];compiler.dispose();doc?.removeEventListener('visibilitychange',visibility);win?.removeEventListener('pagehide',hide);win?.removeEventListener('pageshow',show);emit();}
  });
}
