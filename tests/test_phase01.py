import gzip, hashlib, importlib, json, struct, sys, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'scripts/phase01'))
import inputs, adapt, manifest, compare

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
    def test_fetch_fallback_preserves_digest(self):
        import contextlib, io
        row={'path':'sources/zlib-1.3.1.tar.gz','url':'https://zlib.net/fossils/zlib-1.3.1.tar.gz',
             'sha256':hashlib.sha256(b'correct').hexdigest()}
        calls=[]
        def download(url, partial):
            calls.append(url)
            partial.write_bytes(b'wrong' if len(calls)==1 else b'correct')
            return 0,'200',url
        with tempfile.TemporaryDirectory() as d, patch.object(inputs,'download_attempt',side_effect=download), contextlib.redirect_stdout(io.StringIO()) as log:
            cache=Path(d);inputs.fetch_one(cache,row,True)
            self.assertEqual((cache/row['path']).read_bytes(),b'correct')
            self.assertEqual(calls,[row['url'],inputs.MIRRORS[row['path']][0]])
            self.assertIn('REJECTED',log.getvalue());self.assertIn('VERIFIED',log.getvalue())
            self.assertIn(hashlib.sha256(b'wrong').hexdigest(),log.getvalue())
            self.assertFalse(list(cache.rglob('*.partial')))
    def test_fetch_rejects_all_mismatches_and_bad_cache(self):
        import contextlib, io
        row={'path':'sources/test.tar.gz','url':'https://example.invalid/test.tar.gz',
             'sha256':hashlib.sha256(b'correct').hexdigest()}
        def download(url, partial):
            partial.write_bytes(b'wrong');return 0,'200',url
        with tempfile.TemporaryDirectory() as d, patch.object(inputs,'download_attempt',side_effect=download) as mock, contextlib.redirect_stdout(io.StringIO()):
            cache=Path(d)
            with self.assertRaisesRegex(ValueError,'all HTTPS attempts'): inputs.fetch_one(cache,row,True)
            self.assertEqual(mock.call_count,inputs.ATTEMPTS_PER_URL)
            self.assertFalse((cache/row['path']).exists());self.assertFalse(list(cache.rglob('*.partial')))
            (cache/row['path']).write_bytes(b'wrong')
            with self.assertRaisesRegex(ValueError,'SHA256 mismatch'): inputs.fetch_one(cache,row,True)
            self.assertEqual(mock.call_count,inputs.ATTEMPTS_PER_URL)
    def test_effective_url_diagnostic_strips_credentials(self):
        self.assertEqual(inputs.safe_url('https://user:pass@cdn.example.org/file?token=secret#frag'),'https://cdn.example.org/file')
    def test_adapt_exact(self):
        line='meson_devel_build glib "$SRC/glib-2.82.5"'
        flex='local tools="$HERE/stubs/bin" flex_include="" make_command="make"'
        source=line+'\n'+flex
        result=adapt.adapt(source)
        self.assertIn(line+' --wrap-mode=nodownload',result)
        self.assertIn('flex_include="${PHASE01_FLEX_INCLUDE:?missing isolated FlexLexer include}"',result)
        self.assertNotIn(flex,result)
        for bad in ('',line+line,source+'\n'+flex,line):
            with self.assertRaises(ValueError): adapt.adapt(bad)
    def test_adapt_scrubber_exact(self):
        old = "const clean = Buffer.from('/build/lilypond-wasm'.padEnd(needle.length, '_'))"
        result = adapt.adapt_scrubber(old)
        self.assertIn("'/build/wasm'", result)
        self.assertIn("canonical.padEnd(needle.length, '_')", result)
        for bad in ('', old+old):
            with self.assertRaises(ValueError): adapt.adapt_scrubber(bad)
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
    def test_compare_verifies_real_bytes(self):
        with tempfile.TemporaryDirectory() as d:
            first, second = Path(d)/'a', Path(d)/'b'
            def create(root, suffix=b''):
                dist=root/'candidate/dist'; dist.mkdir(parents=True, exist_ok=True)
                evidence=root/'evidence'; evidence.mkdir(exist_ok=True)
                (evidence/'host-image.txt').write_text('sha256:'+'1'*64+'\n')
                rows=[]
                for name in sorted(compare.REQUIRED):
                    data=name.encode()+(suffix if name.endswith('.wasm') else b'')
                    (dist/name).write_bytes(data)
                    rows.append({'path':name,'sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data)})
                (dist/'manifest.json').write_text(json.dumps({'files':rows}))
            create(first); create(second)
            self.assertTrue(compare.compare(first,second)['byteIdentical'])
            create(second,b'changed')
            result=compare.compare(first,second)
            self.assertFalse(result['byteIdentical'])
            self.assertEqual(set(result['differences']),{'lilypond.wasm'})
            (second/'candidate/dist/lilypond.wasm').write_bytes(b'tampered')
            with self.assertRaisesRegex(ValueError,'does not match manifest'):
                compare.compare(first,second)
            create(second)
            (second/'evidence/host-image.txt').write_text('different')
            with self.assertRaisesRegex(ValueError,'host image differs'):
                compare.compare(first,second)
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
