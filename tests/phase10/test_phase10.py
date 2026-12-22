"""Staging and evidence tooling of phase 10; no engine needed."""
import base64
import importlib.util
import json
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / f'scripts/phase10/{name}.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


class Phase10(unittest.TestCase):
    def test_fixtures_are_the_tracked_synthetic_corpus(self):
        data = load('build').fixtures()
        self.assertEqual(len(data['corpus']), 13)
        for key, value in data['files'].items():
            fixture, name = key.split('/', 1)
            self.assertEqual(base64.b64decode(value), (ROOT / 'tests/phase04/fixtures' / fixture / name).read_bytes())
        self.assertIn('main.ly', [f['path'] for f in data['resources']])

    def test_sanitize_removes_device_identifiers(self):
        clean = load('summarize').sanitize({
            'capabilities': {'safari:deviceUDID': 'x', 'safari:deviceName': 'y', 'browserVersion': '1'},
            'serial': 'abc', 'origin': 'https://192.168.0.10:8443', 'ua': 'Chrome/159.0.8154.113'})
        self.assertEqual(clean, {'capabilities': {'browserVersion': '1'},
                                 'origin': 'https://LAN-HOST:8443', 'ua': 'Chrome/159.0.8154.113'})

    def test_summary_keeps_failures_and_incomplete_runs_visible(self):
        mod = load('summarize')
        rows = [{'scenario': 'large', 'case': '4bars', 'ok': True, 'ms': 1},
                {'scenario': 'large', 'case': '8bars', 'ok': False, 'status': 'timed-out'}]
        s = mod.summarize('x.json', {'driverError': 'stopped', 'result': {'records': rows, 'engine': 'candidate'}})
        self.assertFalse(s['finished'])
        self.assertEqual((s['largeOk'], s['largeFirstFailure']), (4, '8bars: timed-out'))
        self.assertEqual(len(s['failed']), 1)
        self.assertIn('NO', mod.markdown([s]))

    def test_android_host_has_no_network_permission(self):
        manifest = (ROOT / 'scripts/phase10/android/AndroidManifest.xml').read_text()
        self.assertNotIn('uses-permission', manifest)


if __name__ == '__main__':
    unittest.main()
