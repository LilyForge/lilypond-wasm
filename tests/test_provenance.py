import hashlib
import io
import sys
import tarfile
import tempfile
import unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
import probe_provenance as p

class ProvenanceTests(unittest.TestCase):
    def test_metadata_match(self):
        n = p.CONFIG['native']
        row={'file_name':n['archive'],'size':n['bytes'],'file_sha256':n['sha256']}
        self.assertEqual(p.metadata_match([row],n)['file_sha256'],n['sha256'])
        with self.assertRaises(ValueError): p.metadata_match([dict(row,size=1)],n)
        with self.assertRaises(ValueError): p.metadata_match([row,row],n)
    def test_wasm_sections(self):
        header=b'\0asm\x01\0\0\0'
        self.assertEqual(p.wasm_custom_sections(header+b'\0\x04\x01xAB'),[{'name':'x','bytes':2}])
        with self.assertRaises(ValueError): p.wasm_custom_sections(header+b'\0\x05\x01xAB')
        with self.assertRaises(ValueError): p.wasm_custom_sections(header+b'\0\x01\x05')
    def test_native_manifest_links(self):
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'data.tar'; root='pkg/share/lilypond/2.26.0/'
            with tarfile.open(f,'w') as t:
                for name in ('ly/a.ly','scm/a.scm','fonts/a.otf','ps/a.ps'):
                    m=tarfile.TarInfo(root+name);m.size=3;t.addfile(m,io.BytesIO(b'abc'))
                m=tarfile.TarInfo(root+'fonts/b.otf');m.type=tarfile.SYMTYPE;m.linkname='a.otf';t.addfile(m)
            rows=p.native_manifest(f);self.assertEqual(len(rows),5)
            self.assertTrue(all(r['sha256']==hashlib.sha256(b'abc').hexdigest() for r in rows))
            with tarfile.open(f,'a') as t:
                m=tarfile.TarInfo(root+'fonts/escape');m.type=tarfile.SYMTYPE;m.linkname='/etc/passwd';t.addfile(m)
            with self.assertRaises(ValueError): p.native_manifest(f)
