import json, os, sys
from pathlib import Path
from inputs import sha, ROOT
emcc,clang,opt,node=map(Path,sys.argv[1:])
lock=json.loads((ROOT/'build/provenance/phase00-lock.json').read_text())['sdk']
actual={p.name:p for p in (emcc,emcc.with_name('em++'),clang,opt,node)}
for row in lock['observedBinaries']:
    p=actual[Path(row['path']).name]
    if sha(p)!=row['sha256'] or p.stat().st_size!=row['bytes']:
        raise SystemExit(f'SDK executable mismatch: {p}')
Path(os.environ['EM_CONFIG']).write_text(f'LLVM_ROOT = {str(clang.parent)!r}\nBINARYEN_ROOT = {str(opt.parent.parent)!r}\nNODE_JS = [{str(node)!r}]\n')
