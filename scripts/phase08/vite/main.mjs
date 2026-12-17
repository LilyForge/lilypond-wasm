// Copy the installed package's browser modules and dist to public/lilypond/ before build.
const root=new URL(import.meta.env.BASE_URL+'lilypond/',location.origin);
const {createCompiler}=await import(/* @vite-ignore */new URL('index.mjs',root).href);
const compiler=createCompiler({distURL:new URL('dist/',root)});
try{
 const r=await compiler.compile({entry:'main.ly',files:[{path:'main.ly',bytes:new TextEncoder().encode("{ c'4 d' e' f' }")}],formats:['svg'],pointAndClick:false,timeoutMs:120000});
 if(!r.status.startsWith('succeeded'))throw Error(r.logs.join('\n'));
 document.body.textContent='Compiled locally';
 document.body.dataset.result='PASS';
}catch(e){document.body.textContent=String(e);document.body.dataset.result='FAIL';}
finally{compiler.dispose();}
