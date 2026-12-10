#!/usr/bin/env python3
"""Fetch and verify only pinned inputs. No build, no extraction during fetch."""
import argparse
import concurrent.futures
import hashlib
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[2]

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def rows(root=ROOT):
    lock = json.loads((root/'build/provenance/phase00-lock.json').read_text())
    reg = json.loads((root/'build/dependencies.json').read_text())
    base = json.loads((root/'build/sightread-baseline.json').read_text())
    for key in ('sourceRegistry', 'baselineRegistry'):
        if sha(root/lock['reference'][key]) != lock['reference'][key+'Sha256']:
            raise ValueError(f'phase00 registry digest mismatch: {key}')
    result = []
    for item in reg['sources'] + reg['additionalInputs']:
        if item.get('archive') and item.get('sha256'):
            result.append(dict(item, path='sources/'+item['archive']))
    result += [dict(item, path='sdk/'+Path(item['path']).name) for item in lock['sdk']['archives']]
    result.append(dict(lock['native'], path='native/'+lock['native']['archive']))
    result += [dict(item, path='reference/'+item['name'], url=f'https://github.com/sightread/lilypond-wasm/releases/download/{base["binaryRelease"]}/{item["name"]}') for item in base['artifacts']]
    if len(result) != 24 or len({r['path'] for r in result}) != len(result):
        raise ValueError('unexpected input closure')
    return result

def verify(path, row):
    if not path.is_file() or path.is_symlink():
        raise ValueError(f'missing or unsafe input: {path}')
    if row.get('bytes') is not None and path.stat().st_size != row['bytes']:
        raise ValueError(f'size mismatch: {path}')
    if sha(path) != row['sha256']:
        raise ValueError(f'SHA256 mismatch: {path}')

def fetch_one(cache, row, fetch):
    path = cache/row['path']
    if path.exists() or path.is_symlink() or not fetch:
        verify(path, row)
    else:
        path.parent.mkdir(parents=True, exist_ok=True)
        partial = path.with_suffix(path.suffix+'.partial')
        try:
            subprocess.run(['curl','-fLsS','--proto','=https','--proto-redir','=https','--connect-timeout','20','--max-time','600','--retry','2','--output',str(partial),row['url']], check=True)
            verify(partial,row)
            partial.replace(path)
        finally:
            partial.unlink(missing_ok=True)
    print('VERIFIED', row['path'], flush=True)

def run_git(dest, *args):
    return subprocess.check_output(['git','-C',str(dest),*args], text=True).strip()

def upstream(cache, fetch):
    reg = json.loads((ROOT/'build/dependencies.json').read_text())['upstream']
    base = json.loads((ROOT/'build/sightread-baseline.json').read_text())
    target = cache/'sightread'
    if not target.exists() and fetch:
        target.mkdir(parents=True)
        run_git(target,'init','-q')
        run_git(target,'fetch','--depth=1',reg['repository'],reg['commit'])
        run_git(target,'checkout','--detach','FETCH_HEAD')
    if run_git(target,'rev-parse','HEAD') != reg['commit'] or run_git(target,'status','--porcelain','--untracked-files=all'):
        raise ValueError('upstream checkout differs from pinned clean commit')
    for name, blob in base['patchBlobs'].items():
        if run_git(target,'hash-object',f'build/patches/{name}') != blob:
            raise ValueError(f'patch mismatch: {name}')
    if run_git(target,'hash-object','build/sources.json') != reg['sourceManifestBlob']:
        raise ValueError('upstream source manifest mismatch')
    # Verify the tracked tree rather than trusting a previous mutable checkout.
    run_git(target,'fsck','--strict','--no-reflogs','HEAD')
    return target

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('mode',choices=('fetch','verify'));p.add_argument('cache',type=Path);a=p.parse_args()
    cache=a.cache.resolve(); fetch=a.mode=='fetch'
    upstream(cache,fetch)
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(lambda row:fetch_one(cache,row,fetch),rows()))
    print('Pinned input closure verified (not a build result).')

if __name__=='__main__':
    try: main()
    except (ValueError,OSError,subprocess.CalledProcessError) as e:
        sys.exit(str(e))
