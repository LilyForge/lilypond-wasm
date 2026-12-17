const result=document.createElement('pre');result.id='result';document.body.append(result);
const $=id=>document.getElementById(id);
const checks=[];
function assert(ok,label){if(!ok)throw Error(label);checks.push(label);}
async function wait(fn){const end=Date.now()+150000;while(Date.now()<end){if(fn())return;await new Promise(r=>setTimeout(r,100));}throw Error('Timeout: '+$('status').textContent);}
async function run(id){$(id).click();await wait(()=>$('status').textContent!=='Compiling…');assert($('status').textContent.startsWith('succeeded'),id+': '+$('status').textContent);}
try{
 const {sanitizeSVG}=await import('./demo.mjs');
 const hostile=sanitizeSVG('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" onload="alert(1)"><script>alert(1)</script><foreignObject/><image href="https://example.invalid/a"/><a href="javascript:alert(1)" data-location="fake"><path style="fill:red" fill="url(https://example.invalid/b)" d="M0 0"/></a><use xlink:href="https://example.invalid/c"/><a xlink:href="textedit:///input/score.ly:1:0:1"><path d="M0 0"/></a></svg>');
 assert(!hostile.querySelector('script,foreignObject,image,[onload],[style],[href]')&&!hostile.hasAttribute('onload'),'unsafe SVG elements and attributes removed');
 assert(!hostile.querySelector('use').hasAttributeNS('http://www.w3.org/1999/xlink','href'),'external use removed');
 assert(!hostile.querySelector('path').hasAttribute('fill'),'external paint removed');
 assert(hostile.querySelectorAll('[data-location]').length===1,'only generated source location retained');
 // Actual cold / unchanged / changed revisions, not a result-cache benchmark.
 const reports=()=>JSON.parse($('performance').textContent);
 const latest=()=>reports().at(-1);
 async function measuredPreview(){
   await run('compile');
   await wait(()=>latest()?.firstSvgMountedMs!==undefined);
   const report=latest(),t=report.timings;
   assert(t&&typeof t.workerWasReady==='boolean'&&Number.isFinite(t.preloadMs)&&Number.isFinite(t.workerJobMs)&&t.passes.length===1&&t.passes[0].format==='svg','real compiler phase timings');
   for(const k of ['instantiateAndSetupMs','fsSetupMs','mainMs','extractMs'])assert(Number.isFinite(t.passes[0][k])&&t.passes[0][k]>=0,'timing: '+k);
   return report;
 }
 const cold=await measuredPreview();
 assert(!cold.timings.workerWasReady&&cold.synchronization.mode==='full','first worker cold');
 const untouched=await measuredPreview();
 assert(untouched.timings.workerWasReady&&untouched.synchronization.mode==='diff'&&untouched.synchronization.changedFiles===0,'unchanged source retains worker');
 const before=$('pages').querySelector('svg').outerHTML;
 $('source').value=$('source').value.replace("d' e'","g' e'");
 $('source').dispatchEvent(new Event('input'));
 const edited=await measuredPreview();
 assert(edited.timings.workerWasReady&&edited.synchronization.mode==='diff'&&edited.synchronization.changedFiles===1,'edited source retains worker');
 assert($('pages').querySelector('svg').outerHTML!==before,'edited note changes rendered output');
 checks.push({performance:{cold,untouched,edited}});
 
 $('source').value=String.raw`\version "2.26.0"
\score { { c'4 d' e' f' \pageBreak g'4 a' b' c'' } \layout {} \midi {} }`;
 $('source').dispatchEvent(new Event('input'));
 await run('compile');
 assert($('pages').children.length>=2,'multiple pages');
 await wait(()=>$('pages').querySelector('[data-location]'));
 const link=$('pages').querySelector('[data-location]');
 link.dispatchEvent(new MouseEvent('click',{bubbles:true}));
 assert(document.activeElement===$('source'),'point-and-click focuses source');
 assert($('source').selectionEnd>$('source').selectionStart,'source selection');
 for(const [id,magic] of [['pdf','%PDF-'],['svg','<svg'],['midi','MThd']]){
 await run(id);
 const links=[...$('downloads').querySelectorAll('a')];assert(links.length>0,id+' downloads');
 for(const a of links){const bytes=await (await fetch(a.href)).arrayBuffer();const s=new TextDecoder().decode(bytes);assert(s.includes(magic),id+' signature');if(id==='svg')assert(!s.includes('textedit://'),'public SVG without source links');}
 }
 const upload=document.querySelector('input[type=file]');
 const included="melody = { %{ é𝄞 %} \t c'4 d' e' f' }";
 const transfer=new DataTransfer();
 transfer.items.add(new File([included],'melody.ily',{type:'text/plain'}));
 upload.files=transfer.files;upload.dispatchEvent(new Event('change'));
 const picker=document.querySelector('select[aria-label="Source file"]');
 await wait(()=>[...picker.options].some(o=>o.value==='melody.ily'));
 $('source').value='\\include "melody.ily"\n\\score { \\melody \\layout {} }';
 $('source').dispatchEvent(new Event('input'));
 await run('compile');
 await wait(()=>$('pages').querySelector('[data-location*="melody.ily"]'));
 const target=$('pages').querySelector('[data-location*="melody.ily"]');
 target.dispatchEvent(new MouseEvent('click',{bubbles:true}));
 assert(picker.value==='melody.ily','included file selected');
 assert($('source').value===included,'included source restored');
 assert($('source').selectionStart===included.indexOf("c'4") || ["d'","e'","f'"].some(n=>included.indexOf(n)===$('source').selectionStart),'included note selected: '+JSON.stringify({href:target.getAttribute('data-location'),start:$('source').selectionStart,end:$('source').selectionEnd,selected:$('source').value.slice($('source').selectionStart,$('source').selectionEnd)}));
 picker.value='score.ly';picker.dispatchEvent(new Event('change'));
 $('source').value="\\score { { "+Array.from({length:12},()=>"c'4 d' e' f'").join(" \\pageBreak ")+" } \\layout {} }";
 $('source').dispatchEvent(new Event('input'));
 const started=performance.now();await run('compile');
 const pages=$('pages');assert(pages.children.length>=12,'long score page count');
 await wait(()=>pages.firstElementChild.querySelector('svg'));
 const initial=pages.querySelectorAll('svg').length;
 assert(initial<pages.children.length,'initial viewport mounts subset');
 pages.scrollTop=pages.scrollHeight;
 await wait(()=>pages.lastElementChild.querySelector('svg')&&!pages.firstElementChild.querySelector('svg'));
 checks.push({virtualization:{pages:pages.children.length,initialMounted:initial,finalMounted:pages.querySelectorAll('svg').length,elapsedMs:Math.round(performance.now()-started)}});
 result.textContent=JSON.stringify({checks});result.dataset.status='PASS';
}catch(e){result.textContent=JSON.stringify({checks,error:String(e)});result.dataset.status='FAIL';}
