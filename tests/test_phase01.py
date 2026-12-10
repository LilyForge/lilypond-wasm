import gzip, hashlib, importlib, json, struct, sys, tempfile, unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/phase01'))
import inputs, adapt, manifest

class Phase01Tests(unittest.TestCase):
    def test_hash_verification_and_tamper(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'archive';p.write_bytes(b'abc');r={'bytes':3,'sha256':hashlib.sha256(b'abc').hexdigest()}
            inputs.verify(p,r)
            p.write_bytes(b'abd')
            with self.assertRaisesRegex(ValueError,'SHA256'): inputs.verify(p,r)
            p.write_bytes(b'ab')
            with self.assertRaisesRegex(ValueError,'size'): inputs.verify(p,r)
            with self.assertRaisesRegex(ValueError,'missing'): inputs.verify(Path(d)/'absent',r)
    def test_no_symlink(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'archive';p.write_bytes(b'a');l=Path(d)/'link';l.symlink_to(p)
            with self.assertRaisesRegex(ValueError,'unsafe'): inputs.verify(l,{'sha256':inputs.sha(p)})
    def test_adapt_exact(self):
        line='meson_devel_build glib "$SRC/glib-2.82.5"'
        self.assertEqual(adapt.adapt(line),line+' --wrap-mode=nodownload')
        for bad in ('',line+line):
            with self.assertRaises(ValueError): adapt.adapt(bad)
    def make_runtime(self,path,entries,contents):
        m=json.dumps({'version':1,'lilypond':'2.26.0','entries':entries}).encode()
        path.write_bytes(gzip.compress(struct.pack('<I',len(m))+m+contents))
    def test_runtime_manifest(self):
        names=['/lilypond/ly/x','/lilypond/scm/x','/lilypond/fonts/otf/x','/guile/share/3.0/x','/guile/ccache/x','/lilypond/lib/ccache/lily/x']
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'bundle';entries=[[n,i,1] for i,n in enumerate(names)]
            self.make_runtime(p,entries,b'abcdef');r,_=manifest.runtime_inventory(p)
            self.assertEqual(len(r),6);self.assertEqual(r[0]['sha256'],hashlib.sha256(b'a').hexdigest())
            for bad in ([['/guile/../x',0,1]],[[names[0],1,1]],[[names[0],0,7]],[[names[0],0,1],[names[0],1,1]],[[names[0],0,1]]):
                self.make_runtime(p,bad,b'abcdef')
                with self.assertRaises(ValueError): manifest.runtime_inventory(p)
    def test_wasm_mime(self):
        import serve
        self.assertEqual(serve.Handler.extensions_map['.wasm'],'application/wasm')

    def test_static_http_mime(self):
        import functools, threading, urllib.request, serve
        with tempfile.TemporaryDirectory() as d:
            Path(d,'test.wasm').write_bytes(b'\0asm\x01\0\0\0')
            handler=functools.partial(serve.Handler,directory=d)
            with serve.ThreadingHTTPServer(('127.0.0.1',0),handler) as server:
                thread=threading.Thread(target=server.serve_forever,daemon=True);thread.start()
                try:
                    with urllib.request.urlopen(f'http://127.0.0.1:{server.server_port}/test.wasm',timeout=5) as r:
                        self.assertEqual(r.headers.get_content_type(),'application/wasm')
                        self.assertEqual(r.read(),b'\0asm\x01\0\0\0')
                finally: server.shutdown();thread.join()
