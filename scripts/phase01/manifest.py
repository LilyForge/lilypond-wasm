"""Candidate assets, generated-runtime inventory, native pinned-data check."""
import gzip, hashlib, json, struct, sys
from pathlib import Path, PurePosixPath
from inputs import ROOT, sha

def row(path, root):
    return {'path':path.relative_to(root).as_posix(),'bytes':path.stat().st_size,'sha256':sha(path)}

def inventory(root):
    return [row(p,root) for p in sorted(root.rglob('*')) if p.is_file()]

def native(root):
    expected=json.loads((ROOT/'build/provenance/native-linux-x86_64-manifest.json').read_text())
    actual=[]
    for folder in ('fonts','ly','scm','ps'):
        for p in sorted((root/folder).rglob('*')):
            if p.is_file():
                if not p.resolve().is_relative_to(root.parents[2]): raise ValueError(f'escaping native data link: {p}')
                actual.append(row(p,root))
    if sorted(actual,key=lambda r:r['path'])!=sorted(expected,key=lambda r:r['path']):
        raise ValueError('native runtime data differs from phase00 manifest')

def runtime_inventory(p):
    raw=gzip.decompress(p.read_bytes())
    if len(raw)<4: raise ValueError('missing runtime header')
    n,=struct.unpack_from('<I',raw)
    if n>len(raw)-4: raise ValueError('invalid runtime header')
    manifest=json.loads(raw[4:4+n]); data=memoryview(raw)[4+n:]
    if manifest['version']!=1 or manifest['lilypond']!='2.26.0': raise ValueError('unexpected runtime version')
    result=[]; end=0; seen=set()
    for path,start,size in manifest['entries']:
        if (not path.startswith(('/lilypond/','/guile/')) and path!='/fonts.conf') or any(part in ('','.','..') for part in path[1:].split('/')) or path in seen:
            raise ValueError(f'invalid runtime path {path}')
        if not isinstance(start,int) or not isinstance(size,int) or start!=end or size<0 or start+size>len(data): raise ValueError('invalid runtime range')
        end=start+size; seen.add(path)
        result.append({'path':path,'bytes':size,'sha256':hashlib.sha256(data[start:end]).hexdigest()})
    if end!=len(data): raise ValueError('unexpected trailing runtime bytes')
    for prefix in ('/lilypond/ly/','/lilypond/scm/','/lilypond/fonts/otf/','/guile/share/3.0/','/guile/ccache/','/lilypond/lib/ccache/lily/'):
        if not any(r['path'].startswith(prefix) and r['bytes'] for r in result): raise ValueError(f'missing runtime assets {prefix}')
    return result,len(raw)

def write(path, value):
    path.write_text(json.dumps(value,indent=2,sort_keys=True)+'\n')

def candidate(root):
    dist=root/'dist'; files=[]
    types={'lilypond.mjs':'text/javascript','lilypond.wasm':'application/wasm','runtime.data.bin':'application/octet-stream'}
    for name,mime in types.items():
        p=dist/name; data=p.read_bytes()
        if not data: raise ValueError(f'empty asset {name}')
        if name.endswith('.wasm') and data[:8]!=b'\0asm\1\0\0\0': raise ValueError('invalid Wasm header')
        r=row(p,dist);r.update(mime=mime,gzipBytes=len(gzip.compress(data,compresslevel=9,mtime=0)))
        files.append(r)
    runtime,raw_bytes=runtime_inventory(dist/'runtime.data.bin')
    files[-1]['unpackedBytes']=raw_bytes
    write(dist/'manifest.json',{'schemaVersion':1,'origin':'source-built candidate (not Sightread released binary)','lilypond':'2.26.0','files':files})
    write(dist/'runtime-manifest.json',runtime)
    # Sightread low-level loader uses sizes for progress; generate fresh candidate constants.
    (root/'src/dist-files.mjs').write_text('export const DIST_FILES = '+json.dumps({r['path']:[r['sha256'],r['bytes']] for r in files},indent=2)+';\n')
    reg=json.loads((ROOT/'build/dependencies.json').read_text());lock=json.loads((ROOT/'build/provenance/phase00-lock.json').read_text())
    write(dist/'sbom-initial.json',{'scope':'input inventory; actual linked closure and font source mapping pending','sources':reg['sources']+[r for r in reg['additionalInputs'] if r.get('archive') and r.get('sha256')],'sdk':{k:lock['sdk'][k] for k in ('version','emscriptenCommit','clangCommit','binaryenVersion','archives')},'nativeArchive':{k:lock['native'][k] for k in ('url','sha256','bytes')},'fonts':lock['native']['fontClassifications'],'runtimeAssets':'runtime-manifest.json','notices':'../licenses/'})

if __name__=='__main__':
    mode,root,*args=sys.argv[1:];root=Path(root)
    if mode=='native': native(root)
    elif mode=='candidate': candidate(root)
    elif mode=='inventory': write(Path(args[0]),inventory(root))
    else: raise SystemExit('unknown manifest mode')
