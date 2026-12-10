#!/usr/bin/env python3
"""Validate the phase-00 handoff lock; optionally verify bytes staged for phase 01."""
import argparse
import hashlib
import json
from pathlib import Path
from verify_inventory import valid_hash, verify_files

ROOT = Path(__file__).resolve().parents[1]
LOCK = ROOT/'build/provenance/phase00-lock.json'


def read_json(path):
    return json.loads(path.read_text())


def validate(lock):
    errors=[]
    for key in ('sourceRegistry','baselineRegistry'):
        if hashlib.sha256((ROOT/lock['reference'][key]).read_bytes()).hexdigest()!=lock['reference'][key+'Sha256']:
            errors.append(f'{key} digest mismatch')
    native=lock['native']; manifest=ROOT/native['manifest']; rows=read_json(manifest)
    if hashlib.sha256(manifest.read_bytes()).hexdigest()!=native['manifestSha256'] or len(rows)!=native['manifestFiles'] or sum(r['bytes'] for r in rows)!=native['manifestBytes']:
        errors.append('native manifest integrity mismatch')
    paths={r['path']:r for r in rows}
    if len(paths)!=len(rows) or any(not valid_hash(r['sha256']) or r['bytes']<0 for r in rows):
        errors.append('invalid native manifest rows')
    font_paths={p for p in paths if p.startswith(('fonts/otf/','fonts/svg/'))}
    classified=lock['native']['fontClassifications']; class_paths={r['path'] for r in classified}
    if font_paths!=class_paths or len(class_paths)!=len(classified) or any(paths.get(r['path'],{}).get('sha256')!=r['sha256'] or not r['license'] or any('licenses/'+n not in lock['reference']['noticeBlobs'] for n in r['referenceNotices']) for r in classified):
        errors.append('font classification incomplete or inconsistent')
    sdk=lock['sdk']; archives=sdk['archives']
    if len(archives)!=2 or len({r['path'] for r in archives})!=2 or any(not valid_hash(r['sha256']) or r['bytes']<=0 or not r['url'].startswith('https://') or Path(r['path']).parts[0]!='downloads' or len(Path(r['path']).parts)!=2 for r in archives):
        errors.append('SDK archive lock incomplete')
    if not valid_hash(sdk['commit'],40) or not valid_hash(sdk['release'],40) or not valid_hash(sdk['emscriptenCommit'],40) or not valid_hash(sdk['clangCommit'],40): errors.append('invalid SDK identities')
    if not all(valid_hash(v,40) for v in lock['reference']['noticeBlobs'].values()): errors.append('invalid reference notice identities')
    supp=read_json(ROOT/lock['supplementalNoticeEvidence']); idx=read_json(ROOT/sdk['licenseIndex'])
    if set(supp)!={'gc','freetype','glib'} or any(r['status']!='COLLECTED' or r['download']['status']!='PASS' for r in supp.values()): errors.append('supplemental source notice evidence missing')
    if len(idx)!=61 or any(not valid_hash(r['sha256']) for r in idx): errors.append('SDK license index incomplete')
    return errors


def main():
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('--sdk-downloads',type=Path);p.add_argument('--native-dir',type=Path);args=p.parse_args()
    lock=read_json(LOCK); errors=validate(lock)
    if args.sdk_downloads:
        errors+=verify_files(args.sdk_downloads,[dict(r,name=Path(r['path']).name) for r in lock['sdk']['archives']],'name')
    if args.native_dir:
        errors+=verify_files(args.native_dir,[dict(lock['native'],name=lock['native']['archive'])],'name')
    print('Phase 00 lock metadata:', 'FAIL' if errors else 'PASS')
    for err in errors: print(err)
    if not args.sdk_downloads or not args.native_dir: print('Local archive-byte verification: PARTIAL/NOT RUN (use --sdk-downloads and --native-dir); remote evidence recorded separately')
    print('Full reproducible build and release compliance: NOT VERIFIED by this check')
    return int(bool(errors))

if __name__=='__main__': raise SystemExit(main())
