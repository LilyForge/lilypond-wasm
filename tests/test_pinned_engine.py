import copy
import hashlib
import json
import sys
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts/ci'))
import pinned_engine as pe  # noqa: E402

NOW = datetime(2026, 12, 18, 12, 0, tzinfo=timezone.utc)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def synthetic(root):
    """Write a small dist with the real layout and return a matching pin."""
    dist = Path(root) / 'phase07-browser/dist'
    dist.mkdir(parents=True)
    payload = {'lilypond.mjs': b'export default 1;\n',
               'lilypond.wasm': pe.WASM_MAGIC + b'body',
               'runtime.data.bin': b'packed runtime'}
    for name, data in payload.items():
        (dist / name).write_bytes(data)
    manifest = {'schemaVersion': 1, 'lilypond': '2.26.0',
                'files': [{'path': n, 'bytes': len(d), 'sha256': sha(d)} for n, d in sorted(payload.items())]}
    raw = json.dumps(manifest).encode()
    (dist / 'manifest.json').write_bytes(raw)
    pin = copy.deepcopy(pe.load_pin())
    pin['manifestSha256'] = sha(raw)
    pin['assets'] = {n: sha(d) for n, d in payload.items()}
    return dist, pin


class RepositoryPin(unittest.TestCase):
    def test_repository_pin_is_valid_and_single_source(self):
        pin = pe.load_pin()
        self.assertEqual(pin['profile'], 'oz-memory-128')
        self.assertEqual(pin['origin']['buildRunId'], 50075003325)
        sys.path.insert(0, str(ROOT / 'scripts/phase08'))
        import stage
        self.assertEqual(stage.PIN, pin['assets'])
        self.assertEqual(stage.ENGINE_PIN['manifestSha256'], pin['manifestSha256'])

    def test_workflows_do_not_hardcode_archive_runs(self):
        for name in ('phase07-e2e', 'phase07-pages', 'phase08-offline', 'phase09-security'):
            text = (ROOT / f'.github/workflows/{name}.yml').read_text()
            self.assertIn('pinned_engine.py resolve', text, name)
            self.assertIn('pinned_engine.py verify evidence', text, name)
            for archive in pe.load_pin()['archives']:
                self.assertNotIn(str(archive['runId']), text, name)


class Resolve(unittest.TestCase):
    def pin(self, *expiries):
        pin = copy.deepcopy(pe.load_pin())
        base = pin['archives'][0]
        pin['archives'] = [dict(base, runId=base['runId'] + i, expiresAt=e) for i, e in enumerate(expiries)]
        return pin

    def test_newest_unexpired_archive_wins(self):
        chosen = pe.resolve(self.pin('2026-12-24T14:23:52Z', '2026-12-30T00:00:00Z', '2026-12-01T00:00:00Z'), NOW)
        self.assertEqual(chosen['expiresAt'], '2026-12-30T00:00:00Z')

    def test_all_expired_or_inside_margin_fails_closed(self):
        with self.assertRaisesRegex(pe.PinError, 'No unexpired archive'):
            pe.resolve(self.pin('2026-12-18T12:30:00Z', '2026-12-01T00:00:00Z'), NOW)

    def test_malformed_pin_rejected(self):
        pin = self.pin('2026-12-24T14:23:52Z')
        pin['archives'][0]['expiresAt'] = '24/12/2026'
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / 'pin.json'
            path.write_text(json.dumps(pin))
            with self.assertRaises(pe.PinError):
                pe.load_pin(path)
            pin['archives'][0]['expiresAt'] = '2026-12-24T14:23:52Z'
            pin['assets'].pop('lilypond.mjs')
            path.write_text(json.dumps(pin))
            with self.assertRaises(pe.PinError):
                pe.load_pin(path)


class Verify(unittest.TestCase):
    def test_exact_dist_found_and_verified(self):
        with tempfile.TemporaryDirectory() as tmp:
            dist, pin = synthetic(tmp)
            self.assertEqual(pe.find_dist(tmp, pin), dist)

    def test_tampered_asset_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            dist, pin = synthetic(tmp)
            (dist / 'runtime.data.bin').write_bytes(b'packed runtimf')
            with self.assertRaisesRegex(pe.PinError, 'runtime.data.bin'):
                pe.find_dist(tmp, pin)

    def test_symlinked_asset_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            dist, pin = synthetic(tmp)
            real = Path(tmp) / 'outside.mjs'
            real.write_bytes((dist / 'lilypond.mjs').read_bytes())
            (dist / 'lilypond.mjs').unlink()
            (dist / 'lilypond.mjs').symlink_to(real)
            with self.assertRaisesRegex(pe.PinError, 'regular file'):
                pe.find_dist(tmp, pin)

    def test_missing_or_duplicate_dist_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaisesRegex(pe.PinError, 'found 0'):
                pe.find_dist(tmp, pe.load_pin())
        with tempfile.TemporaryDirectory() as tmp:
            dist, pin = synthetic(Path(tmp) / 'a')
            copy_dir = Path(tmp) / 'b/phase07-browser/dist'
            copy_dir.mkdir(parents=True)
            for f in dist.iterdir():
                (copy_dir / f.name).write_bytes(f.read_bytes())
            with self.assertRaisesRegex(pe.PinError, 'found 2'):
                pe.find_dist(tmp, pin)


if __name__ == '__main__':
    unittest.main()
