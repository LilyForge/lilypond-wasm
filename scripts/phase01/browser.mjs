import {compile,loadRuntime,loadWasm} from './src/runtime.mjs';
import {smoke} from './smoke-core.mjs';
const target=document.getElementById('result');
try {
  const [assets,wasmModule]=await Promise.all([loadRuntime(),loadWasm()]);
  const results=await smoke((s,o)=>compile(s,{...o,assets,wasmModule}),async name=>{const r=await fetch(new URL('./fixtures/'+name,import.meta.url));if(!r.ok)throw Error('Fixture HTTP '+r.status);return r.text()},async()=>{},b=>{const x=new DOMParser().parseFromString(new TextDecoder().decode(b),'image/svg+xml');if(x.documentElement.localName!=='svg'||x.querySelector('parsererror')||!x.documentElement.children.length)throw Error('Invalid SVG XML')});
  target.textContent=JSON.stringify({status:'PASS',browser:navigator.userAgent,results},null,2); target.dataset.status='PASS';
} catch(e) { target.textContent=JSON.stringify({status:'FAIL',error:String(e?.stack||e)});target.dataset.status='FAIL'; }
