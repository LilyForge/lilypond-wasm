#!/usr/bin/env python3
"""Phase 00 network audit. Never build, install or execute downloaded source archives."""
import argparse
import concurrent.futures
import json
import re
import subprocess
import tarfile
import zipfile
from pathlib import Path
from verify_inventory import digest, safe_name, validate, verify_files

ROOT = Path(__file__).resolve().parents[1]
REG, BASE, HOST = [json.loads((ROOT / 'build' / f).read_text()) for f in
                   ('dependencies.json', 'sightread-baseline.json', 'host-tools.json')]
NATIVE = {'name': 'lilypond-2.26.0-linux-x86_64.tar.gz',
          'url': 'https://gitlab.com/lilypond/lilypond/-/releases/v2.26.0/downloads/lilypond-2.26.0-linux-x86_64.tar.gz'}


def run(args, **kw):
    return subprocess.run(args, check=True, text=True, timeout=120, **kw)


def check_checkout(dest):
    def git(*args):
        return run(['git', '-C', str(dest), *args], capture_output=True).stdout.strip()
    if git('rev-parse', 'HEAD') != BASE['commit']:
        raise ValueError('wrong upstream revision')
    expected = {'build/sources.json': REG['upstream']['sourceManifestBlob'],
                'licenses/THIRD-PARTY-NOTICES.txt': REG['upstream']['noticeBlob']}
    expected.update({f'build/patches/{name}': sha for name, sha in BASE['patchBlobs'].items()})
    for path, sha in expected.items():
        if git('rev-parse', f'HEAD:{path}') != sha or git('hash-object', path) != sha:
            raise ValueError(f'upstream blob mismatch: {path}')
    return expected


def fetch(row, dest, key):
    name = row[key]
    if not safe_name(name) or not row['url'].startswith('https://'):
        raise ValueError('unsafe download metadata')
    out = dest / name
    partial = dest / (name + '.partial')
    try:
        run(['curl', '--fail', '--location', '--silent', '--show-error', '--proto', '=https',
             '--proto-redir', '=https', '--connect-timeout', '15', '--max-time', '90',
             '--max-filesize', '268435456', '--output', str(partial), row['url']])
        actual = digest(partial)
        size = partial.stat().st_size
        if row.get('sha256') and actual != row['sha256']:
            raise ValueError(f'hash mismatch: expected {row["sha256"]}, got {actual}')
        if 'bytes' in row and size != row['bytes']:
            raise ValueError(f'size mismatch: {size}')
        partial.replace(out)
        return {'name': name, 'url': row['url'], 'sha256': actual, 'bytes': size,
                'status': 'PASS' if row.get('sha256') else 'OBSERVED_UNPINNED'}
    except (OSError, ValueError, subprocess.SubprocessError) as exc:
        return {'name': name, 'url': row['url'], 'status': 'FAIL', 'error': str(exc)}
    finally:
        partial.unlink(missing_ok=True)


def is_notice(name):
    leaf = name.rsplit('/', 1)[-1]
    return bool(re.match(r'^(copying|licen[cs]e|notice|copyright|ofl)(?:$|[._-])', leaf, re.I))


def notices(path):
    """Return license-text candidates without extracting paths or following links."""
    import hashlib
    def record(name, data):
        return {'path': name, 'sha256': hashlib.sha256(data).hexdigest(),
                'text': data.decode('utf-8', errors='replace')}
    result = []
    if path.suffix == '.zip':
        with zipfile.ZipFile(path) as archive:
            for m in archive.infolist():
                if not m.is_dir() and is_notice(m.filename) and m.file_size <= 1024 * 1024:
                    result.append(record(m.filename, archive.read(m)))
    else:
        with tarfile.open(path, 'r:*') as archive:
            for m in archive:
                if m.isfile() and is_notice(m.name) and m.size <= 1024 * 1024:
                    with archive.extractfile(m) as stream:
                        result.append(record(m.name, stream.read()))
    return result


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--work', type=Path, default=ROOT / 'work' / 'audit')
    p.add_argument('--evidence', type=Path, default=ROOT / 'work' / 'audit-evidence')
    p.add_argument('--checkout', type=Path, default=ROOT / 'work' / 'sightread')
    args = p.parse_args()
    if errors := validate(REG, BASE, HOST):
        raise SystemExit('\n'.join(errors))
    args.evidence.mkdir(parents=True, exist_ok=True)
    report = {'revision': BASE['commit'], 'checkout': {}, 'downloads': [], 'noticeCandidates': {},
              'status': 'BLOCKED', 'limitations': ['Native archive hash is an observation, not an authenticated pin.',
                  'License candidates need manual classification; SDK and host tool pins remain open.']}
    try:
        report['checkout'] = {'status': 'PASS', 'blobs': check_checkout(args.checkout)}
    except (ValueError, OSError, subprocess.SubprocessError) as exc:
        report['checkout'] = {'status': 'FAIL', 'error': str(exc)}
    source_rows = REG['sources'] + [r for r in REG['additionalInputs'] if r.get('archive') and r.get('sha256')]
    dist_rows = [dict(r, url=f'https://github.com/sightread/lilypond-wasm/releases/download/{BASE["binaryRelease"]}/{r["name"]}') for r in BASE['artifacts']]
    groups = [(source_rows, 'archive', args.work / 'sources'), (dist_rows, 'name', args.checkout / 'dist'), ([NATIVE], 'name', args.work / 'native')]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        jobs = []
        for rows, key, dest in groups:
            dest.mkdir(parents=True, exist_ok=True)
            jobs.extend((row, key, dest, pool.submit(fetch, row, dest, key)) for row in rows)
        for row, key, dest, job in jobs:
            item = job.result()
            report['downloads'].append(item)
            print(item['status'], item['name'], flush=True)
            if key == 'archive' and item['status'] == 'PASS':
                try:
                    candidates = notices(dest / row[key])
                    report['noticeCandidates'][row[key]] = [{'path': n['path'], 'sha256': n['sha256']} for n in candidates]
                    (args.evidence / (row[key] + '.notices.json')).write_text(json.dumps(candidates, ensure_ascii=False, indent=2))
                except (OSError, tarfile.TarError, zipfile.BadZipFile) as exc:
                    report['noticeCandidates'][row[key]] = {'error': str(exc)}
    failures = report['checkout']['status'] != 'PASS' or any(r['status'] == 'FAIL' for r in report['downloads'])
    failures |= bool(verify_files(args.work / 'sources', source_rows, 'archive') or verify_files(args.checkout / 'dist', dist_rows, 'name'))
    report['pinnedInputs'] = 'FAIL' if failures else 'PASS'
    (args.evidence / 'audit.json').write_text(json.dumps(report, indent=2) + '\n')
    return 1 if failures else 0  # Successful collection is not a successful phase gate.


if __name__ == '__main__':
    raise SystemExit(main())
