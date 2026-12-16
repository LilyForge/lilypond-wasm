// Test-only wrapper: execute the real worker and fail the job if it attempts
// ordinary network APIs after ready. Initial static asset loading is permitted.
import './worker-under-test.mjs';
let ready=null;
const send=self.postMessage.bind(self);
self.postMessage=(message,...args)=>{
  if(message?.type==='ready')ready={version:message.version,generation:message.generation};
  return send(message,...args);
};
function guard(api){
  if(!ready)return;
  send({...ready,type:'fatal',kind:'io',message:'Unexpected post-preload network API: '+api});
  throw Error('Post-preload network API forbidden: '+api);
}
for(const api of ['fetch','importScripts']){
  const original=self[api];if(typeof original!=='function')continue;
  self[api]=function(...args){guard(api);return original.apply(self,args);};
}
for(const api of ['XMLHttpRequest','WebSocket','EventSource','WebTransport']){
  const original=self[api];if(typeof original!=='function')continue;
  self[api]=new Proxy(original,{construct(target,args,newTarget){guard(api);return Reflect.construct(target,args,newTarget);},apply(target,thisArg,args){guard(api);return Reflect.apply(target,thisArg,args);}});
}
