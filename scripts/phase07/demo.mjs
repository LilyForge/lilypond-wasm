import {createScheduler} from './packages/compiler/index.mjs';
const $=id=>document.getElementById(id);
const source=$('source'),pages=$('pages'),downloads=$('downloads');
const scheduler=createScheduler({distURL:new URL('./dist/',import.meta.url),debounceMs:0,onState:s=>{$('cancel').disabled=!s.active&&!s.pendingJobs;}});
let revision=0, urls=[];
const perfHistory=[];
function showPerformance(){ $('performance').textContent=JSON.stringify(perfHistory,null,2); }
function recordPerformance(result,format,started){
 const record={revision:result.revision,format,status:result.status,elapsedMs:Math.round(result.elapsedMs),clickToResultMs:Math.round(performance.now()-started),synchronization:result.synchronization,linearMemory:result.linearMemory,timings:result.timings};
 perfHistory.push(record);if(perfHistory.length>12)perfHistory.shift();showPerformance();return record;
}
// Start from the markup text, not a value the browser restored from an earlier page load
// (Firefox restores textarea content on reload, which would look like a saved project).
source.value=source.defaultValue;
const files=new Map([['score.ly',source.value]]);
let active='score.ly';
const picker=document.createElement('select');picker.setAttribute('aria-label','Source file');
function refresh(){picker.replaceChildren(...Array.from(files.keys(),name=>new Option(name,name)));picker.value=active;}
function activate(name){active=name;source.value=files.get(name);refresh();}
picker.onchange=()=>activate(picker.value);
const upload=document.createElement('input');upload.type='file';upload.multiple=true;upload.accept='.ly,.ily';upload.setAttribute('aria-label','Add source files');
source.before(picker,upload);refresh();
upload.onchange=async()=>{for(const file of upload.files){if(!/^[\w.-]+\.(ly|ily)$/.test(file.name))continue;files.set(file.name,await file.text());}activate(active);invalidate();upload.value='';};
const mounts=new WeakMap();
const observer=new IntersectionObserver(entries=>{for(const entry of entries){const mount=mounts.get(entry.target);if(!mount)continue;if(entry.isIntersecting){try{mount();}catch(e){$('status').textContent='Preview error: '+String(e);}}else if(entry.target.firstChild){entry.target.style.minHeight=entry.target.getBoundingClientRect().height+'px';entry.target.replaceChildren();}}},{root:pages,rootMargin:'800px'});
function clearPages(){observer.disconnect();pages.replaceChildren();}
function clearDownloads(){for(const url of urls)URL.revokeObjectURL(url);urls=[];downloads.replaceChildren();}
function selectLocation(href){
 const m=/^textedit:\/\/(.*):(\d+):(\d+):(\d+)$/.exec(href);
 if(!m)return;
 let name;try{name=decodeURIComponent(m[1]).split('/').pop();}catch{return;}if(!files.has(name))return;activate(name);
 const lines=source.value.split('\n'),line=Number(m[2])-1;
 if(line<0||line>=lines.length)return;
 const start=lines.slice(0,line).reduce((n,s)=>n+s.length+1,0);
 const col=Array.from(lines[line]).slice(0,Number(m[3])).join('').length;
 source.focus();source.setSelectionRange(start+col,Math.min(start+col+1,start+lines[line].length));
}
export function sanitizeSVG(markup){
 if(typeof markup!=='string'||markup.length>16*1024*1024||/<!DOCTYPE|<!ENTITY/i.test(markup))throw Error('Unsafe SVG document');
 const doc=new DOMParser().parseFromString(markup,'image/svg+xml');
 if(doc.documentElement.localName!=='svg'||doc.querySelector('parsererror'))throw Error('Invalid SVG');
 const allowed=new Set(['svg','g','path','rect','circle','ellipse','line','polyline','polygon','text','tspan','defs','use','symbol','clipPath','a','title','desc']);
 const elements=doc.querySelectorAll('*');
 if(elements.length>250000)throw Error('SVG element limit');
 for(const el of elements){
 if(el.namespaceURI!=='http://www.w3.org/2000/svg'||!allowed.has(el.localName)){el.remove();continue;}
 let location=null;
 for(const attr of [...el.attributes]){
 const name=attr.localName,value=attr.value;
 if(attr.namespaceURI&&(attr.namespaceURI!=='http://www.w3.org/1999/xlink'||name!=='href')){el.removeAttributeNode(attr);continue;}
 if(name==='data-location'){el.removeAttributeNode(attr);continue;}
 if(name==='href'){
 if(el.localName==='a'&&value.length<=2048&&/^textedit:\/\/[^\u0000-\u001f]+:\d+:\d+:\d+$/.test(value))location=value;
 if(el.localName!=='use'||!/^#[\w.-]+$/.test(value))el.removeAttributeNode(attr);
 }else if(name.toLowerCase().startsWith('on')||name==='style'||/url\s*\(/i.test(value)&&!/^url\(#[\w.-]+\)$/.test(value)||!['id','class','viewBox','width','height','x','y','x1','x2','y1','y2','cx','cy','r','rx','ry','d','points','transform','fill','stroke','stroke-width','stroke-linecap','stroke-linejoin','fill-rule','opacity','font-family','font-size','font-weight','text-anchor','clip-path','version','xmlns','data-location'].includes(name))el.removeAttributeNode(attr);
 }
 if(location)el.setAttribute('data-location',location);
 }
 if(doc.documentElement.namespaceURI!=='http://www.w3.org/2000/svg')throw Error('Invalid SVG namespace');
 return document.importNode(doc.documentElement,true);
}
function render(artifacts,onFirstMount){
 let first=true;
 clearPages();
 for(const a of artifacts.filter(a=>a.format==='svg').sort((a,b)=>a.path.localeCompare(b.path,undefined,{numeric:true}))){
 const wrapper=document.createElement('div');wrapper.style.minHeight='800px';wrapper.style.background='white';wrapper.style.marginBottom='1rem';pages.append(wrapper);
 mounts.set(wrapper,()=>{if(wrapper.firstChild)return;
 const startMount=performance.now();const svg=sanitizeSVG(new TextDecoder().decode(a.bytes));svg.style.width=$('zoom').value+'%';svg.style.height='auto';
 svg.addEventListener('click',e=>{const a=e.target.closest('[data-location]');if(a){e.preventDefault();selectLocation(a.getAttribute('data-location'));}});
 wrapper.append(svg);wrapper.style.minHeight='0';if(first){first=false;onFirstMount?.(performance.now()-startMount);}});observer.observe(wrapper);
 }
}
async function run(format, preview = false){
 const started=performance.now(),current=++revision, snapshot=JSON.stringify([...files]);
 $('status').textContent='Compiling…';$('logs').textContent='';
 try{
 const request={projectId:'demo',revision:String(current),entry:'score.ly',files:[...files].map(([path,value])=>({path,bytes:new TextEncoder().encode(value)})),formats:[format],timeoutMs:120000,pointAndClick:preview};
 const outcome=await (preview?scheduler.preview(request):scheduler.export(request));
 if(current!==revision||snapshot!==JSON.stringify([...files]))return;
 if(outcome.outcome!=='completed'){$('status').textContent=outcome.outcome;return;}
 const result=outcome.result;const report=recordPerformance(result,format,started);$('status').textContent=result.status+' — '+Math.round(result.elapsedMs)+' ms';$('logs').textContent=result.logs.join('\n');
 if(!result.status.startsWith('succeeded'))return;
 clearDownloads();
 if(preview){render(result.artifacts,mountMs=>{if(current!==revision)return;report.firstSvgMountedMs=Math.round(performance.now()-started);report.svgMountMs=Math.round(mountMs);showPerformance();});return;}
 for(const a of result.artifacts){const url=URL.createObjectURL(new Blob([a.bytes],{type:a.mime}));urls.push(url);const link=document.createElement('a');link.href=url;link.download=a.path.split('/').pop();link.textContent='Download '+link.download;downloads.append(link,document.createElement('br'));}
 }catch(e){if(current===revision)$('status').textContent=String(e);}
}
function invalidate(){revision++;scheduler.cancel();clearPages();clearDownloads();$('status').textContent='Source changed; compile again.';}
source.addEventListener('input',()=>{files.set(active,source.value);invalidate();});
$('compile').onclick=()=>run('svg',true);$('svg').onclick=()=>run('svg');$('pdf').onclick=()=>run('pdf');$('midi').onclick=()=>run('midi');$('cancel').onclick=()=>scheduler.cancel();
$('zoom').oninput=()=>{for(const svg of pages.querySelectorAll('svg'))svg.style.width=$('zoom').value+'%';};
window.addEventListener('pagehide',()=>{clearDownloads();scheduler.suspend();});window.addEventListener('pageshow',()=>scheduler.resume());

// Explicit snapshot boundary: validate before replacing the current editor project.
export function getProject(){
 return {schemaVersion:1,entry:'score.ly',active,files:[...files].map(([path,text])=>({path,text}))};
}
export async function replaceProject(value){
 const {validateProject}=await import('./packages/compiler/project-store.mjs');
 const snapshot=validateProject(value);
 files.clear();for(const f of snapshot.files)files.set(f.path,f.text);
 activate(snapshot.active);invalidate();
}
