#!/usr/bin/env python3
"""Read verified native/runtime archives and Wasm metadata; no native execution/extraction."""
import argparse
import hashlib
import json
import posixpath
import subprocess
import tarfile
from pathlib import Path
from audit_baseline import fetch, notices
from verify_inventory import digest

ROOT = Path(__file__).resolve().parents[1]
CONFIG = json.loads((ROOT / 'build/provenance/candidate.json').read_text())


def native_manifest(path):
    with tarfile.open(path, 'r:*') as archive:
        members = {}
        for item in archive.getmembers():
            name = posixpath.normpath(item.name)
            if name.startswith(('/', '../')) or name == '..' or name in members:
                raise ValueError(f'unsafe/duplicate tar member {item.name}')
            members[name] = item
        def resolve(name, visited):
            if name in visited or name not in members:
                raise ValueError(f'cyclic/missing archive link {name}')
            m = members[name]
            if m.isfile():
                return m
            if m.issym() or m.islnk():
                target = posixpath.normpath(posixpath.join(posixpath.dirname(name), m.linkname) if m.issym() else m.linkname)
                if target.startswith(('/', '../')) or target == '..':
                    raise ValueError(f'unsafe archive link {name}')
                return resolve(target, visited | {name})
            raise ValueError(f'not a regular file {name}')
        rows = []
        for name, m in sorted(members.items()):
            parts = name.split('/')
            try:
                i = parts.index('share')
            except ValueError:
                continue
            if parts[i:i+3] != ['share', 'lilypond', '2.26.0'] or len(parts) < i+5 or parts[i+3] not in ('ly', 'scm', 'fonts', 'ps') or m.isdir():
                continue
            target = resolve(name, set())
            with archive.extractfile(target) as stream:
                rows.append({'path': '/'.join(parts[i+3:]), 'bytes': target.size,
                             'sha256': hashlib.file_digest(stream, 'sha256').hexdigest()})
        paths = {r['path'] for r in rows}
        if len(paths) != len(rows) or not all(any(p.startswith(d + '/') for p in paths) for d in ('ly', 'scm', 'fonts', 'ps')):
            raise ValueError('incomplete/ambiguous native runtime manifest')
        return rows


def wasm_custom_sections(data):
    if data[:8] != b'\0asm\x01\0\0\0':
        raise ValueError('not a Wasm v1 module')
    def uleb(i, limit):
        result = 0
        for shift in range(0, 35, 7):
            if i >= limit: raise ValueError('truncated LEB')
            b = data[i]; i += 1
            result |= (b & 127) << shift
            if b < 128:
                if result > 0xffffffff: raise ValueError('oversized LEB')
                return result, i
        raise ValueError('oversized LEB')
    i = 8; result = []
    while i < len(data):
        tag = data[i]; size, start = uleb(i + 1, len(data)); end = start + size
        if end > len(data): raise ValueError('truncated section')
        if tag == 0:
            n, pos = uleb(start, end)
            if pos + n > end: raise ValueError('truncated name')
            name = data[pos:pos+n].decode('utf-8')
            row = {'name': name, 'bytes': end - pos - n}
            if name in ('producers', 'target_features'):
                # Preserve raw bytes rather than guessing versions from an undocumented string.
                row['payloadHex'] = data[pos+n:end].hex()
            result.append(row)
        i = end
    return result


def metadata_match(rows, native):
    if not isinstance(rows, list): raise ValueError('package metadata is not a list')
    matches = [r for r in rows if r.get('file_name') == native['archive']]
    if len(matches) != 1: raise ValueError('package file missing or ambiguous')
    r = matches[0]
    if r.get('file_sha256') != native['sha256'] or r.get('size') != native['bytes']:
        raise ValueError('official package metadata differs from observed native bytes')
    return {k: r.get(k) for k in ('id', 'file_name', 'size', 'file_sha256', 'created_at')}


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('--work', type=Path, default=ROOT/'work'/'provenance')
    p.add_argument('--evidence', type=Path, default=ROOT/'work'/'provenance-evidence')
    args = p.parse_args(); args.work.mkdir(parents=True, exist_ok=True); args.evidence.mkdir(parents=True, exist_ok=True)
    native = CONFIG['native']; item = fetch(native, args.work, 'archive')
    report = {'nativeDownload': item, 'officialMetadata': {'status': 'BLOCKED'}, 'upstreamWasm': None}
    try:
        if item['status'] != 'PASS': raise ValueError('native bytes failed prior observation check')
        archive = args.work/native['archive']; rows = native_manifest(archive)
        (args.evidence/'native-runtime-manifest.json').write_text(json.dumps(rows, indent=2)+'\n')
        report['nativeManifest'] = {'files': len(rows), 'bytes': sum(r['bytes'] for r in rows), 'sha256': digest(args.evidence/'native-runtime-manifest.json')}
        if 'manifestSha256' in native and (report['nativeManifest']['sha256'] != native['manifestSha256'] or len(rows) != native['manifestFiles'] or report['nativeManifest']['bytes'] != native['manifestBytes']):
            raise ValueError('native runtime manifest differs from verified pin')
        (args.evidence/'native-notices.json').write_text(json.dumps(notices(archive), indent=2)+'\n')
        try:
            raw = subprocess.check_output(['curl','-fsSL','--proto','=https','--proto-redir','=https','--max-time','30',native['metadataUrl']], timeout=40)
        except (OSError, subprocess.SubprocessError) as exc:
            report['officialMetadata'] = {'status':'BLOCKED','error':str(exc)}
        else:
            report['officialMetadata'] = {'status':'PASS','record':metadata_match(json.loads(raw), native)}
        base = json.loads((ROOT/'build/sightread-baseline.json').read_text())
        wasm = next(r for r in base['artifacts'] if r['name']=='lilypond.wasm')
        out = fetch(dict(wasm, url=f'https://github.com/sightread/lilypond-wasm/releases/download/{base["binaryRelease"]}/lilypond.wasm'), args.work, 'name')
        if out['status'] != 'PASS': raise ValueError('upstream Wasm verification failed')
        report['upstreamWasm'] = {'download':out, 'sections':wasm_custom_sections((args.work/'lilypond.wasm').read_bytes())}
        report['status'] = 'COLLECTED'  # never a full provenance PASS
        return 0
    except (ValueError, OSError, tarfile.TarError) as exc:
        report['status'] = 'FAIL'; report['error'] = str(exc); return 1
    finally:
        (args.evidence/'provenance.json').write_text(json.dumps(report,indent=2)+'\n')
        print(json.dumps({k:v for k,v in report.items() if k != 'upstreamWasm'}, indent=2))

if __name__ == '__main__': raise SystemExit(main())
