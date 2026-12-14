import {createCompiler} from './packages/compiler/index.mjs';
const text=id=>document.getElementById(id),enc=new TextEncoder(),c=createCompiler({distURL:new URL('./dist/',import.meta.url)});
const file=(path,source)=>({path,bytes:enc.encode(source)});
const request=(source,extra={})=>({entry:'main.ly',files:[file('main.ly',source)],formats:['svg'],timeoutMs:90000,pointAndClick:false,...extra});
const score='\\version "2.26.0"\n\\score { { c\'4 d\' e\' f\' } \\layout {} \\midi {} }';
const loop='\\version "2.26.0"\n#(let loop () (loop))\n{ c\'4 }';
const ok=(b,msg)=>{if(!b)throw Error(msg);};const succeeded=r=>r.status.startsWith('succeeded');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
text('compile').onclick=async()=>{try{const r=await c.compile(request(text('source').value));text('demo').textContent=JSON.stringify({...r,artifacts:r.artifacts.map(a=>({path:a.path,bytes:a.bytes.length}))},null,2);}catch(e){text('demo').textContent=String(e);}};
text('cancel').onclick=()=>c.cancel();
if(location.hash!=='#demo'){
const target=text('result');let heartbeats=0;const timer=setInterval(()=>heartbeats++,20);const results=[];
try{
  await c.preload();
  const valid=await c.compile(request(score,{formats:['svg','pdf','midi'],revision:'one'}));ok(succeeded(valid)&&valid.revision==='one'&&['svg','pdf','midi'].every(f=>valid.artifacts.some(a=>a.format===f&&a.bytes.length>0)),'Real compile failed: '+valid.logs.join('\n'));results.push({test:'real-multi-format',status:valid.status,outputs:valid.artifacts.map(a=>({path:a.path,bytes:a.bytes.length}))});
  const bad=await c.compile(request('\\version "2.26.0"\n{ c\'4 \\unknownCommand }'));ok(bad.status==='failed'&&bad.diagnostics.some(d=>d.severity==='error'),'Expected syntax failure');results.push({test:'syntax-error',status:bad.status});
  const before=heartbeats;const pending=c.compile(request(loop,{jobId:'loop'}));await sleep(1500);ok(c.cancel('loop'),'Loop finished before hard cancellation');const cancelled=await pending;ok(cancelled.status==='cancelled'&&heartbeats-before>=10,'Hard cancel/heartbeat failed');results.push({test:'cancel',status:cancelled.status,heartbeats:heartbeats-before});
  await c.preload();const timed=await c.compile(request(loop,{timeoutMs:1500}));ok(timed.status==='timed-out','Expected timeout');results.push({test:'timeout',status:timed.status});
  const recovered=await c.compile(request(score));ok(succeeded(recovered),'Restart failed');results.push({test:'restart',status:recovered.status});
  for(let i=0;i<5;i++){const p=c.compile(request(score,{revision:String(i)}));try{await c.compile(request(score));throw Error('Busy accepted');}catch(e){ok(e.kind==='input','Wrong busy error');}c.cancel();ok((await p).status==='cancelled','Race failed');}
  results.push({test:'rapid-races',status:'PASS'});target.textContent=JSON.stringify({status:'PASS',browser:navigator.userAgent,results});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),results});target.dataset.status='FAIL';}finally{clearInterval(timer);}
}
