"""Stage a complete, verified static release and npm package from the pinned phase07 engine."""
import argparse, gzip, hashlib, json, shutil
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
PIN = {
    'lilypond.mjs': 'b6cd94af9c856465896eb41a6dd1393f96dd5d055cf8d182e6edafc0394b93c1',
    'lilypond.wasm': '511c5832e9534330657305882e368291edbea4fb5d70530f7f14d0138713db1e',
    'runtime.data.bin': '00ed44c35194be89c9350ff7f195f6a55a96f9fe8b45b782aa6d2ce3823abe2b',
}
MIME = {'.mjs':'text/javascript', '.html':'text/html', '.json':'application/json',
        '.webmanifest':'application/manifest+json', '.wasm':'application/wasm', '.bin':'application/octet-stream', '.png':'image/png'}
def digest(data): return hashlib.sha256(data).hexdigest()
def encode(obj): return (json.dumps(obj, sort_keys=True, indent=2)+'\n').encode()
def verify_engine(dist):
    raw = (dist/'manifest.json').read_bytes()
    if digest(raw) != '0e55b713c31a44bbacd366584d8378d2ddb468a29f0ae08e42530be51b97822c':
        raise ValueError('Pinned engine manifest mismatch')
    manifest = json.loads(raw)
    if manifest['schemaVersion'] != 1 or manifest['lilypond'] != '2.26.0':
        raise ValueError('Wrong engine version')
    rows = {r['path']:r for r in manifest['files']}
    if len(manifest['files']) != 3 or set(rows) != set(PIN): raise ValueError('Wrong asset inventory')
    for name, pin in PIN.items():
        data = (dist/name).read_bytes()
        if digest(data) != pin or rows[name]['sha256'] != pin or len(data) != rows[name]['bytes']:
            raise ValueError(f'Pinned engine mismatch: {name}')
    if (dist/'lilypond.wasm').read_bytes()[:8] != b'\0asm\1\0\0\0': raise ValueError('Wasm magic')
    return manifest

def stage(dist, target, variant='initial'):
    manifest = verify_engine(dist)
    if target.exists(): raise ValueError('Stage must be a new directory')
    target.mkdir(parents=True)
    package = target/'packages/compiler'
    package.mkdir(parents=True)
    for f in (ROOT/'packages/compiler').iterdir():
        if f.is_file(): shutil.copyfile(f, package/f.name)
    (target/'dist').mkdir()
    for name in ['manifest.json', *PIN]: shutil.copyfile(dist/name,target/'dist'/name)
    # Distribution manifest covers the actual shell, module graph, and engine.
    html = (ROOT/'scripts/phase07/demo.html').read_text().replace(
        '<script type="module" src="./demo.mjs"></script>',
        '<section><p id="offline-state" role="status">Verifying installation…</p><progress id="install-progress"></progress><button id="recover">Retry / repair</button> <a href="./recover.html">Recovery page</a><button id="update">Check update</button><button id="save" disabled>Save project locally</button><button id="backup" disabled>Export project</button><label>Import project <input id="restore" type="file" accept=".json,application/json" disabled></label><p id="storage-state" role="status"></p></section><script type="module" src="./offline.mjs"></script>')
    html = html.replace('<title>', '<link rel="manifest" href="./app.webmanifest"><title>').replace('<main>', '<main inert>').replace('<h1>',f'<h1 data-variant="{variant}">')
    (target/'index.html').write_text(html)
    for name in ['offline.mjs','app.webmanifest','recover.html','recover.mjs','icon-192.png','icon-512.png','host.html','host.mjs']: shutil.copyfile(ROOT/'scripts/phase08'/name,target/name)
    shutil.copyfile(ROOT/'scripts/phase07/demo.mjs',target/'demo.mjs')
    files = []
    for path in sorted(target.rglob('*')):
        if path.is_file() and path.suffix in MIME:
            data = path.read_bytes()
            row = {'path':path.relative_to(target).as_posix(),'bytes':len(data),'sha256':digest(data),
                   'gzipBytes':len(gzip.compress(data,mtime=0)),'mime':MIME[path.suffix]}
            files.append(row)
    sw = (ROOT/'scripts/phase08/sw.js').read_text()
    release = {'schemaVersion':1,'engine':{'lilypond':'2.26.0','profile':'oz-memory-128',
               'emscripten':'6.0.9-git (4e4223852a0835923411059a3929907d7df1232e)',
               'binaryen':'132 (132-49-gd03c25ea4)','artifactRun':50075003325,
               'runtimeUnpackedBytes':manifest['files'][-1]['unpackedBytes'],
               'formats':['svg','pdf','midi'],'dependencies':['runtime.data.bin','lilypond.mjs','lilypond.wasm']},
               'variant':variant,'workerTemplateSha256':digest(sw.encode()),'files':files}
    raw = encode(release)
    (target/'release.json').write_bytes(raw)
    (target/'sw.js').write_text(sw.replace('__RELEASE_DIGEST__',digest(raw)).replace('__RELEASE_BYTES__',str(len(raw))))
    print(f'Release {digest(raw)} — {sum(f["bytes"] for f in files)} decoded bytes, {sum(f["gzipBytes"] for f in files)} gzip estimate')

def pack(dist,target):
    verify_engine(dist)
    if target.exists(): raise ValueError('Package stage must be new')
    shutil.copytree(ROOT/'packages/compiler',target)
    shutil.copyfile(ROOT/'LICENSE',target/'LICENSE')
    (target/'dist').mkdir()
    for name in ['manifest.json',*PIN]: shutil.copyfile(dist/name,target/'dist'/name)

if __name__ == '__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('dist',type=Path);p.add_argument('target',type=Path)
    p.add_argument('--variant',choices=['initial','upgrade'],default='initial');p.add_argument('--package',action='store_true')
    a=p.parse_args()
    if a.package: pack(a.dist,a.target)
    else: stage(a.dist,a.target,a.variant)
