const result=document.createElement('pre');result.id='result';document.body.append(result);
const $=id=>document.getElementById(id);
const checks=[];
function assert(ok,label){if(!ok)throw Error(label);checks.push(label);}
async function wait(fn){const end=Date.now()+150000;while(Date.now()<end){if(fn())return;await new Promise(r=>setTimeout(r,100));}throw Error('Timeout: '+$('status').textContent);}
async function run(id){$(id).click();await wait(()=>$('status').textContent!=='Compiling…');assert($('status').textContent.startsWith('succeeded'),id+': '+$('status').textContent);}
try{
 await import('./demo.mjs');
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
 result.textContent=JSON.stringify({checks});result.dataset.status='PASS';
}catch(e){result.textContent=JSON.stringify({checks,error:String(e)});result.dataset.status='FAIL';}
