import {readFile,mkdir,writeFile,readdir} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';
const [root,corpus,out]=process.argv.slice(2).map(p=>resolve(p));
const cases=JSON.parse(await readFile(join(corpus,'corpus.json'),'utf8'));
const hash=b=>createHash('sha256').update(b).digest('hex');
const rows=[];
const engines={};
for(const name of ['candidate','reference']){
  const start=performance.now();
  const api=await import(pathToFileURL(join(root,name,'src/runtime.mjs')).href);
  const a=performance.now(), wasmModule=await api.loadWasm(), b=performance.now(), assets=await api.loadRuntime(), c=performance.now();
  engines[name]={api,wasmModule,assets};
  rows.push({kind:'preload',engine:name,scenario:'node-local-files',importMs:a-start,readAndCompileWasmMs:b-a,readAndUnpackMs:c-b,elapsedMs:c-start,expandedAssetBytes:assets.reduce((n,x)=>n+x[1].length,0)});
}
for(const [i,fixture] of cases.entries()){
  const paths=Object.fromEntries(await Promise.all(fixture.files.map(async p=>[p,await readFile(join(corpus,'fixtures',fixture.id,p))])));
  const source=paths[fixture.entry].toString('utf8');delete paths[fixture.entry];
  for(const format of fixture.formats){
    for(const name of i%2?['reference','candidate']:['candidate','reference']){
      const {api,wasmModule,assets}=engines[name];
      const dest=join(out,name,fixture.id,format);await mkdir(dest,{recursive:true});
      const start=performance.now();
      const result=await api.compile(source,{filename:fixture.entry,files:paths,format,wasmModule,assets});
      const elapsedMs=performance.now()-start;
      const outputs=[];
      for(const [path,bytes] of Object.entries(result.files).sort()){
        if(!/^[^/\\]+$/.test(path)||path==='.'||path==='..')throw Error('Unsafe artifact path');
        await writeFile(join(dest,path),bytes);outputs.push({path,bytes:bytes.length,sha256:hash(bytes)});
      }
      const row={kind:'compile',engine:name,fixture:fixture.id,format,scenario:'node-warm-module-fresh-instance',elapsedMs,exitCode:result.exitCode,logs:result.logs,outputs};
      rows.push(row);await writeFile(join(dest,'result.json'),JSON.stringify(row,null,2));
    }
  }
}
await mkdir(out,{recursive:true});
await writeFile(join(out,'node.jsonl'),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
