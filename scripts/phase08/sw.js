/* Generated with the exact release.json SHA-256; immutable release per worker. */
const release='__RELEASE_DIGEST__';
const manifestBytes=Number('__RELEASE_BYTES__');
const scope=new URL(self.registration.scope);
const cacheName='lilyforge-offline:'+scope.href+':'+release;
const url=path=>new URL(path,scope).href;
const marker=url('__offline_ready__');
const manifestURL=url('release.json');
const hex=bytes=>Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
const hash=async b=>hex(await crypto.subtle.digest('SHA-256',b));
let installPromise;
async function announce(message){
  for(const client of await self.clients.matchAll({includeUncontrolled:true,type:'window'}))if(client.url.startsWith(scope.href))client.postMessage(message);
}
async function validated(response,descriptor){
  if(!response?.ok || response.redirected || !response.body)throw Error('Missing asset: '+descriptor.path);
  const reader=response.body.getReader(), chunks=[];let size=0;
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;
    if(size>descriptor.bytes)throw Error('Oversized asset: '+descriptor.path);chunks.push(value);
  }}finally{await reader.cancel();reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
  if(size!==descriptor.bytes||await hash(bytes)!==descriptor.sha256)throw Error('Integrity mismatch: '+descriptor.path);
  const headers={'Content-Type':descriptor.mime,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  // The compiler worker may load only same-origin modules/assets; no external connections.
  // Static imports of a module worker are fetched with destination "worker" and checked
  // against worker-src (WebKit 27.2 reports it, Firefox 162 enforces it; Chrome checks
  // script-src), so worker-src 'none' blocked the worker's own imports. 'self' is the
  // portable form: Firefox rejected an exact-URL list on the loopback test origin.
  // Under this service worker only integrity-checked release files are same-origin.
  if(descriptor.path==='packages/compiler/worker.mjs')headers['Content-Security-Policy']="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'";
  return new Response(bytes,{headers});
}
async function manifest(response){
  if(!response?.ok || response.redirected)throw Error('Missing release manifest');
  if(manifestBytes>65536)throw Error('Manifest too large');
  const checked=await validated(response,{path:'release.json',bytes:manifestBytes,sha256:release,mime:'application/json'});
  const bytes=await checked.arrayBuffer();
  const m=JSON.parse(new TextDecoder().decode(bytes));
  if(m.schemaVersion!==1||!Array.isArray(m.files)||m.files.length<4||m.files.length>128)throw Error('Invalid release manifest');
  const seen=new Set();
  for(const f of m.files){
    if(!/^[a-zA-Z0-9._/-]+$/.test(f.path)||f.path.split('/').some(s=>!s||s==='.'||s==='..')||seen.has(f.path)
      ||!Number.isSafeInteger(f.bytes)||f.bytes<1||f.bytes>128*1024*1024||!/^([a-f0-9]{64})$/.test(f.sha256)
      ||typeof f.mime!=='string')throw Error('Invalid release entry');
    seen.add(f.path);
  }
  for(const p of ['index.html','offline.mjs','demo.mjs','dist/manifest.json','dist/lilypond.wasm','dist/lilypond.mjs','dist/runtime.data.bin','packages/compiler/worker.mjs'])
    if(!seen.has(p))throw Error('Required asset missing: '+p);
  return {m,bytes};
}
async function inspect(){
  const cache=await caches.open(cacheName);
  if(!(await cache.match(marker)))throw Error('Installation incomplete or evicted');
  const {m}=await manifest(await cache.match(manifestURL));
  for(const f of m.files)await validated(await cache.match(url(f.path)),f);
  return m;
}
async function install(){
  if(installPromise)return installPromise;
  installPromise=(async()=>{
    try{return await inspect();}catch{}
    const cache=await caches.open(cacheName);
    // No marker/ready state until every asset is present AND validated. Other release caches untouched.
    await cache.delete(marker);
    try{
      const {m,bytes}=await manifest(await fetch(manifestURL,{cache:'no-store',redirect:'error',credentials:'same-origin'}));
      const total=m.files.reduce((sum,f)=>sum+f.bytes,0);let loaded=0;
      for(const f of m.files){
        // Keep an entry that is already present and valid; write only missing or invalid ones.
        let present=false;
        try{await validated(await cache.match(url(f.path)),f);present=true;}catch{}
        if(!present)await cache.put(url(f.path),await validated(await fetch(url(f.path),{cache:'no-store',redirect:'error',credentials:'same-origin'}),f));
        loaded+=f.bytes;
        await announce({type:'offline-progress',release,loaded,total,asset:f.path});
      }
      await cache.put(manifestURL,new Response(bytes,{headers:{'Content-Type':'application/json'}}));
      await cache.put(marker,new Response(release));
      return m;
    }catch(error){await cache.delete(marker);await announce({type:'offline-error',release,message:String(error)});throw error;}
  })();
  try{return await installPromise;}finally{installPromise=undefined;}
}
// A failed install leaves no partial cache behind: WebKit 27.2 later dropped entries that a
// failed installing worker had written, after a retry had already validated them (phase 08
// report). The next attempt starts from an empty cache. No other release cache is touched.
self.addEventListener('install',event=>event.waitUntil(install().catch(async error=>{await caches.delete(cacheName);throw error;})));
// Do not skipWaiting: the old tab continues to use its complete release until closed.
self.addEventListener('activate',event=>event.waitUntil(self.clients.claim()));
self.addEventListener('message',event=>{
  if(!['offline-status','offline-repair'].includes(event.data?.type)||!event.ports[0])return;
  event.waitUntil((async()=>{
    try{const m=await (event.data.type==='offline-repair'?install():inspect());
      event.ports[0].postMessage({ready:true,release,bytes:m.files.reduce((s,f)=>s+f.bytes,0)});
    }catch(e){event.ports[0].postMessage({ready:false,release,message:String(e)});}
  })());
});
self.addEventListener('fetch',event=>{
  if(event.request.method!=='GET'||!event.request.url.startsWith(scope.href))return;
  event.respondWith((async()=>{
    const parsed=new URL(event.request.url);
    const path=parsed.pathname.slice(scope.pathname.length);
    // No live network fallback for controlled application/engine resources.
    // In case the shell itself is evicted, the explicit recovery page may be reached online.
    if((path==='recover.html'&&event.request.mode==='navigate')||path==='recover.mjs')return fetch(event.request);
    const cache=await caches.open(cacheName);
    if(!(await cache.match(marker)))return new Response('Offline installation incomplete; open recover.html online.',{status:503});
    const key=path===''||path==='index.html'?url('index.html'):url(path);
    if(parsed.search||(!path&&event.request.mode!=='navigate'))return new Response('Unknown release resource',{status:404});
    try{
      const {m}=await manifest(await cache.match(manifestURL));
      if(key===manifestURL)return validated(await cache.match(key),{path:'release.json',bytes:manifestBytes,sha256:release,mime:'application/json'});
      const descriptor=m.files.find(f=>url(f.path)===key);
      if(!descriptor)return new Response('Unknown release resource',{status:404});
      return await validated(await cache.match(key),descriptor);
    }catch(error){
      await cache.delete(marker);
      return new Response('Offline asset integrity failure; repair installation online.',{status:503});
    }
  })());
});
