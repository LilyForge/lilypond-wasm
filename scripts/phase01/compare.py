"""Verify actual distribution bytes, compare clean builds, diagnose asset differences."""
import argparse
import hashlib
import json
from pathlib import Path

REQUIRED = {'lilypond.mjs', 'lilypond.wasm', 'runtime.data.bin'}

def sha(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f, 'sha256').hexdigest()

def verified_manifest(root):
    dist = root / 'candidate/dist'
    rows = json.loads((dist / 'manifest.json').read_text())['files']
    if len(rows) != len(REQUIRED) or {r['path'] for r in rows} != REQUIRED:
        raise ValueError('incomplete or duplicate distribution manifest')
    result = {}
    for r in rows:
        path = dist / r['path']
        if not path.is_file() or path.is_symlink():
            raise ValueError(f'missing or unsafe artifact: {path}')
        digest = sha(path)
        size = path.stat().st_size
        if size <= 0 or digest != r['sha256'] or size != r['bytes']:
            raise ValueError(f'artifact does not match manifest: {path}')
        result[r['path']] = {'sha256': digest, 'bytes': size}
    return result

def compare(first, second):
    a, b = verified_manifest(first), verified_manifest(second)
    host_a = (first / 'evidence/host-image.txt').read_text().strip()
    host_b = (second / 'evidence/host-image.txt').read_text().strip()
    if not host_a or host_a != host_b:
        raise ValueError('host image differs between builds')
    diffs = {k: {'first': a[k], 'second': b[k]} for k in sorted(REQUIRED) if a[k] != b[k]}
    result = {'byteIdentical': not diffs, 'hostImageId': host_a,
              'first': a, 'second': b, 'differences': diffs}
    if 'runtime.data.bin' in diffs:
        def runtime(root):
            rows = json.loads((root / 'candidate/dist/runtime-manifest.json').read_text())
            return {r['path']: r['sha256'] for r in rows}
        x, y = runtime(first), runtime(second)
        result['runtimeAssetDifferences'] = {
            k: {'first': x.get(k), 'second': y.get(k)}
            for k in sorted(x.keys() | y.keys()) if x.get(k) != y.get(k)
        }
    return result

if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('first', type=Path)
    p.add_argument('second', type=Path)
    a = p.parse_args()
    result = compare(a.first, a.second)
    print(json.dumps(result, indent=2, sort_keys=True))
    raise SystemExit(not result['byteIdentical'])
