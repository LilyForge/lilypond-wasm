import importlib.util,json,os,tempfile,unittest
from pathlib import Path
spec=importlib.util.spec_from_file_location('stage',Path(__file__).resolve().parents[2]/'scripts/phase08/stage.py')
stage=importlib.util.module_from_spec(spec);spec.loader.exec_module(stage)
class StageTests(unittest.TestCase):
    def test_bad_engine(self):
        with tempfile.TemporaryDirectory() as d:
            root=Path(d)
            (root/'manifest.json').write_text(json.dumps({'schemaVersion':1,'lilypond':'2.26.0','files':[]}))
            with self.assertRaises(ValueError): stage.verify_engine(root)
    @unittest.skipUnless(os.environ.get('PHASE08_DIST'),'real pinned engine not supplied')
    def test_real_manifest(self):
        with tempfile.TemporaryDirectory() as d:
            src=Path(os.environ['PHASE08_DIST'])
            target=Path(d)/'app'
            stage.stage(src,target)
            raw=(target/'release.json').read_bytes()
            self.assertIn(stage.digest(raw),(target/'sw.js').read_text())
            manifest=json.loads(raw)
            for f in manifest['files']:
                data=(target/f['path']).read_bytes()
                self.assertEqual(len(data),f['bytes']);self.assertEqual(stage.digest(data),f['sha256'])
            self.assertEqual(manifest['engine']['formats'],['svg','pdf','midi'])
            self.assertGreater(manifest['engine']['runtimeUnpackedBytes'],0)
            with self.assertRaises(ValueError):stage.stage(src,target)
