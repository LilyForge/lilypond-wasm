import {createCompiler} from './packages/compiler/index.mjs';
const report={origin:location.origin,secureContext:isSecureContext,worker:typeof Worker==='function',
 moduleWorker:'not tested',serviceWorker:'serviceWorker' in navigator,cacheAPI:!!globalThis.caches,
 indexedDB:!!globalThis.indexedDB,opfs:typeof navigator.storage?.getDirectory==='function',
 webAssembly:!!globalThis.WebAssembly,crypto:!!globalThis.crypto?.subtle,decompression:!!globalThis.DecompressionStream};
const out=document.querySelector('#result');
let compiler;
try{
 const dist=new URL('./dist/',import.meta.url);
 const response=await fetch(new URL('lilypond.wasm',dist),{method:'HEAD',credentials:'same-origin'});
 report.wasmMime=response.headers.get('content-type');report.headStatus=response.status;
 // A host serving this bundle from its own scheme (e.g. a WKURLSchemeHandler) opts that scheme in.
 // file:, data:, blob: and similar stay refused by the compiler.
 const custom=!['http:','https:'].includes(location.protocol);report.scheme=location.protocol;
 compiler=createCompiler(custom?{distURL:dist,allowedSchemes:[location.protocol]}:{distURL:dist});
 await compiler.preload();report.moduleWorker='PASS';
 const r=await compiler.compile({entry:'main.ly',files:[{path:'main.ly',bytes:new TextEncoder().encode("\\score { { c'4 d' e' f' } \\layout {} \\midi {} }")}],formats:['svg','pdf','midi'],timeoutMs:120000,pointAndClick:false});
 report.status=r.status;report.formats=r.artifacts.map(x=>x.format);report.logs=r.logs;
 if(!r.status.startsWith('succeeded')||!['svg','pdf','midi'].every(f=>report.formats.includes(f)))throw Error('Host compilation failed');
 out.dataset.status='PASS';
}catch(e){report.error=String(e);out.dataset.status='FAIL';}
finally{compiler?.dispose();out.textContent=JSON.stringify(report,null,2);}
