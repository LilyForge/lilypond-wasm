"""Fast regressions for cache inputs and provenance; no engine build."""
import hashlib
import importlib.util
import json
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('engine_cache', ROOT/'scripts/ci/engine_cache.py')
cache = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cache)
IMAGE = 'sha256:' + 'a'*64
KEY = 'b'*64

class EngineCacheTests(unittest.TestCase):
    def git(self, root, *args):
        subprocess.run(['git','-C',str(root),*args],check=True,capture_output=True)

    def commit(self, root):
        self.git(root,'add','.')
        self.git(root,'-c','user.name=CI','-c','user.email=ci@example.invalid','commit','-qm','fixture')

    def test_exact_key_invalidation(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            self.git(root,'init','-q')
            for name in ('build/recipe','packages/compiler/worker.mjs','scripts/phase01/build.sh'):
                p=root/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text('one')
            self.commit(root)
            a=cache.digest_inputs(root,IMAGE,'2')
            (root/'packages/compiler/worker.mjs').write_text('two')
            self.commit(root)
            self.assertEqual(a,cache.digest_inputs(root,IMAGE,'2'))
            self.assertNotEqual(a,cache.digest_inputs(root,IMAGE,'4'))
            self.assertNotEqual(a,cache.digest_inputs(root,'sha256:'+'c'*64,'2'))
            (root/'build/recipe').write_text('two')
            with self.assertRaises(ValueError):
                cache.digest_inputs(root,IMAGE,'2')
            self.commit(root)
            self.assertNotEqual(a,cache.digest_inputs(root,IMAGE,'2'))

    def test_fixture_harness_and_mode_invalidation(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            self.git(root,'init','-q')
            for name in ('build/recipe','patches/patch.diff','licenses/NOTICE',
                         'scripts/phase01/build.sh','scripts/phase01/browser_test.py',
                         'tests/phase03/fixture.ly'):
                path=root/name
                path.parent.mkdir(parents=True,exist_ok=True)
                path.write_text('original')
            self.commit(root)
            key=cache.digest_inputs(root,IMAGE,'2')
            for name in ('scripts/phase01/browser_test.py','tests/phase03/fixture.ly'):
                (root/name).write_text('updated')
            self.commit(root)
            self.assertEqual(key,cache.digest_inputs(root,IMAGE,'2'))
            self.git(root,'update-index','--chmod=+x','scripts/phase01/build.sh')
            self.git(root,'-c','user.name=CI','-c','user.email=ci@example.invalid',
                     'commit','-qm','recipe mode change')
            # Match the checked-out mode before testing the clean-tree key.
            (root/'scripts/phase01/build.sh').chmod(0o755)
            mode_key=cache.digest_inputs(root,IMAGE,'2')
            self.assertNotEqual(key,mode_key)
            (root/'patches/patch.diff').unlink()
            self.commit(root)
            self.assertNotEqual(mode_key,cache.digest_inputs(root,IMAGE,'2'))

    def test_cache_integrity_inventory_and_provenance(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d);run=root/'run';dest=root/'cache'
            for name in cache.ASSETS:
                p=run/'candidate'/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_text(name)
            (run/'evidence').mkdir();(run/'evidence/host-image.txt').write_text(IMAGE)
            # Structural manifest verification is exercised by the real build gate.
            with patch.object(cache,'verify_assets',return_value={}):
                cache.pack(run,dest,KEY,IMAGE,'2','a'*40,'123','1')
                data=cache.verify_cache(dest,KEY,IMAGE,'2')
                self.assertEqual(data['sourceRunId'],'123')
                with self.assertRaises(ValueError):
                    cache.verify_cache(dest,'c'*64,IMAGE,'2')
                with self.assertRaises(ValueError):
                    cache.verify_cache(dest,KEY,IMAGE,'3')
                extra=dest/'extra';extra.write_text('extra')
                with self.assertRaises(ValueError):
                    cache.verify_cache(dest,KEY,IMAGE,'2')
                extra.unlink()
                asset=dest/'candidate'/cache.ASSETS[0]
                original=asset.read_bytes()
                asset.write_bytes(original+b'changed')
                with self.assertRaises(ValueError):
                    cache.verify_cache(dest,KEY,IMAGE,'2')
                asset.unlink()
                asset.symlink_to(run/'candidate'/cache.ASSETS[0])
                with self.assertRaises(ValueError):
                    cache.verify_cache(dest,KEY,IMAGE,'2')

if __name__=='__main__':
    unittest.main()
