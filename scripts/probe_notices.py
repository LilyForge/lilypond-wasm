#!/usr/bin/env python3
"""Collect specific missing license evidence from already pinned source archives."""
import hashlib
import json
import tarfile
from pathlib import Path
from audit_baseline import REG, fetch

ROOT = Path(__file__).resolve().parents[1]
# Sightread's pinned build/package-licenses.mjs identifies the first two paths.
# GLib's header supplies the component-specific terms; canonical LGPL text is already collected from Cairo.
TARGETS = {'gc': ('README.QUICK',), 'freetype': ('docs/FTL.TXT',), 'glib': ('glib/gmain.c',)}


def collect(path, wanted):
    rows = []
    with tarfile.open(path, 'r:*') as archive:
        for suffix in wanted:
            matches = [m for m in archive.getmembers() if m.isfile() and m.name.split('/',1)[-1] == suffix]
            if len(matches) != 1:
                raise ValueError(f'expected one regular archive member {suffix}, got {len(matches)}')
            member = matches[0]
            if member.size > 2 * 1024 * 1024:
                raise ValueError(f'license evidence member too large: {suffix}')
            with archive.extractfile(member) as f:
                data = f.read()
            row = {'path': member.name, 'sha256': hashlib.sha256(data).hexdigest(), 'bytes': len(data)}
            if suffix.endswith('.c'):
                row['header'] = '\n'.join(data.decode('utf-8', errors='replace').splitlines()[:55])
            elif suffix == 'README.QUICK':
                row['licenseExcerpt'] = data.decode('utf-8', errors='replace').split('INSTALLATION:')[0]
            else:
                row['text'] = data.decode('utf-8', errors='replace')
            rows.append(row)
    return rows


def main():
    work = ROOT/'work'/'notice-probe'; evidence = ROOT/'work'/'provenance-evidence'; work.mkdir(parents=True,exist_ok=True); evidence.mkdir(parents=True,exist_ok=True)
    report = {}
    for component, paths in TARGETS.items():
        source = next(r for r in REG['sources'] if r['name'] == component)
        fetched = fetch(source, work, 'archive')
        row = {'download':fetched}
        try:
            if fetched['status'] != 'PASS': raise ValueError('verified source archive required')
            row['notices'] = collect(work/source['archive'], paths)
            row['status'] = 'COLLECTED'
        except (OSError,ValueError,tarfile.TarError) as exc:
            row['status'] = 'FAIL'; row['error'] = str(exc)
        report[component]=row
    (evidence/'supplemental-source-notices.json').write_text(json.dumps(report,indent=2)+'\n')
    for k,v in report.items(): print(k,v['status'])
    return int(any(r['status']!='COLLECTED' for r in report.values()))

if __name__ == '__main__': raise SystemExit(main())
