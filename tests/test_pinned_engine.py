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
        self.assertEqual(pin['profile'], 'oz-memory-128-locals')
        self.assertEqual(pin['origin']['buildRunId'], 50671159850)
        sys.path.insert(0, str(ROOT / 'scripts/phase08'))
        import stage
        self.assertEqual(stage.PIN, pin['assets'])
        self.assertEqual(stage.ENGINE_PIN['manifestSha256'], pin['manifestSha256'])

    def test_workflows_do_not_hardcode_archive_runs(self):
        for name in ('phase07-e2e', 'phase07-pages', 'phase08-offline', 'phase09-security'):
            text = (ROOT / f'.github/workflows/{name}.yml').read_text()
            self.assertIn('pinned_engine.py resolve', text, name)
            self.assertIn('pinned_engine.py verify evidence', text, name)
            self.assertIn('GITHUB_TOKEN: ${{ github.token }}', text, name)
            self.assertIn('actions: read', text, name)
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


REPO = 1491317425


def artifact(run_id, attempt=1, expires='2026-12-30T08:00:00Z', head_repo=REPO, name=None, expired=False):
    return {'id': run_id + attempt, 'name': name or f'pinned-engine-{run_id}-{attempt}', 'expired': expired,
            'expires_at': expires, 'workflow_run': {'id': run_id, 'repository_id': REPO, 'head_repository_id': head_repo}}


def runs(**overrides):
    def lookup(run_id):
        info = {'path': pe.REBUILD_WORKFLOW, 'event': 'push'}
        info.update(overrides.get(str(run_id), {}))
        return info
    return lookup


class Discovery(unittest.TestCase):
    def test_same_repository_rebuild_artifacts_are_discovered(self):
        found = pe.discovered_archives([artifact(7, 2, '2026-12-31T01:02:03.456Z')], runs())
        self.assertEqual(found, [{'runId': 7, 'name': 'pinned-engine-7-2', 'artifactId': 9,
                                  'expiresAt': '2026-12-31T01:02:03Z', 'source': 'discovered'}])

    def test_untrusted_or_unusable_artifacts_ignored(self):
        candidates = [
            artifact(1, head_repo=999),                               # fork upload
            artifact(2),                                               # other workflow (below)
            artifact(3, name='pinned-engine-mismatch-3-1'),           # diagnostics only
            artifact(4, name='pinned-engine-5-1'),                    # name/run disagreement
            artifact(6, expired=True),                                # already expired
            artifact(8),                                               # pull_request event (below)
            {'name': 'pinned-engine-9-1', 'expires_at': '2026-12-30T08:00:00Z'},  # no run metadata
        ]
        found = pe.discovered_archives(candidates, runs(**{
            '2': {'path': '.github/workflows/other.yml'}, '8': {'event': 'pull_request'}}))
        self.assertEqual(found, [])

    def test_run_metadata_fetched_once_per_run(self):
        calls = []
        def lookup(run_id):
            calls.append(run_id)
            return {'path': pe.REBUILD_WORKFLOW, 'event': 'push'}
        pe.discovered_archives([artifact(7, 1), artifact(7, 2)], lookup)
        self.assertEqual(calls, [7])

    def test_discovered_archive_preferred_when_it_lives_longer(self):
        pin = pe.load_pin()
        later = pe.discovered_archives([artifact(77, 1, '2027-01-01T00:00:00Z')], runs())
        self.assertEqual(pe.resolve(pin, NOW, later)['name'], 'pinned-engine-77-1')
        earlier = pe.discovered_archives([artifact(78, 1, '2026-12-20T00:00:00Z')], runs())
        self.assertEqual(pe.resolve(pin, NOW, earlier)['runId'], pe.resolve(pin, NOW)['runId'])

    def test_discovery_keeps_service_after_static_archives_expire(self):
        pin = pe.load_pin()
        late = datetime(2026, 12, 28, tzinfo=timezone.utc)
        with self.assertRaises(pe.PinError):
            pe.resolve(pin, late)
        fresh = pe.discovered_archives([artifact(80, 3, '2027-01-04T00:00:00Z')], runs())
        self.assertEqual(pe.resolve(pin, late, fresh)['name'], 'pinned-engine-80-3')

    def test_invalid_repository_rejected_before_network(self):
        with self.assertRaises(pe.PinError):
            pe.discover('owner/repo?x=1', 'token')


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
