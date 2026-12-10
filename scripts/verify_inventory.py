#!/usr/bin/env python3
"""Validate provenance metadata; optionally hash actual local archives/artifacts."""
import argparse
import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def digest(path):
    with path.open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def valid_hash(value, length=64):
    return isinstance(value, str) and re.fullmatch(rf'[0-9a-f]{{{length}}}', value) is not None

def safe_name(name):
    return isinstance(name, str) and re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9._-]*', name) is not None

def verify_files(directory, entries, key):
    failures = []
    for entry in entries:
        name = entry[key]
        if not safe_name(name):
            failures.append(f'unsafe filename: {name!r}')
            continue
        path = directory / name
        if not path.is_file() or path.is_symlink():
            failures.append(f'missing regular file: {path}')
        elif ('bytes' in entry and path.stat().st_size != entry['bytes']) or digest(path) != entry['sha256']:
            failures.append(f'checksum/size mismatch: {path}')
    return failures

def validate(registry, baseline, host):
    errors = []
    if not valid_hash(registry['upstream']['commit'], 40) or registry['upstream']['commit'] != baseline['commit']:
        errors.append('inconsistent upstream commit')
    for key in ('sourceManifestBlob', 'noticeBlob'):
        if not valid_hash(registry['upstream'].get(key), 40): errors.append(f'invalid {key}')
    names = set()
    archives = set()
    patches = set()
    for row in registry['sources']:
        if row['name'] in names or row['archive'] in archives:
            errors.append(f'duplicate source: {row["name"]}')
        names.add(row['name']); archives.add(row['archive'])
        if not safe_name(row['archive']) or not valid_hash(row['sha256']) or not row['url'].startswith('https://'):
            errors.append(f'invalid archive metadata: {row["name"]}')
        if not row['version'] or not row['license'] or not row['role']:
            errors.append(f'incomplete source metadata: {row["name"]}')
        patches.update(row['patches'])
    if patches != set(baseline['patchBlobs']) or any(not valid_hash(v, 40) for v in baseline['patchBlobs'].values()):
        errors.append('inconsistent patch inventory')
    seen = set()
    for row in baseline['artifacts']:
        if row['name'] in seen or not safe_name(row['name']) or not valid_hash(row['sha256']) or type(row['bytes']) is not int or row['bytes'] <= 0:
            errors.append(f'invalid artifact: {row["name"]}')
        seen.add(row['name'])
    for row in registry['additionalInputs']:
        if not all(row.get(k) for k in ('name','url','license','role','status')):
            errors.append(f'undocumented additional input: {row}')
        if not row.get('sha256') and not row['status'].startswith('BLOCKED:'):
            errors.append(f'untracked missing hash: {row["name"]}')
        elif row.get('sha256') and not valid_hash(row['sha256']):
            errors.append(f'invalid additional hash: {row["name"]}')
        if row.get('archive') and (not safe_name(row['archive']) or row['archive'] in archives):
            errors.append(f'invalid or duplicate additional archive: {row["name"]}')
        if row.get('archive'):
            archives.add(row['archive'])
        if (row['license'].startswith('PENDING') or not row.get('archive')) and not row['status'].startswith('BLOCKED:'):
            errors.append(f'additional input has no verified archive or license: {row["name"]}')
    if len({r['name'] for r in host['tools']}) != len(host['tools']) or any(not r.get('license') for r in host['tools']):
        errors.append('duplicate or unlicensed host tool')
    return errors

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--sources', type=Path, help='Directory with original archives (no downloads)')
    parser.add_argument('--dist', type=Path, help='Directory with the pinned Sightread assets')
    args = parser.parse_args()
    registry, baseline, host = [json.loads((ROOT / 'build' / f).read_text()) for f in ('dependencies.json','sightread-baseline.json','host-tools.json')]
    errors = validate(registry, baseline, host)
    print('Metadata:', 'FAIL' if errors else 'PASS')
    if errors:
        print('\n'.join(errors)); return 1
    blocked = [r['name'] for r in registry['additionalInputs'] if r['status'].startswith('BLOCKED:')]
    blocked += ['host tool pins'] if any(r['version'] is None for r in host['tools']) else []
    source_rows = registry['sources'] + [r for r in registry['additionalInputs'] if r.get('archive') and r.get('sha256')]
    for directory, rows, key, label in [(args.sources, source_rows, 'archive', 'Source archives'), (args.dist, baseline['artifacts'], 'name', 'Sightread artifacts')]:
        if directory is None:
            print(f'{label}: NOT RUN'); blocked.append(label)
        else:
            failures = verify_files(directory, rows, key)
            print(f'{label}: '+('FAIL' if failures else 'PASS'))
            errors.extend(failures)
    if errors:
        print('\n'.join(errors)); return 1
    print('Full provenance:', 'BLOCKED (' + ', '.join(blocked) + ')' if blocked else 'PASS')
    return 2 if blocked else 0

if __name__ == '__main__':
    raise SystemExit(main())
