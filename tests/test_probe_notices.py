import hashlib,io,sys,tarfile,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts'))
from probe_notices import collect
class NoticeProbeTests(unittest.TestCase):
    def test_exact_regular_file(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'archive.tar'; data=b'license\nINSTALLATION:\nother text'
            with tarfile.open(p,'w') as t:
                m=tarfile.TarInfo('gc/README.QUICK');m.size=len(data);t.addfile(m,io.BytesIO(data))
                link=tarfile.TarInfo('gc/link');link.type=tarfile.SYMTYPE;link.linkname='/etc/passwd';t.addfile(link)
            row=collect(p,('README.QUICK',))[0];self.assertEqual(row['licenseExcerpt'],'license\n');self.assertEqual(row['sha256'],hashlib.sha256(data).hexdigest())
            with self.assertRaises(ValueError): collect(p,('link',))
