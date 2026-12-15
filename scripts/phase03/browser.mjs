import {createCompiler} from './packages/compiler/index.mjs';
const c=createCompiler({distURL:new URL('./dist/',import.meta.url)});
const target=document.getElementById('result'),enc=new TextEncoder(),dec=new TextDecoder(),results=[];
const f=(path,text)=>({path,bytes:typeof text==='string'?enc.encode(text):text});
const v='\\version "2.26.0"\n';
const main=v+'\\include "music.ily"\n\\score { \\music \\layout {} \\midi {} }';
const files=(note='c',entry=main)=>[f('main.ly',entry),f('nested/music.ily','\\include "notes.ily"\n'),f('nested/deeper/notes.ily','music = { '+note+"'4 }"),f('other/notes.ily','music = { g\'4 }'),f('é space.bin',new Uint8Array(262144).fill(255))];
const req=(revision,fs,extra={})=>({projectId:'alpha',revision,entry:'main.ly',files:fs,includePaths:['nested','nested/deeper','other'],formats:['svg','midi'],timeoutMs:60000,pointAndClick:false,...extra});
const ok=(b,msg)=>{if(!b)throw Error(msg);};
const success=r=>ok(r.status.startsWith('succeeded'),r.logs.join('\n'));
const midi=r=>r.artifacts.find(a=>a.format==='midi').bytes;
const equal=(a,b)=>a.length===b.length&&a.every((n,i)=>n===b[i]);
try{
  await c.preload();
  const a=await c.compile(req('1',files()));success(a);ok(a.synchronization.mode==='full','first full');
  const b=await c.compile(req('2',files('d')));success(b);ok(b.synchronization.mode==='diff'&&b.synchronization.changedFiles===1&&b.synchronization.transferredBytes<100,'delta');ok(!equal(midi(a),midi(b)),'changed note not seen');
  results.push({test:'real-multifile-delta',full:a.synchronization,diff:b.synchronization,outputs:b.artifacts.map(x=>x.path)});
  const deleted=files('d').filter(x=>!x.path.endsWith('/notes.ily'));const d=await c.compile(req('3',deleted));ok(d.status==='failed'&&d.synchronization.removedFiles===2,'deleted files remained visible or wrong status');
  const recovered=await c.compile(req('4',files('e')));success(recovered);
  const fresh=await c.compile(req('5',files('e'),{projectId:'beta'}));success(fresh);ok(fresh.synchronization.mode==='full'&&equal(midi(recovered),midi(fresh)),'project switch mismatch');
  results.push({test:'delete-and-project-switch',deleted:d.status,restored:recovered.status,switched:fresh.synchronization});
  const source=v+'#(if (file-exists? "/input/nested/music.ily") (ly:error "leaked project"))\n'+
    '#(if (file-exists? "/input/é space.bin") (ly:error "leaked binary"))\n'+
    '#(let ((blocked (catch #t (lambda () (call-with-output-file "/fonts.conf" (lambda (p) (display "corrupt" p))) #f) (lambda args #t)))) (if (not blocked) (ly:error "runtime writable")))\n'+
    "{ c'4 }";
  const isolated=await c.compile(req('6',[f('main.ly',source)],{projectId:'gamma',formats:['svg']}));success(isolated);ok(isolated.artifacts.every(x=>x.format==='svg'),'stale artifact');
  results.push({test:'isolated-fs-readonly-runtime',status:isolated.status});
  const dynamic=v+'#(ly:parser-include-string (format #f "~ainclude ~s" (integer->char 92) "dynamic.ily"))\n{ \\music }';
  const dyn=await c.compile(req('7',[f('main.ly',dynamic),f('dynamic.ily',"music = { f'4 }")],{projectId:'gamma',includePaths:[],formats:['svg']}));success(dyn);
  results.push({test:'dynamic-include',status:dyn.status});
  const pending=c.compile(req('8',[f('main.ly',v+'#(let loop () (loop))\n{ c\'4 }')],{projectId:'gamma',formats:['svg']}));
  await new Promise(resolve=>setTimeout(resolve,1000));ok(c.cancel(),'cancel failed');ok((await pending).status==='cancelled','wrong cancel');
  const reset=await c.compile(req('9',files('f')));success(reset);ok(reset.synchronization.mode==='full','reset did not replay full');
  results.push({test:'cancel-full-replay',synchronization:reset.synchronization});
  target.textContent=JSON.stringify({status:'PASS',browser:navigator.userAgent,results});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),results});target.dataset.status='FAIL';}finally{c.dispose();}
