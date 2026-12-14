import {createCompiler, type CompileRequest, type CompileResult} from '../../packages/compiler/index.mjs';
const compiler=createCompiler({distURL:new URL('./dist/',import.meta.url)});
const request: CompileRequest={entry:'main.ly',files:[{path:'main.ly',bytes:new TextEncoder().encode("{ c'4 }")}],formats:['svg'],timeoutMs:1000,pointAndClick:false};
const result: Promise<CompileResult>=compiler.compile(request);
void result;compiler.cancel();compiler.dispose();
