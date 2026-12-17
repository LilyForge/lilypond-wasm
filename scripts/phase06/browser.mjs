import {createCompiler,createScheduler} from './packages/compiler/index.mjs';
import {summary,svgReady} from './measure.mjs';
const target=document.getElementById('result'),enc=new TextEncoder(),trials=[],checks=[],profiles=['baseline','oz-memory-128'];
const check=(v,m)=>{if(!v)throw Error(m);};
const success=r=>{check(r?.status.startsWith('succeeded'),r?.logs?.join('\n')??'Missing result');check(Number.isSafeInteger(r.linearMemory?.peakBytes),'Missing real linear memory');return r;};
const dist=p=>new URL('./profiles/'+p+'/dist/',import.meta.url);
const file=(path,source)=>({path,bytes:enc.encode(source)});
const v='\\version "2.26.0"\n';
const base=v+"\\score { { c'4 d' e' f' } \\layout {} \\midi {} }";
const req=(revision,files=[file('main.ly',base)],extra={})=>({projectId:'alpha',revision:String(revision),entry:'main.ly',files,formats:['svg','midi'],timeoutMs:90000,pointAndClick:false,...extra});
const get=async path=>{const r=await fetch(new URL(path,import.meta.url));if(!r.ok)throw Error('Missing fixture '+path);return new Uint8Array(await r.arrayBuffer());};
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const signature=async r=>JSON.stringify(await Promise.all(r.artifacts.map(async a=>[a.path,await digest(a.bytes)])));
const run=async(c,r)=>{const a=performance.now(),out=success(await c.compile(r));return {out,elapsed:performance.now()-a};};
let c,s;
try{
  const fixtures={monody:[{path:'main.ly',bytes:await get('./corpus/fixtures/monody/main.ly')}],quartet:[{path:'main.ly',bytes:await get('./corpus/fixtures/quartet/main.ly')}]};
  const fingerprints={};
  // Separate worker lifetimes: no simultaneous profile residency. Alternate order per round.
  for(let round=0;round<2;round++)for(const p of (round?profiles.slice().reverse():profiles)){
    c=createCompiler({distURL:dist(p)});
    const start=performance.now();await c.preload();trials.push({profile:p,scenario:'new-worker-preload',round,ms:performance.now()-start});
    for(const [fixture,files] of Object.entries(fixtures))for(let i=0;i<15;i++){
      const {out,elapsed}=await run(c,req(i,files,{projectId:fixture}));const sig=await signature(out);
      fingerprints[fixture]??=sig;check(sig===fingerprints[fixture],'Profile/fixture output regression '+p+'/'+fixture);
      const t=performance.now();await svgReady(out.artifacts.find(x=>x.format==='svg').bytes);
      trials.push({profile:p,fixture,round,scenario:'warm',ms:elapsed,readyMs:elapsed+performance.now()-t,linearBytes:out.linearMemory.peakBytes});
    }
    c.dispose();c=null;
  }
  c=createCompiler({distURL:dist('oz-memory-128')});
  const guard=v+'#(if (module-variable (resolve-module \'(guile)) \'phase-six-marker) (ly:error "leaked Scheme state"))\n'+
    '#(if (file-exists? "/input/gone.ily") (ly:error "leaked file"))\n'+base.slice(v.length);
  const a=req('a',[file('main.ly',guard)]), expected=await signature((await run(c,a)).out);
  const b=v+'#(module-define! (resolve-module \'(guile)) \'phase-six-marker #t)\n'+
    '#(if (not (module-variable (resolve-module \'(guile)) \'phase-six-marker)) (ly:error "mutation did not occur"))\n'+base.slice(v.length);
  await run(c,req('b',[file('main.ly',b),file('gone.ily','% transient')],{pointAndClick:true}));
  check(await signature((await run(c,a)).out)===expected,'Same-project A/B/A contamination');
  await run(c,req('b2',[file('main.ly',b),file('gone.ily','% transient')],{projectId:'beta',pointAndClick:true}));
  check(await signature((await run(c,a)).out)===expected,'A/B/A contamination');
  const bad=await c.compile(req('bad',[file('main.ly',v+"{ c'4 \\unknownCommand }")]));
  check(bad.status==='failed','Expected syntax error');
  check(await signature((await run(c,a)).out)===expected,'After error contamination');
  const oversized=v+'#(ly:message (make-string 1100000 #\\x))\n'+base.slice(v.length);
  const limited=await c.compile(req('limit',[file('main.ly',oversized)]));
  check(limited.errorKind==='resource','Expected log resource error, got '+limited.status+'/'+limited.errorKind);
  check(await signature((await run(c,a)).out)===expected,'After resource error contamination');
  const loop=req('loop',[file('main.ly',v+'#(let loop () (loop))\n{ c\'4 }')],{timeoutMs:2000});
  const timed=await c.compile(loop);check(timed.status==='timed-out','Expected timeout');
  let t=performance.now();const rec=(await run(c,a)).out;check(await signature(rec)===expected,'Timeout recovery');
  checks.push({test:'fresh A/B/A, project switch, option, syntax/log limit, timeout',status:'PASS',recoveryMs:performance.now()-t});
  c.dispose();c=null;
  s=createScheduler({distURL:dist('oz-memory-128'),debounceMs:0,recycleAfterJobs:50,observeVisibility:false});
  const slow=s.preview({...loop,timeoutMs:90000});await new Promise(r=>setTimeout(r,1500));
  const ex=s.export(a);check((await slow).outcome==='superseded','Export did not preempt preview');
  check(await signature(success((await ex).result))===expected,'Export recovery');
  const pending=s.preview({...loop,timeoutMs:90000});await new Promise(r=>setTimeout(r,1000));s.suspend();check((await pending).outcome==='cancelled','Suspend did not cancel');
  s.resume();t=performance.now();const resumed=success((await s.preview(a)).result);
  check(resumed.synchronization.mode==='full'&&await signature(resumed)===expected,'Resume snapshot mismatch');
  checks.push({test:'hard preemption, suspension and full replay',status:'PASS',recoveryMs:performance.now()-t});
  // Stress exactly 1000 real jobs. Alternate simple/complex with one complex every 10.
  const stress=[];
  for(let i=0;i<1000;i++){
    const fixture=i%10===0?'quartet':'monody',r=req(i,fixtures[fixture],{projectId:fixture});
    const start=performance.now(),result=await s.preview(r),out=success(result.result);
    check(result.outcome==='completed'&&out.revision===String(i),'Stale revision');
    check(await signature(out)===fingerprints[fixture],'Stress output mismatch at '+i);
    stress.push({i,fixture,ms:performance.now()-start,linearBytes:out.linearMemory.peakBytes,sync:out.synchronization.mode});
    if(i%10===0)target.textContent=JSON.stringify({status:'RUNNING',completed:i+1,trials,checks,stress});
  }
  s.dispose();s=null;
  const slope=rows=>{const x=rows.map(r=>r.i),y=rows.map(r=>r.linearBytes),mx=x.reduce((a,b)=>a+b)/x.length,my=y.reduce((a,b)=>a+b)/y.length;return x.reduce((n,v,i)=>n+(v-mx)*(y[i]-my),0)/x.reduce((n,v)=>n+(v-mx)**2,0);};
  const warm=Object.fromEntries(profiles.flatMap(p=>Object.keys(fixtures).map(f=>{const a=trials.filter(r=>r.profile===p&&r.fixture===f);return [p+'/'+f,{latency:summary(a.map(r=>r.ms)),ready:summary(a.map(r=>r.readyMs)),maxLinearBytes:Math.max(...a.map(r=>r.linearBytes))}];})));
  target.textContent=JSON.stringify({status:'PASS',browser:navigator.userAgent,trials,checks,stress,warm,stressSummary:{jobs:1000,failures:0,latency:summary(stress.map(r=>r.ms)),peakLinearBytes:Math.max(...stress.map(r=>r.linearBytes)),slopeBytesPerJob:slope(stress)},scope:'Allocated per-pass linear memory, not JS heap, RSS, or retained process memory; physical devices NOT RUN.'});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),trials,checks,partialStress:target.textContent});target.dataset.status='FAIL';}
finally{c?.dispose();s?.dispose();}
