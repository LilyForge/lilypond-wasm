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
 result.textContent=JSON.stringify({checks});result.dataset.status='PASS';
}catch(e){result.textContent=JSON.stringify({checks,error:String(e)});result.dataset.status='FAIL';}
