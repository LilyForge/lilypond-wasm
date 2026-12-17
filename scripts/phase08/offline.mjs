const $=id=>document.getElementById(id);
const state=$('offline-state'),storage=$('storage-state'),progress=$('install-progress');
const scope=new URL('./',import.meta.url);
let registration,app,store,booting=false;
function status(text){state.textContent=text;}
function interactive(enabled){
 document.querySelector('main').inert=!enabled;
 for(const id of ['save','backup','restore'])$(id).disabled=!enabled;
}
function ask(type){
 return new Promise((resolve,reject)=>{
  const controller=navigator.serviceWorker.controller;
  if(!controller)return reject(Error('No controlling service worker'));
  const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();reject(Error('Offline verification timed out'));},180000);
  channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data);};
  controller.postMessage({type},[channel.port2]);
 });
}
async function initialize(type='offline-status'){
 if(booting)return;
 booting=true;interactive(false);status('Verifying offline assets…');
 try{
  if(!isSecureContext||!navigator.serviceWorker||!globalThis.caches||!crypto.subtle)throw Error('Offline installation requires a secure context, Service Worker, Cache API and Web Crypto');
  if(!navigator.serviceWorker.controller){
    registration=await navigator.serviceWorker.register(new URL('sw.js',scope),{scope:scope.href,updateViaCache:'none'});
    if(registration.active){status('Waiting for offline controller…');}
    else if(registration.installing){
      const worker=registration.installing;
      worker.addEventListener('statechange',()=>{if(worker.state==='redundant'&&!navigator.serviceWorker.controller)status('Installation failed. Connect to network and retry.');});
    }
    status('Installing verified offline release…');
    // No application code / compiler loaded until the shell is under the verified worker.
    return;
  }
  registration=await navigator.serviceWorker.getRegistration(scope.href);
  const reply=await ask(type);
  if(!reply?.ready)throw Error(reply?.message??'Offline readiness not verified');
  if(!app||!store){
    app=await import('./demo.mjs');
    store=await import('./packages/compiler/project-store.mjs');
    try{const saved=await store.loadProject();if(saved){await app.replaceProject(saved);storage.textContent='Saved project restored.';}
      else storage.textContent='No saved project. Export a backup; browser storage can be evicted.';
    }catch(e){storage.textContent='Local storage unavailable: '+String(e)+'. Export a backup.';}
  }
  status('Offline ready — '+reply.release.slice(0,12)+' ('+(reply.bytes/1048576).toFixed(1)+' MiB cached).');
  state.dataset.ready='true';state.dataset.release=reply.release;progress.hidden=true;interactive(true);
  if(registration?.waiting)status(state.textContent+' Update ready: close all app tabs to activate it.');
 }catch(e){
  delete state.dataset.ready;status('Not offline ready: '+String(e)+'. Retry online, or open recover.html if needed.');
 }finally{booting=false;}
}
if(navigator.serviceWorker){
 navigator.serviceWorker.addEventListener('controllerchange',()=>location.reload());
 navigator.serviceWorker.addEventListener('message',({data})=>{
  if(data?.type==='offline-progress'){progress.hidden=false;progress.max=data.total;progress.value=data.loaded;status('Installing '+data.asset+'…');}
  if(data?.type==='offline-error')status('Installation failed: '+data.message);
 });
}
$('recover').onclick=()=>initialize(navigator.serviceWorker?.controller?'offline-repair':'offline-status');
$('update').onclick=async()=>{
 try{if(!registration)throw Error('Install first');await registration.update();
  status(registration.waiting?'Update downloaded; close all app tabs to activate.':'Update check requested; current verified release remains active.');
  registration.addEventListener('updatefound',()=>registration.installing?.addEventListener('statechange',()=>{
   if(registration.waiting)status('Update verified; close all app tabs to activate.');
  }));
 }catch(e){status('Update unavailable: '+String(e));}
};
$('save').onclick=async()=>{
 try{await store.saveProject(app.getProject());storage.textContent='Saved locally. Keep a portable backup.';}
 catch(e){storage.textContent='Save failed: '+String(e)+'. Export a backup.';}
};
$('backup').onclick=()=>{
 try{
  const snapshot=store.validateProject(app.getProject());
  const url=URL.createObjectURL(new Blob([JSON.stringify(snapshot)],{type:'application/json'}));
  const link=document.createElement('a');link.href=url;link.download='lilyforge-project.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  storage.textContent='Project export prepared.';
 }catch(e){storage.textContent=String(e);}
};
$('restore').onchange=async()=>{
 try{
  const file=$('restore').files[0];if(!file)return;
  if(file.size>193*1024*1024)throw Error('Project export size limit');
  const snapshot=store.parseProject(await file.text());await app.replaceProject(snapshot);
  storage.textContent='Project imported; save locally if desired.';
 }catch(e){storage.textContent='Import failed; current project retained: '+String(e);}
 finally{$('restore').value='';}
};
initialize();
