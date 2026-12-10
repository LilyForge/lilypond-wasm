#!/usr/bin/env python3
"""Inventory actual host tools; never install or download anything."""
import argparse
import json
import platform
import re
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

def check(tool):
    name = tool['name']
    path = shutil.which(name)
    row = {'name': name, 'path': path, 'expected': tool['version'], 'observed': None}
    if path is None:
        return dict(row, status='MISSING')
    # Some emsdk wrappers forward --version to the underlying tool. Record the
    # result, without interpreting a wrapper's output as an SDK lock.
    try:
        result = subprocess.run([path, '--version'], capture_output=True, text=True,
                                errors='replace', timeout=10, check=False)
        output = (result.stdout or result.stderr).strip().splitlines()
        row['observed'] = output[0] if output else None
        row['probeExit'] = result.returncode
    except (OSError, subprocess.TimeoutExpired) as exc:
        return dict(row, status='PROBE_FAILED', error=str(exc))
    if result.returncode or not row['observed']:
        return dict(row, status='PROBE_FAILED')
    version = re.search(r'(?<![\d.])v?(\d+\.\d+(?:\.\d+)?)(?![\d.])', row['observed'])
    actual = version.group(1) if version else None
    if tool['version']:
        status = 'PRESENT' if actual == tool['version'] else 'VERSION_MISMATCH'
    elif tool.get('minimum'):
        status = ('PRESENT_UNPINNED' if actual and tuple(map(int, actual.split('.'))) >=
                  tuple(map(int, tool['minimum'].split('.'))) else 'VERSION_MISMATCH')
    else:
        status = 'PRESENT_UNPINNED'
    return dict(row, status=status)

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--json', action='store_true')
    args = parser.parse_args()
    tools = json.loads((ROOT / 'build/host-tools.json').read_text())['tools']
    rows = [check(t) for t in tools]
    blockers = [r['name'] for r in rows if r['status'] != 'PRESENT']
    report = {'platform': platform.platform(), 'machine': platform.machine(),
              'tools': rows, 'status': 'BLOCKED' if blockers else 'PASS', 'blockers': blockers}
    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print(report['platform'])
        for row in rows:
            print(f"{row['status']:18} {row['name']:12} {row['observed'] or '-'}")
        print(report['status'])
    return 2 if blockers else 0

if __name__ == '__main__':
    raise SystemExit(main())
