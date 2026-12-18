// Real-browser per-pass profile: shared (zero-copy) runtime files versus the previous copying
// implementation (?impl=baseline, staged from git), plus runtime integrity against hostile writes.
// Correctness gates; timings are recorded for review, never asserted.
const impl=new URLSearchParams(location.search).get('impl');
const out=document.getElementById('result'),checks=[],rows=[];
const check=(name,ok,detail)=>{checks.push({name,ok,detail});if(!ok)throw Error(name+' '+JSON.stringify(detail??''));};
const summary=v=>{const s=[...v].sort((a,b)=>a-b),q=p=>s[Math.min(s.length-1,Math.ceil(p*s.length)-1)];return s.length?{n:s.length,min:s[0],p50:q(.5),p95:q(.95),max:s.at(-1)}:null;};
const digest=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');
const signature=async r=>JSON.stringify(await Promise.all(r.artifacts.map(async a=>[a.path,await digest(a.bytes)])));
const enc=new TextEncoder(),get=async p=>new Uint8Array(await (await fetch(p)).arrayBuffer());
const v='\\version "2.26.0"\n';
// ?impl=interleaved: both implementations resident (one worker each), warm jobs alternated ABBA
// in one session, so machine drift and session order cannot bias the comparison.
async function interleaved(){
  const fixtures={monody:await get('./monody.ly'),quartet:await get('./quartet.ly')};
  const impls={baseline:await import('./baseline/packages/compiler/index.mjs'),current:await import('./packages/compiler/index.mjs')};
  const cs=Object.fromEntries(Object.entries(impls).map(([k,m])=>[k,m.createCompiler({distURL:new URL('./dist/',location.href)})]));
  const sig={};
  for(const k of Object.keys(cs))for(const f of Object.keys(fixtures)){const r=await cs[k].compile({entry:'main.ly',files:[{path:'main.ly',bytes:fixtures[f]}],formats:['svg'],timeoutMs:90000,pointAndClick:false});check('warm-up succeeded',r.status.startsWith('succeeded'),k);}
  for(let i=0;i<40;i++){
    const fixture=i%4<2?'monody':'quartet',order=i%2?['current','baseline']:['baseline','current'];
    for(const k of (Math.floor(i/2)%2?order.slice().reverse():order)){
      const t=performance.now(),r=await cs[k].compile({entry:'main.ly',files:[{path:'main.ly',bytes:fixtures[fixture]}],formats:['svg'],timeoutMs:90000,pointAndClick:false});
      check('compilation succeeded',r.status.startsWith('succeeded'),{k,fixture});const s=await signature(r);sig[fixture]??=s;check('identical output across implementations',s===sig[fixture],{k,fixture});
      const p=r.timings.passes[0];rows.push({scenario:'interleaved',impl:k,fixture,i,totalMs:performance.now()-t,workerJobMs:r.timings.workerJobMs,instantiateAndSetupMs:p.instantiateAndSetupMs,fsSetupMs:p.fsSetupMs,mainMs:p.mainMs});
    }
  }
  for(const c of Object.values(cs))c.dispose();
  const table={};
  for(const k of Object.keys(cs))for(const f of Object.keys(fixtures))table[k+'/'+f]=Object.fromEntries(['totalMs','workerJobMs','instantiateAndSetupMs','fsSetupMs','mainMs'].map(key=>[key,summary(rows.filter(r=>r.impl===k&&r.fixture===f).map(r=>r[key]))]));
  out.textContent=JSON.stringify({status:'PASS',impl,browser:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,checks,rows,summary:table});out.dataset.status='PASS';
}
try{
  if(impl==='interleaved'){await interleaved();throw 'done';}
  check('implementation selected',['current','baseline'].includes(impl),impl);
  const {createCompiler}=await import(impl==='baseline'?'./baseline/packages/compiler/index.mjs':'./packages/compiler/index.mjs');
  const fixtures={monody:await get('./monody.ly'),quartet:await get('./quartet.ly')};
  const req=(fixture,i,files)=>({projectId:fixture,revision:String(i),entry:'main.ly',files:files??[{path:'main.ly',bytes:fixtures[fixture]}],formats:['svg'],timeoutMs:90000,pointAndClick:false});
  const c=createCompiler({distURL:new URL('./dist/',location.href)}),expected={};
  const run=async(scenario,fixture,i,files)=>{
    const t=performance.now(),r=await c.compile(req(fixture,i,files));
    check('compilation succeeded',r.status.startsWith('succeeded'),{scenario,fixture,status:r.status,logs:r.logs.slice(-3)});
    const sig=await signature(r);if(!files){expected[fixture]??=sig;check('output identical',sig===expected[fixture],{scenario,fixture,i});}
    const p=r.timings.passes[0];
    rows.push({scenario,fixture,i,totalMs:performance.now()-t,workerWasReady:r.timings.workerWasReady,preloadMs:r.timings.preloadMs,workerJobMs:r.timings.workerJobMs,
      instantiateAndSetupMs:p.instantiateAndSetupMs,fsSetupMs:p.fsSetupMs,mainMs:p.mainMs,extractMs:p.extractMs,milestones:p.milestones??null,linearBytes:r.linearMemory?.peakBytes});
    return r;
  };
  await run('first-job','monody',0);
  for(let i=1;i<=20;i++)await run('warm',i%2?'monody':'quartet',i);
  for(let i=0;i<3;i++){c.reset();await run('after-restart','monody',100+i);}
  // Hostile writes to sealed runtime files; a following job must see the runtime unchanged.
  const marker='phase06-runtime-mutation';
  // Unbuffered ports: a denied write fails at once, and no buffered data is flushed at exit.
  const hostile=v+`#(define (poke path) (let ((p (open-file path "r+b"))) (dynamic-wind (lambda () #f) (lambda () (setvbuf p 'none) (display "${marker}" p)) (lambda () (close-port p)))))
#(for-each (lambda (thunk) (catch #t thunk (lambda args #f)))
  (list (lambda () (call-with-output-file "/fonts.conf" (lambda (p) (display "${marker}" p))))
        (lambda () (poke "/fonts.conf"))
        (lambda () (poke "/guile/ccache/ice-9/boot-9.go"))
        (lambda () (chmod "/fonts.conf" #o666))
        (lambda () (truncate-file "/fonts.conf" 0))
        (lambda () (rename-file "/fonts.conf" "/input/stolen.conf"))
        (lambda () (delete-file "/fonts.conf"))))
{ c'4 }`;
  const size=()=>`(stat:size (stat "/fonts.conf"))`;
  const probe=await run('hostile','monody',200,[{path:'main.ly',bytes:enc.encode(hostile+`\n#(ly:message "fonts.conf size: ~a" ${size()})`)}]);
  const before=probe.logs.find(l=>l.startsWith('fonts.conf size:'));
  check('hostile job observed the runtime',!!before,probe.logs.slice(-5));
  const guard=v+`#(let ((text (call-with-input-file "/fonts.conf" (lambda (p) (let loop ((acc '())) (let ((ch (read-char p))) (if (eof-object? ch) (list->string (reverse acc)) (loop (cons ch acc)))))))))
  (if (string-contains text "${marker}") (ly:error "runtime mutated across jobs"))
  (ly:message "fonts.conf size: ~a" ${size()}))
{ c'4 }`;
  const after=await run('integrity-guard','monody',201,[{path:'main.ly',bytes:enc.encode(guard)}]);
  check('runtime file unchanged in next job',after.logs.includes(before),{before,after:after.logs.find(l=>l.startsWith('fonts.conf size:'))});
  await run('after-hostile','monody',202);
  await run('after-hostile','quartet',203);
  c.dispose();
  const by=(scenario,fixture,key)=>summary(rows.filter(r=>r.scenario===scenario&&(!fixture||r.fixture===fixture)).map(r=>r[key]));
  const keys=['totalMs','workerJobMs','instantiateAndSetupMs','fsSetupMs','mainMs','extractMs'];
  const table={};
  for(const [s,f] of [['first-job','monody'],['warm','monody'],['warm','quartet'],['after-restart','monody']])table[s+'/'+f]=Object.fromEntries(keys.map(k=>[k,by(s,f,k)]));
  const milestones={};
  for(const r of rows.filter(r=>r.milestones&&!['hostile','integrity-guard'].includes(r.scenario))){
    const key=(r.scenario==='warm'?'warm':r.scenario)+'/'+r.fixture;milestones[key]??={};
    for(const m of r.milestones)(milestones[key][m.label]??=[]).push(m.ms);
  }
  for(const k of Object.keys(milestones))for(const l of Object.keys(milestones[k]))milestones[k][l]=summary(milestones[k][l]);
  out.textContent=JSON.stringify({status:'PASS',impl,browser:navigator.userAgent,hardwareConcurrency:navigator.hardwareConcurrency,checks,rows,summary:table,milestones});
  out.dataset.status='PASS';
}catch(e){if(e!=='done'){out.textContent=JSON.stringify({status:'FAIL',impl,error:String(e?.stack||e),checks,rows});out.dataset.status='FAIL';}}
