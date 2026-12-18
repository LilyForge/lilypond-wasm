#!/usr/bin/env python3
"""Single source of truth for the pinned engine consumed by phase 07-09 CI.

The engine identity is its content (manifest and asset SHA-256), never the
GitHub run that happens to store it. CI artifacts expire (repository maximum:
7 days), so `archives` lists interchangeable retrieval sources; every copy is
verified against the same digests and fails closed on any difference.

  resolve          print GitHub step outputs for the newest unexpired archive
  verify ROOT      locate the pinned dist under ROOT, verify it, print dist/stage
"""
import argparse
import hashlib
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

PIN_PATH = Path(__file__).resolve().with_name('pinned-engine.json')
ASSETS = ('lilypond.mjs', 'lilypond.wasm', 'runtime.data.bin')
WASM_MAGIC = b'\0asm\1\0\0\0'
HEX64 = frozenset('0123456789abcdef')
# A job may start shortly before expiry and download minutes later.
EXPIRY_MARGIN = timedelta(hours=1)
RECOVERY = ('No unexpired archive of the pinned engine. Recover a verified copy '
            '(see "Pinned engine" in README.md), add it to scripts/ci/pinned-engine.json '
            'and rerun. Do not change the digests to accept a different engine.')


class PinError(ValueError):
    pass


def sha256(data):
    return hashlib.sha256(data).hexdigest()


def _digest(value, what):
    if not isinstance(value, str) or len(value) != 64 or not set(value) <= HEX64:
        raise PinError(f'Invalid SHA-256 for {what}')
    return value


def _time(value):
    try:
        parsed = datetime.strptime(value, '%Y-%m-%dT%H:%M:%SZ')
    except (TypeError, ValueError) as e:
        raise PinError('Invalid archive expiresAt (expected UTC YYYY-MM-DDTHH:MM:SSZ)') from e
    return parsed.replace(tzinfo=timezone.utc)


def load_pin(path=PIN_PATH):
    pin = json.loads(Path(path).read_text())
    if pin.get('schemaVersion') != 1 or pin.get('lilypond') != '2.26.0':
        raise PinError('Unsupported pin schema or engine version')
    _digest(pin.get('manifestSha256'), 'manifest')
    assets = pin.get('assets')
    if not isinstance(assets, dict) or sorted(assets) != sorted(ASSETS):
        raise PinError('Pinned asset inventory must be exactly ' + ', '.join(ASSETS))
    for name, value in assets.items():
        _digest(value, name)
    origin = pin.get('origin', {})
    if not isinstance(origin.get('buildRunId'), int) or origin['buildRunId'] < 1:
        raise PinError('Invalid origin buildRunId')
    archives = pin.get('archives')
    if not isinstance(archives, list) or not archives:
        raise PinError('At least one archive entry is required')
    for a in archives:
        if not isinstance(a.get('runId'), int) or a['runId'] < 1 or not isinstance(a.get('name'), str) or not a['name']:
            raise PinError('Archive requires runId and artifact name')
        _digest(a.get('zipSha256'), 'archive ZIP')
        _time(a.get('expiresAt'))
    return pin


def resolve(pin, now=None):
    """Return the unexpired archive that lives longest (fail closed if none)."""
    now = now or datetime.now(timezone.utc)
    usable = [a for a in pin['archives'] if _time(a['expiresAt']) - EXPIRY_MARGIN > now]
    if not usable:
        raise PinError(RECOVERY)
    return max(usable, key=lambda a: _time(a['expiresAt']))


def verify_dist(dist, pin):
    """Verify one dist directory byte-for-byte against the pin."""
    dist = Path(dist)
    raw = (dist / 'manifest.json').read_bytes()
    if sha256(raw) != pin['manifestSha256']:
        raise PinError('Engine manifest does not match the pin')
    manifest = json.loads(raw)
    rows = {r['path']: r for r in manifest.get('files', [])}
    if len(manifest.get('files', [])) != len(ASSETS) or sorted(rows) != sorted(ASSETS):
        raise PinError('Engine manifest asset inventory mismatch')
    for name in ASSETS:
        path = dist / name
        if path.is_symlink() or not path.is_file():
            raise PinError(f'Engine asset is not a regular file: {name}')
        data = path.read_bytes()
        expected = pin['assets'][name]
        if sha256(data) != expected or rows[name]['sha256'] != expected or len(data) != rows[name]['bytes']:
            raise PinError(f'Engine asset does not match the pin: {name}')
    if (dist / 'lilypond.wasm').read_bytes()[:8] != WASM_MAGIC:
        raise PinError('Invalid Wasm magic')
    return manifest


def find_dist(root, pin):
    """Find the single dist under root whose manifest matches the pin."""
    matches = [m.parent for m in sorted(Path(root).rglob('dist/manifest.json'))
               if not m.is_symlink() and m.is_file() and sha256(m.read_bytes()) == pin['manifestSha256']]
    if len(matches) != 1:
        raise PinError(f'Expected exactly one pinned dist under {root}, found {len(matches)}')
    verify_dist(matches[0], pin)
    return matches[0]


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--pin', type=Path, default=PIN_PATH)
    sub = parser.add_subparsers(dest='command', required=True)
    sub.add_parser('resolve')
    verify = sub.add_parser('verify')
    verify.add_argument('root', type=Path)
    args = parser.parse_args(argv)
    try:
        pin = load_pin(args.pin)
        if args.command == 'resolve':
            archive = resolve(pin)
            print(f"run_id={archive['runId']}")
            print(f"artifact_name={archive['name']}")
            print(f"expires_at={archive['expiresAt']}")
        else:
            dist = find_dist(args.root, pin)
            print(f'dist={dist}')
            print(f'stage={dist.parent}')
    except (PinError, OSError, json.JSONDecodeError, KeyError) as e:
        print(f'error: {e}', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
