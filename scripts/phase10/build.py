"""Stage the phase 10 device harness on top of the verified phase 08 release.

  build.py DIST TARGET [--reference SIGHTREAD_SRC SIGHTREAD_DIST]

DIST must be the pinned engine (verified). The harness files are part of the offline
release, so they work after installation without the origin. The optional reference engine
(pinned Sightread, for same-device comparison only) is copied after the release manifest:
the service worker does not serve it, so compare on an origin that never installed it.
"""
import argparse
import base64
import hashlib
import importlib.util
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent


def module(name, path):
    spec = importlib.util.spec_from_file_location(name, path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def b64(path):
    return base64.b64encode(path.read_bytes()).decode('ascii')


def fixtures():
    """Synthetic fixtures only: the phase 04 corpus and the phase 03 resource project."""
    corpus_root = ROOT / 'tests/phase04'
    corpus = json.loads((corpus_root / 'corpus.json').read_text())
    files = {f'{f["id"]}/{name}': b64(corpus_root / 'fixtures' / f['id'] / name)
             for f in corpus for name in f['files']}
    res = ROOT / 'tests/phase03/fixtures/resources'
    resources = [{'path': 'main.ly', 'base64': b64(res / 'main.ly')},
                 {'path': 'assets/helpers.scm', 'base64': b64(res / 'helpers.scm')}]
    for path, row in json.loads((res / 'binary.json').read_text()).items():
        data = base64.b64decode(row['base64'])
        if hashlib.sha256(data).hexdigest() != row['sha256']:
            raise ValueError('Resource fixture digest mismatch: ' + path)
        resources.append({'path': path, 'base64': row['base64']})
    return {'corpus': corpus, 'files': files, 'resources': resources}


def reference_files(source, dist, target):
    pin = json.loads((ROOT / 'build/sightread-baseline.json').read_text())
    for row in pin['artifacts']:
        data = (dist / row['name']).read_bytes()
        if len(data) != row['bytes'] or hashlib.sha256(data).hexdigest() != row['sha256']:
            raise ValueError('Reference engine mismatch: ' + row['name'])
    shutil.copytree(source, target / 'reference/src')
    (target / 'reference/dist').mkdir()
    for row in pin['artifacts']:
        shutil.copyfile(dist / row['name'], target / 'reference/dist' / row['name'])


def build(dist, target, reference=None):
    stage = module('phase08_stage', ROOT / 'scripts/phase08/stage.py')
    extra = {name: (HERE / name).read_bytes() for name in ('harness.html', 'harness.mjs', 'suite.mjs')}
    extra['fixtures.json'] = (json.dumps(fixtures(), sort_keys=True) + '\n').encode()
    stage.stage(dist, target, extra=extra)
    if reference:
        reference_files(Path(reference[0]), Path(reference[1]), target)


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('dist', type=Path)
    p.add_argument('target', type=Path)
    p.add_argument('--reference', nargs=2, metavar=('SRC', 'DIST'))
    a = p.parse_args()
    build(a.dist, a.target, a.reference)
