import {createCompiler, type CompileRequest} from '@lilyforge/lilypond-wasm';
const compiler=createCompiler({distURL:new URL('./assets/',import.meta.url)});
const request:CompileRequest={entry:'main.ly',files:[{path:'main.ly',bytes:new Uint8Array()}],formats:['svg'],timeoutMs:1000,pointAndClick:false};
void compiler.compile(request);
