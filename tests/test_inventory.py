import copy
import hashlib
import importlib.util
import json
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
def load(name):
    spec = importlib.util.spec_from_file_location(name, ROOT / 'scripts' / (name + '.py'))
    module = importlib.util.module_from_spec(spec); spec.loader.exec_module(module); return module
v = load('verify_inventory')
e = load('check_env')

class InventoryTests(unittest.TestCase):
    def setUp(self):
        self.r, self.b, self.h = [json.loads((ROOT/'build'/x).read_text()) for x in ('dependencies.json','sightread-baseline.json','host-tools.json')]
    def test_metadata(self): self.assertEqual(v.validate(self.r,self.b,self.h), [])
    def test_hash_rejected(self):
        self.r['sources'][0]['sha256']='bad'; self.assertTrue(v.validate(self.r,self.b,self.h))
    def test_duplicate_rejected(self):
        self.r['sources'].append(copy.deepcopy(self.r['sources'][0])); self.assertTrue(v.validate(self.r,self.b,self.h))
    def test_untracked_missing_hash(self):
        self.r['additionalInputs'][0]['sha256']=None; self.r['additionalInputs'][0]['status']='PASS'; self.assertTrue(v.validate(self.r,self.b,self.h))
    def test_unlicensed_wrap_cannot_pass(self):
        self.r['additionalInputs'][1]['status']='PASS'; self.assertTrue(v.validate(self.r,self.b,self.h))
    def test_patch_mismatch(self):
        self.b['patchBlobs'].pop(next(iter(self.b['patchBlobs']))); self.assertTrue(v.validate(self.r,self.b,self.h))
    def test_actual_bytes(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'data'; p.write_bytes(b'abc')
            rows=[{'name':'data','sha256':hashlib.sha256(b'abc').hexdigest(),'bytes':3}]
            self.assertEqual(v.verify_files(Path(d),rows,'name'),[])
            p.write_bytes(b'abd'); self.assertTrue(v.verify_files(Path(d),rows,'name'))
            p.unlink(); self.assertTrue(v.verify_files(Path(d),rows,'name'))
    def test_traversal(self): self.assertTrue(v.verify_files(Path('/tmp'),[{'name':'../x'}],'name'))
    def test_missing_tool(self):
        self.assertEqual(e.check({'name':'lilyforge-nonexistent-phase00-tool','version':None})['status'],'MISSING')

if __name__ == '__main__': unittest.main()
