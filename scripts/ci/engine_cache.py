#!/usr/bin/env python3
"""Exact-input, trusted-main cache of phase01 source-built runtime assets.

Not a release artifact, a dependency object cache or reproducibility evidence.
Only small, explicitly enumerated regular files are copied. The native oracle,
reference runtime and Node executable are always reconstructed from pinned inputs.
"""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / 'scripts/phase01'))
from compare import verified_manifest
from inputs import sha
from manifest import native, runtime_inventory

# Conservative invalidation: everything in the build, patch and license trees,
# plus each script used to produce or verify the source-built engine.
# Worker, adapter, browser harness, fixtures and documentation are not inputs.
INPUTS = (
    'build', 'patches', 'licenses', 'scripts/verify_phase00_lock.py',
    'scripts/verify_inventory.py', 'scripts/phase01/driver.sh',
    'scripts/phase01/build.sh', 'scripts/phase01/inputs.py',
    'scripts/phase01/adapt.py', 'scripts/phase01/sdk_config.py',
    'scripts/phase01/manifest.py', 'scripts/phase01/compare.py',
    'scripts/ci/engine_cache.py',
)
ASSETS = (
    'dist/lilypond.mjs', 'dist/lilypond.wasm', 'dist/runtime.data.bin',
    'dist/manifest.json', 'dist/runtime-manifest.json', 'dist/sbom-initial.json',
    'src/dist-files.mjs',
)
SCHEMA = 1
IMAGE_RE = re.compile(r'sha256:[0-9a-f]{64}')
KEY_RE = re.compile(r'[0-9a-f]{64}')
COMMIT_RE = re.compile(r'[0-9a-f]{40}')

def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args])

def digest_inputs(root, image, jobs):
    if not IMAGE_RE.fullmatch(image) or not re.fullmatch(r'[1-9][0-9]*', jobs):
        raise ValueError('Invalid host identity or parallelism')
    # Bind to immutable tracked modes and blobs at HEAD; reject a dirty recipe.
    if git(root, 'status', '--porcelain', '--untracked-files=all', '--', *INPUTS):
        raise ValueError('Dirty engine recipe is not cacheable')
    tree = git(root, 'ls-tree', '-r', '-z', 'HEAD', '--', *INPUTS)
    if not tree:
        raise ValueError('Empty engine input tree')
    h = hashlib.sha256()
    h.update(f'phase01-runtime-cache-v{SCHEMA}\nlinux/amd64\n{image}\nJOBS={jobs}\n'.encode())
    h.update(tree)
    return h.hexdigest()

def write_json(path, data):
    path.write_text(json.dumps(data, sort_keys=True, indent=2) + '\n')

def regular(root, name):
    p = root / name
    # Reject symlinks in every component and require a regular final file.
    if root.is_symlink() or any((root / Path(*Path(name).parts[:i])).is_symlink()
                               for i in range(1, len(Path(name).parts) + 1)):
        raise ValueError(f'Unsafe cache path: {name}')
    if not p.is_file() or p.stat().st_size <= 0:
        raise ValueError(f'Missing or empty cache file: {name}')
    return p

def rows(root):
    return [{'path': name, 'bytes': regular(root, name).stat().st_size,
             'sha256': sha(regular(root, name))} for name in sorted(ASSETS)]

def verify_assets(run):
    verified = verified_manifest(run)
    dist = run / 'candidate/dist'
    runtime, size = runtime_inventory(dist / 'runtime.data.bin')
    if runtime != json.loads((dist / 'runtime-manifest.json').read_text()):
        raise ValueError('Runtime inventory mismatch')
    m = json.loads((dist / 'manifest.json').read_text())
    if (m.get('schemaVersion') != 1 or m.get('lilypond') != '2.26.0'
            or next(r for r in m['files'] if r['path'] == 'runtime.data.bin')['unpackedBytes'] != size):
        raise ValueError('Unexpected cached runtime manifest')
    if (dist / 'lilypond.wasm').open('rb').read(8) != b'\0asm\1\0\0\0':
        raise ValueError('Invalid WASM header')
    expected = 'export const DIST_FILES = ' + json.dumps(
        {r['path']: [r['sha256'], r['bytes']] for r in m['files']}, indent=2) + ';\n'
    if (run / 'candidate/src/dist-files.mjs').read_text() != expected:
        raise ValueError('Generated loader asset constants differ from manifest')
    return verified

def validate_provenance(data, key, image, jobs):
    if (data.get('schemaVersion') != SCHEMA or data.get('key') != key
            or data.get('hostImageId') != image or data.get('jobs') != jobs
            or not KEY_RE.fullmatch(key)
            or not COMMIT_RE.fullmatch(data.get('sourceCommit', ''))
            or not re.fullmatch(r'[1-9][0-9]*', data.get('sourceRunId', ''))
            or not re.fullmatch(r'[1-9][0-9]*', data.get('sourceRunAttempt', ''))):
        raise ValueError('Unexpected cache provenance')

def pack(run, cache, key, image, jobs, commit, run_id, attempt):
    verify_assets(run)
    if (run / 'evidence/host-image.txt').read_text().strip() != image:
        raise ValueError('Source build host mismatch')
    data = {'schemaVersion': SCHEMA, 'key': key, 'hostImageId': image,
            'jobs': jobs, 'sourceCommit': commit, 'sourceRunId': run_id,
            'sourceRunAttempt': attempt, 'files': rows(run / 'candidate')}
    validate_provenance(data, key, image, jobs)
    cache.mkdir(parents=True, exist_ok=False)
    for name in ASSETS:
        dst = cache / 'candidate' / name
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(regular(run / 'candidate', name), dst)
    write_json(cache / 'provenance.json', data)
    verify_cache(cache, key, image, jobs)
    print('Packed verified engine assets:', sum(r['bytes'] for r in data['files']), 'bytes')

def verify_cache(cache, key, image, jobs):
    data = json.loads(regular(cache, 'provenance.json').read_text())
    validate_provenance(data, key, image, jobs)
    if rows(cache / 'candidate') != data.get('files'):
        raise ValueError('Cache asset digest mismatch')
    expected = {'provenance.json', *('candidate/' + name for name in ASSETS)}
    actual = set()
    for p in cache.rglob('*'):
        if p.is_symlink() or not (p.is_dir() or p.is_file()):
            raise ValueError(f'Unexpected cache entry: {p}')
        if p.is_file():
            actual.add(p.relative_to(cache).as_posix())
    if actual != expected:
        raise ValueError('Unexpected cache file inventory')
    verify_assets(cache)
    return data

def extract(archive, dest):
    dest.mkdir(parents=True, exist_ok=False)
    subprocess.run(['tar', '-xf', str(archive), '-C', str(dest)], check=True)

def hydrate(cache, run, inputs, key, image, jobs, mode):
    data = verify_cache(cache, key, image, jobs)
    if (inputs / 'host-image.txt').read_text().strip() != image:
        raise ValueError('Verified input host mismatch')
    # Caller runs this in the pinned offline container, after verified fetch.
    # Check pins again rather than trusting extracted native tools from a cache.
    subprocess.run(['git', 'config', '--global', '--add', 'safe.directory',
                    str(inputs / 'sightread')], check=True)
    subprocess.run([sys.executable, str(ROOT / 'scripts/phase01/inputs.py'),
                    'verify', str(inputs)], check=True)
    # /work is an existing empty bind mount; do not overwrite an existing run.
    if any(run.iterdir()):
        raise ValueError('Hydration destination must be empty')
    for engine in ('candidate', 'reference'):
        dest = run / engine
        dest.mkdir()
        archive = subprocess.Popen(['git', '-C', str(inputs / 'sightread'),
                                    'archive', 'HEAD', 'src'], stdout=subprocess.PIPE)
        try:
            subprocess.run(['tar', '-xf', '-', '-C', str(dest)], stdin=archive.stdout, check=True)
        finally:
            archive.stdout.close()
            if archive.wait() != 0:
                raise ValueError('Pinned source archive failed')
        (dest / 'dist').mkdir()
    for name in ASSETS:
        shutil.copyfile(regular(cache / 'candidate', name), run / 'candidate' / name)
    for name in ('lilypond.mjs', 'lilypond.wasm', 'runtime.data.bin'):
        shutil.copyfile(regular(inputs / 'reference', name), run / 'reference/dist' / name)
    node = list((inputs / 'sdk').glob('node-*.tar.xz'))
    native_archives = list((inputs / 'native').glob('*.tar.gz'))
    if len(node) != 1 or len(native_archives) != 1:
        raise ValueError('Unexpected pinned native/Node input inventory')
    extract(node[0], run / 'sdk/node')
    extract(native_archives[0], run / 'native')
    native_data = list((run / 'native').glob('**/share/lilypond/2.26.0'))
    if len(native_data) != 1:
        raise ValueError('Unexpected native data directory')
    native(native_data[0])
    verify_assets(run)
    (run / 'evidence').mkdir()
    (run / 'evidence/host-image.txt').write_text(image + '\n')
    write_json(run / 'evidence/cache-provenance.json', {**data, 'mode': mode})
    print('Verified and hydrated source-built engine:', mode, key,
          'origin run', data['sourceRunId'])

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command', choices=('key', 'pack', 'verify', 'hydrate'))
    parser.add_argument('--image', required=True)
    parser.add_argument('--jobs', default='2')
    parser.add_argument('--key')
    parser.add_argument('--run', type=Path)
    parser.add_argument('--cache', type=Path)
    parser.add_argument('--inputs', type=Path)
    parser.add_argument('--commit')
    parser.add_argument('--run-id')
    parser.add_argument('--attempt')
    parser.add_argument('--mode', choices=('cold', 'hit', 'forced'))
    a = parser.parse_args()
    if a.command == 'key':
        print(digest_inputs(ROOT, a.image, a.jobs))
    elif a.command == 'pack':
        pack(a.run, a.cache, a.key, a.image, a.jobs, a.commit, a.run_id, a.attempt)
    elif a.command == 'verify':
        verify_cache(a.cache, a.key, a.image, a.jobs)
    else:
        hydrate(a.cache, a.run, a.inputs, a.key, a.image, a.jobs, a.mode)

if __name__ == '__main__':
    main()
