"""Sizes for exact hydrated engine assets. Compression estimates are not HTTP wire bytes."""
import gzip, hashlib, json, shutil, subprocess, sys
from pathlib import Path
root,out=map(Path,sys.argv[1:])
rows=[]
for engine in ('candidate','reference'):
    for name in ('lilypond.mjs','lilypond.wasm','runtime.data.bin'):
        path=root/engine/'dist'/name; data=path.read_bytes()
        br=shutil.which('brotli')
        rows.append(dict(engine=engine,path=name,sha256=hashlib.sha256(data).hexdigest(),
                         rawBytes=len(data),gzipBytes=len(gzip.compress(data,compresslevel=9,mtime=0)),
                         brotliBytes=len(subprocess.check_output([br,'-q','11','-c',str(path)])) if br else None))
out.write_text(json.dumps(dict(rows=rows,scope='Raw exact assets; gzip level 9 and optional brotli level 11 offline estimates, not actual transfer; manifest/JS wrapper overhead excluded'),indent=2))
