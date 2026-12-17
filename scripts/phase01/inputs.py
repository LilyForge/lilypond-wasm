#!/usr/bin/env python3
"""Fetch and verify only pinned inputs. No build, no extraction during fetch."""
import argparse
import concurrent.futures
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from urllib.parse import urlsplit, urlunsplit

ROOT = Path(__file__).resolve().parents[2]
# Transport alternatives only: the registry's original SHA-256 remains authoritative.
MIRRORS = {
    'sources/guile-3.0.11.tar.gz': (
        'https://mirrors.kernel.org/gnu/guile/guile-3.0.11.tar.gz',
        'https://ftpmirror.gnu.org/guile/guile-3.0.11.tar.gz',
    ),
    'sources/libunistring-1.4.2.tar.gz': (
        'https://mirrors.kernel.org/gnu/libunistring/libunistring-1.4.2.tar.gz',
        'https://ftpmirror.gnu.org/libunistring/libunistring-1.4.2.tar.gz',
    ),
    'sources/zlib-1.3.1.tar.gz': (
        'https://github.com/madler/zlib/releases/download/v1.3.1/zlib-1.3.1.tar.gz',
    ),
}
ATTEMPTS_PER_URL = 2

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
    observed = sha(path)
    if observed != row['sha256']:
        raise ValueError(f'SHA256 mismatch: {path}: expected {row["sha256"]}, observed {observed}')

def safe_url(url):
    # Effective release/CDN URLs can carry short-lived signed query parameters.
    u = urlsplit(url)
    return urlunsplit((u.scheme, u.netloc.rsplit('@', 1)[-1], u.path, '', ''))

def download_attempt(url, partial):
    if urlsplit(url).scheme != 'https':
        raise ValueError('only HTTPS download sources are allowed')
    result = subprocess.run(
        ['curl', '--disable', '-fLsS', '--proto', '=https', '--proto-redir', '=https',
         '--connect-timeout', '20', '--max-time', '300', '--max-filesize', '536870912',
         '--output', str(partial), '--write-out', '%{http_code}\\n%{url_effective}', url],
        capture_output=True, text=True, check=False,
    )
    status, _, effective = result.stdout.partition('\n')
    return result.returncode, status, safe_url(effective.strip())

def fetch_one(cache, row, fetch):
    path = cache/row['path']
    if path.exists() or path.is_symlink() or not fetch:
        # Never silently replace a corrupted pre-existing cache entry.
        verify(path, row)
        print('VERIFIED', row['path'], 'cache', flush=True)
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    urls = (row['url'], *MIRRORS.get(row['path'], ()))
    # Cycle through independent sources before retrying the same endpoint.
    for attempt in range(1, ATTEMPTS_PER_URL+1):
        for url in urls:
            with tempfile.NamedTemporaryFile(dir=path.parent, prefix=path.name+'.',
                                             suffix='.partial', delete=False) as f:
                partial = Path(f.name)
            record = {'path': row['path'], 'attempt': attempt, 'url': safe_url(url),
                      'expectedSha256': row['sha256']}
            try:
                code, status, effective = download_attempt(url, partial)
                record.update({'curlExit': code, 'httpStatus': status, 'effectiveUrl': effective,
                               'bytes': partial.stat().st_size, 'observedSha256': sha(partial)})
                if code:
                    raise ValueError(f'curl exited {code}')
                verify(partial, row)
                partial.replace(path)
                record['result'] = 'VERIFIED'
                print('DOWNLOAD', json.dumps(record, sort_keys=True), flush=True)
                return
            except (ValueError, OSError, subprocess.SubprocessError) as exc:
                record.update({'result': 'REJECTED', 'error': str(exc)})
                print('DOWNLOAD', json.dumps(record, sort_keys=True), flush=True)
            finally:
                partial.unlink(missing_ok=True)
    raise ValueError(f'all HTTPS attempts failed integrity/transport checks: {row["path"]}')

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
