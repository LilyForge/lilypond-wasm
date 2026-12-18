// Real-browser restart cost: retained compiled Module, suspension and superseded previews.
// Correctness and worker-lifetime checks gate; timings and policy decisions are recorded for review,
// never asserted. ?mode=retained|fresh runs in its own browser session: V8 shares compiled code for
// identical bytes while any Module is alive in the process, so both modes in one page would confound.
import {createCompiler,createScheduler} from './packages/compiler/index.mjs';
const out=document.getElementById('result'),checks=[],rows=[];
const dist=new URL('./dist/',import.meta.url),enc=new TextEncoder();
const check=(name,ok,detail)=>{checks.push({name,ok,detail});if(!ok)throw Error(name+' '+JSON.stringify(detail??''));};
const summary=v=>{const s=[...v].sort((a,b)=>a-b),q=p=>s[Math.min(s.length-1,Math.ceil(p*s.length)-1)];return {n:s.length,min:s[0],p50:q(.5),p95:q(.95),max:s.at(-1)};};
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const signature=async r=>JSON.stringify(await Promise.all(r.artifacts.map(async a=>[a.path,await digest(a.bytes)])));
const monody=new Uint8Array(await (await fetch('./monody.ly')).arrayBuffer());
// Edits only change a trailing comment: identical output, distinct revisions.
const req=(revision,extra={})=>({projectId:'restart',revision:String(revision),entry:'main.ly',files:[{path:'main.ly',bytes:new Uint8Array([...monody,...enc.encode(`\n% edit ${revision}\n`)])}],formats:['svg'],timeoutMs:90000,pointAndClick:false,...extra});
const ok=r=>{check('compilation succeeded',r?.status?.startsWith('succeeded'),r?.status);return r;};
const ROUNDS=5,BURST=8,INTERVAL=450,mode=new URLSearchParams(location.search).get('mode');
let expected;
try{
  check('mode selected',['retained','fresh'].includes(mode),mode);
  const retain=mode==='retained';
  // 1. Module reuse correctness and restart cost after an explicit worker reset.
  const c=createCompiler({distURL:dist,retainModule:retain});
  {const r=ok(await c.compile(req('warm')));expected=await signature(r);rows.push({scenario:'first-load',mode,round:0,totalMs:r.elapsedMs,preloadMs:r.timings.preloadMs,workerJobMs:r.timings.workerJobMs});c.reset();}
  for(let round=0;round<ROUNDS;round++){
    const start=performance.now(),r=ok(await c.compile(req('restart-'+round)));
    check('new worker after reset',r.timings.workerWasReady===false);
    check('module reuse matches mode',r.timings.moduleReused===retain,{mode,moduleReused:r.timings.moduleReused});
    check('output identical after restart',await signature(r)===expected,mode);
    rows.push({scenario:'restart',mode,round,totalMs:performance.now()-start,preloadMs:r.timings.preloadMs,workerJobMs:r.timings.workerJobMs,linearBytes:r.linearMemory?.peakBytes});
    c.reset();
  }
  const diag=c.getDiagnostics();
  check('Module reuse count follows mode',diag.moduleReuses===(retain?ROUNDS:0)&&diag.retainedModule===retain,diag);
  c.dispose();
  // 2. Suspension and resume: the retained page keeps the Module, the fresh page releases it.
  const release=!retain;
  for(let round=0;round<ROUNDS;round++){
    const s=createScheduler({distURL:dist,debounceMs:0,observeVisibility:false,retainModule:retain,releaseModuleOnSuspend:release});
    ok((await s.preview(req('before-suspend'))).result);s.suspend();s.resume();
    const start=performance.now(),r=ok((await s.preview(req('after-resume'))).result);
    check('resume starts a new worker',r.timings.workerWasReady===false);
    check('resume module reuse follows policy',r.timings.moduleReused===!release,{release});
    check('resume output identical',await signature(r)===expected);
    rows.push({scenario:'resume',mode:release?'release-module':'keep-module',round,totalMs:performance.now()-start,preloadMs:r.timings.preloadMs});
    s.dispose();
  }
  // 3. Burst of edits arriving while the previous preview is still running (alternated policies).
  const bursts={adaptive:[],terminate:[]};
  for(let round=0;round<4;round++)for(const policy of (round%2?['terminate','adaptive']:['adaptive','terminate'])){
    const s=createScheduler({distURL:dist,debounceMs:150,observeVisibility:false,supersede:policy,retainModule:retain});
    ok((await s.preview(req('burst-warm'))).result);ok((await s.preview(req('burst-warm-2'))).result);
    const before=s.getDiagnostics(),jobs=[],t0=performance.now();let lastSubmit;
    for(let i=0;i<BURST;i++){lastSubmit=performance.now();jobs.push(s.preview(req('burst-'+round+'-'+i)));if(i<BURST-1)await new Promise(r=>setTimeout(r,INTERVAL));}
    const results=await Promise.all(jobs),final=results.at(-1);
    check('latest edit completes',final.outcome==='completed',results.map(x=>x.outcome));
    check('final revision is the latest edit',final.result.revision==='burst-'+round+'-'+(BURST-1));
    check('burst output identical',await signature(final.result)===expected);
    const after=s.getDiagnostics();
    const row={scenario:'burst',mode:policy,module:mode,round,lastEditToResultMs:performance.now()-lastSubmit,totalMs:performance.now()-t0,
      workerStarts:after.workerStarts-before.workerStarts,completed:results.filter(x=>x.outcome==='completed').length,decisions:after.supersede,restartEstimateMs:after.restartEstimateMs,terminations:after.terminations};
    rows.push(row);bursts[policy].push(row);s.dispose();
  }
  const starts=p=>bursts[p].reduce((n,r)=>n+r.workerStarts,0);
  // Policy correctness is a decision rule, not an outcome: terminate never finishes; adaptive may do either.
  check('terminate policy never finishes a superseded preview',bursts.terminate.every(r=>r.decisions.finish===0));
  const by=(scenario,mode,key)=>summary(rows.filter(r=>r.scenario===scenario&&r.mode===mode).map(r=>r[key]));
  out.textContent=JSON.stringify({status:'PASS',mode,browser:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,checks,rows,summary:{
    firstLoadPreload:by('first-load',mode,'preloadMs'),
    restartTotal:by('restart',mode,'totalMs'),restartPreload:by('restart',mode,'preloadMs'),restartJob:by('restart',mode,'workerJobMs'),
    resumeTotal:by('resume',release?'release-module':'keep-module','totalMs'),resumePreload:by('resume',release?'release-module':'keep-module','preloadMs'),
    burstLastEditToResult:{adaptive:by('burst','adaptive','lastEditToResultMs'),terminate:by('burst','terminate','lastEditToResultMs')},
    burstWorkerStarts:{adaptive:starts('adaptive'),terminate:starts('terminate')},
    burstDecisions:{adaptive:bursts.adaptive.map(r=>r.decisions),terminate:bursts.terminate.map(r=>r.decisions)}}});
  out.dataset.status='PASS';
}catch(e){out.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),checks,rows});out.dataset.status='FAIL';}
