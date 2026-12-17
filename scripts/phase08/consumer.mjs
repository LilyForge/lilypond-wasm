import {createCompiler} from '@lilyforge/lilypond-wasm';
const compiler=createCompiler({distURL:new URL('./node_modules/@lilyforge/lilypond-wasm/dist/',location.href)});
const text='\\version "2.26.0"\n\\score { { c\'4 d\' e\' f\' } \\layout {} \\midi {} }';
try{
 await compiler.preload();
 const result=await compiler.compile({entry:'score.ly',files:[{path:'score.ly',bytes:new TextEncoder().encode(text)}],formats:['svg','pdf','midi'],timeoutMs:120000,pointAndClick:false});
 if(!result.status.startsWith('succeeded')||result.artifacts.length<3)throw Error(JSON.stringify(result.logs));
 document.body.dataset.result='PASS';
}catch(e){document.body.dataset.result='FAIL';document.body.textContent=String(e);}
finally{compiler.dispose();}
