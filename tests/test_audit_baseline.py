import hashlib
import importlib.util
import io
import sys
import tarfile
import tempfile
import unittest
import zipfile
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import audit_baseline as audit

class AuditTests(unittest.TestCase):
    def test_tar_notice_no_extraction_or_symlink(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / 'archive.tar.gz'
            with tarfile.open(p, 'w:gz') as t:
                m = tarfile.TarInfo('pkg/LICENSE'); m.size = 3; t.addfile(m, io.BytesIO(b'GPL'))
                m = tarfile.TarInfo('pkg/COPYING'); m.type = tarfile.SYMTYPE; m.linkname = '/etc/passwd'; t.addfile(m)
            self.assertEqual(audit.notices(p), [{'path':'pkg/LICENSE','sha256':hashlib.sha256(b'GPL').hexdigest(),'text':'GPL'}])
            self.assertEqual(list(Path(d).iterdir()), [p])
    def test_zip_notice(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'patch.zip'
            with zipfile.ZipFile(p, 'w') as z:
                z.writestr('LICENSE.txt','MIT'); z.writestr('font.otf','not a license')
            self.assertEqual([x['path'] for x in audit.notices(p)], ['LICENSE.txt'])
    def test_mismatch_never_published(self):
        with tempfile.TemporaryDirectory() as d:
            dest=Path(d)
            def fake_run(args, **kw): Path(args[args.index('--output')+1]).write_bytes(b'wrong')
            with patch.object(audit, 'run', fake_run):
                result=audit.fetch({'name':'a','url':'https://example.test/a','sha256':'0'*64},dest,'name')
            self.assertEqual(result['status'],'FAIL'); self.assertEqual(list(dest.iterdir()), [])
    def test_unpinned_native_not_pass(self):
        with tempfile.TemporaryDirectory() as d:
            def fake_run(args, **kw): Path(args[args.index('--output')+1]).write_bytes(b'candidate')
            with patch.object(audit, 'run', fake_run):
                result=audit.fetch({'name':'a','url':'https://example.test/a'},Path(d),'name')
            self.assertEqual(result['status'],'OBSERVED_UNPINNED')

if __name__ == '__main__': unittest.main()
