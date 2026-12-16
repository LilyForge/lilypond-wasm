import {createCompiler} from './packages/compiler/index.mjs';
const c=createCompiler({distURL:new URL('./dist/',import.meta.url)});
const target=document.getElementById('result'),enc=new TextEncoder(),dec=new TextDecoder(),results=[];
const v='\\version "2.26.0"\n';
const f=(path,source)=>({path,bytes:typeof source==='string'?enc.encode(source):source});
const req=(revision,files,extra={})=>({projectId:'resources',revision,entry:'main.ly',files,formats:['svg'],timeoutMs:60000,pointAndClick:false,...extra});
const score=f('main.ly',v+"{ c'4 }");
const ok=(b,msg)=>{if(!b)throw Error(msg);};
const success=r=>ok(r.status.startsWith('succeeded'),r.status+'\n'+r.logs.join('\n'));
const marker=(r,key)=>r.logs.find(x=>x.startsWith(key))?.slice(key.length);
const load=async path=>{const response=await fetch(new URL('./fixtures/resources/'+path,import.meta.url));ok(response.ok,'Missing resource '+path);return new Uint8Array(await response.arrayBuffer());};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{
  const names=['main.ly','assets/helpers.scm','assets/é space.ttf','assets/é image.png'];
  const files=await Promise.all(names.map(async path=>f(path,await load(path))));
  const expected=JSON.parse(dec.decode(await load('expected.json')));
  const png=btoa(String.fromCharCode(...files.find(x=>x.path.endsWith('.png')).bytes));
  await c.preload();
  const a=await c.compile(req('1',files,{formats:['svg','pdf']}));success(a);
  const svgs=a.artifacts.filter(x=>x.format==='svg'),pdfs=a.artifacts.filter(x=>x.format==='pdf');
  ok(JSON.stringify(svgs.map(x=>x.path).sort())===JSON.stringify(expected.svgNames),'SVG output names differ from native');
  ok(JSON.stringify(pdfs.map(x=>x.path).sort())===JSON.stringify(expected.pdfNames),'PDF output names differ from native');
  ok(svgs.some(x=>dec.decode(x.bytes).replace(/\s+/g,'').includes(png)),'SVG does not contain original PNG');
  for(const s of svgs)ok(new DOMParser().parseFromString(dec.decode(s.bytes),'image/svg+xml').documentElement.localName==='svg','Invalid SVG');
  const pdf=dec.decode(pdfs[0].bytes);
  ok(pdf.startsWith('%PDF-')&&pdf.includes('%%EOF')&&pdf.includes('LilyForgeFixture'),'Missing PDF framing or custom embedded font');
  const pages=(pdf.match(/\/Type\s*\/Page\b/g)||[]).length;
  ok(pages===expected.pages,'PDF page count differs from native: '+pages);
  const font=marker(a,'PHASE03_FONT='),fallback=marker(a,'PHASE03_FALLBACK=');
  ok(font?.startsWith('/input/')&&font.endsWith('assets/é space.ttf'),'Custom font not selected: '+font);
  ok(fallback?.startsWith('/lilypond/fonts/otf/'),'Unexpected fallback: '+fallback);
  results.push({test:'scheme-font-png-bookparts',font,fallback,pages,outputs:a.artifacts.map(x=>({path:x.path,bytes:x.bytes.length}))});
  const fallbackSource=v+'#(ly:message (string-append "PHASE03_FALLBACK=" (ly:font-config-get-font-file "LilyForge Nonexistent Family 6a9c")))\n'+
    '#(if (string-endswith (ly:font-config-get-font-file "LilyForge Fixture") "assets/é space.ttf") (ly:error "font leaked across project"))\n'+
    '#(if (file-exists? "/input/assets/é space.ttf") (ly:error "font file leaked"))\n'+"{ d'4 }";
  const b=await c.compile(req('2',[f('main.ly',fallbackSource)],{projectId:'other'}));success(b);
  ok(marker(b,'PHASE03_FALLBACK=')===fallback,'Fallback changed between fresh instances');
  ok(b.artifacts.every(x=>x.format==='svg'&&!x.path.includes('parts')),'Old bookpart output leaked');
  results.push({test:'font-fallback-and-output-isolation',fallback,status:b.status});
  // Path schema rejection does not require invoking the worker.
  for(const path of ['../leak.ily','/host/secret','https://example.invalid/a.ily','a/../../b','a\\b','e\u0301.ily']){
    let rejected=false;try{await c.compile(req('bad',[score,f(path,'x')]));}catch(e){rejected=e.kind==='input';}
    ok(rejected,'Accepted invalid snapshot path: '+path);
  }
  const traversal=await c.compile(req('3',[f('main.ly',v+'\\include "../not-mounted-secret.ily"\n{ c\'4 }')]));
  ok(traversal.status==='failed'&&!traversal.artifacts.length,'Traversal unexpectedly resolved');
  const guards=v+String.raw`#(define (denied? thunk) (catch 'system-error (lambda () (thunk) #f) (lambda args #t)))
#(let ((cwd (getcwd)))
   (chdir "/tmp")
   (if (not (denied? (lambda () (rename-file "/input" "/tmp/escaped-input")))) (ly:error "input root renamed"))
   (if (not (denied? (lambda () (rename-file "/output" "/tmp/escaped-output")))) (ly:error "output root renamed"))
   (chdir cwd))
#(if (denied? (lambda () (symlink "/fonts.conf" "/tmp/runtime-alias")))
     (ly:message "PHASE03_ALIAS_UNAVAILABLE")
     (begin
       (if (not (denied? (lambda () (call-with-output-file "/tmp/runtime-alias" (lambda (p) (display "corrupt" p)))))) (ly:error "runtime alias writable"))
       (ly:message "PHASE03_ALIAS_PROTECTED")))
{ c'4 }
`;
  const g=await c.compile(req('4',[f('main.ly',guards)]));success(g);
  ok(g.logs.some(x=>x.includes('PHASE03_ALIAS_')),'Symlink attempt not observed');
  const linkSource=v+String.raw`#(catch 'system-error
  (lambda () (symlink "/input/private.txt" "/output/leak.svg"))
  (lambda args (ly:message "PHASE03_OUTPUT_SYMLINK_UNAVAILABLE")))
{ c'4 }
`;
  const link=await c.compile(req('5',[f('main.ly',linkSource),f('private.txt','NOT AN ARTIFACT')]));
  ok(!link.artifacts.some(x=>x.path==='leak.svg'),'Symlink exported');
  ok(link.status==='runtime-error'&&link.errorKind==='io'&&link.logs.some(x=>x.includes('Unexpected non-regular output'))||link.status.startsWith('succeeded')&&link.logs.some(x=>x.includes('PHASE03_OUTPUT_SYMLINK_UNAVAILABLE')),'Unexpected symlink result: '+link.logs.join('\n'));
  results.push({test:'traversal-and-symlink',runtimeAlias:g.logs.find(x=>x.includes('PHASE03_ALIAS_')),outputSymlink:link.status,outputSymlinkLogs:link.logs.slice(-3)});
  await c.preload();
  const cycle=await c.compile(req('6',[f('main.ly',v+'\\include "cycle.ily"\n{ c\'4 }'),f('cycle.ily','\\include "cycle.ily"')],{timeoutMs:1500}));
  ok(!cycle.status.startsWith('succeeded')&&cycle.artifacts.length===0,'Cyclic include returned output');
  const recovered=await c.compile(req('7',[score]));success(recovered);
  results.push({test:'cycle-and-recovery',status:cycle.status,errorKind:cycle.errorKind,recovered:recovered.status});
  // The driver stops the actual HTTP server before allowing the next compile.
  target.dataset.network='ready';
  for(let i=0;i<300&&target.dataset.network!=='offline';i++)await sleep(100);
  ok(target.dataset.network==='offline','Offline handshake not received');
  const offline=await c.compile(req('8',[score]));success(offline);
  ok(offline.synchronization.mode==='diff','Unexpected worker reset before offline compilation');
  const remote=await c.compile(req('9',[f('main.ly',v+'\\include "https://example.invalid/never.ily"\n{ c\'4 }')]));
  ok(remote.status==='failed'&&remote.artifacts.length===0,'External URI was not rejected by local file lookup');
  success(await c.compile(req('10',[score])));
  results.push({test:'offline-warm-compile-and-local-uri-failure',status:offline.status,remote:remote.status});
  target.textContent=JSON.stringify({status:'PASS',browser:navigator.userAgent,results});target.dataset.status='PASS';
}catch(e){target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e),results});target.dataset.status='FAIL';}finally{c.dispose();}
