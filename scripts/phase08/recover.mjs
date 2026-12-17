document.getElementById('reset').onclick=async()=>{
  try{
    const registration=await navigator.serviceWorker.getRegistration(new URL('./',location.href));
    if(registration?.scope===new URL('./',location.href).href)await registration.unregister();
    document.getElementById('state').textContent='Close all LilyForge tabs, then open the application again. Projects were not deleted.';
  }catch(e){document.getElementById('state').textContent=String(e);}
};
