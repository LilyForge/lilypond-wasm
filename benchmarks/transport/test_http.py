"""Small real HTTP response and evidence-accounting tests (not LilyPond results)."""
import functools
import gzip
import http.client
import json
import tempfile
import threading
import unittest
from pathlib import Path
from http_server import ASSETS, ENGINES, Handler, Server, prepare
from run import MARKERS, summarize

class HttpEvidenceTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name)
        self.stage=self.root/"stage"
        for prefix in ENGINES.values():
            for n in ASSETS:
                file=self.stage/(prefix+n).lstrip("/")
                file.parent.mkdir(parents=True,exist_ok=True)
                file.write_bytes((prefix+n).encode()*100)
        (self.stage/"phase-marker.txt").write_text("phase marker\n")
        self.representations=prepare(self.stage,self.root/"gzip","gzip")
        self.server=Server(("127.0.0.1",0),functools.partial(Handler,directory=str(self.stage)),self.representations)
        self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start()
        self.addCleanup(self.stop)
    def stop(self):
        self.server.shutdown();self.thread.join();self.server.server_close()
    def request(self,path,headers=None):
        with_connection=http.client.HTTPConnection("127.0.0.1",self.server.server_port,timeout=5)
        try:
            with_connection.request("GET",path,headers=headers or {})
            response=with_connection.getresponse()
            return response.status,dict(response.getheaders()),response.read()
        finally:with_connection.close()
    def marker(self,name):
        status,headers,_=self.request("/phase-marker.txt?phase="+name)
        self.assertEqual(status,200);self.assertEqual(headers["Cache-Control"],"no-store")
    def test_exact_gzip_payload_and_conditional_response(self):
        p="/dist/lilypond.wasm"
        status,headers,body=self.request(p,{"Accept-Encoding":"gzip, br"})
        self.assertEqual(status,200)
        self.assertEqual(headers["Content-Type"],"application/wasm")
        self.assertEqual(headers["Content-Encoding"],"gzip")
        self.assertEqual(headers["Vary"],"Accept-Encoding")
        self.assertEqual(len(body),self.representations[p].encoded_bytes)
        self.assertEqual(gzip.decompress(body),(self.stage/p.lstrip("/")).read_bytes())
        status,h,b=self.request(p,{"Accept-Encoding":"gzip","If-None-Match":headers["ETag"]})
        self.assertEqual(status,304);self.assertEqual(b,b"")
        self.assertEqual(self.request(p,{"Accept-Encoding":"gzip;q=0"})[0],406)
        self.marker("cold-start")
        rows=self.server.snapshot()
        self.assertEqual(rows[0]["bodyBytes"],len(body))
        self.assertGreater(rows[0]["responseHeaderBytes"],0)
        self.assertEqual(rows[1]["bodyBytes"],0)
    def sample(self,revalidate=False):
        for m in MARKERS:
            self.marker(m)
            if m=="cold-start":
                for n in ASSETS:self.assertEqual(self.request("/dist/"+n,{"Accept-Encoding":"gzip"})[0],200)
            if m=="cached-start" and revalidate:
                for n in ASSETS:
                    p="/dist/"+n
                    self.assertEqual(self.request(p,{"Accept-Encoding":"gzip","If-None-Match":self.representations[p].etag})[0],304)
        # HTTP body receive can precede the thread's finally, so wait for end marker.
        import time
        for _ in range(100):
            if any(r["path"].endswith("phase=cached-end") for r in self.server.snapshot()):break
            time.sleep(.01)
        return self.server.snapshot()
    def test_cold_and_cached_accounting(self):
        rows=self.sample()
        summary=summarize(rows,"candidate",self.representations)
        self.assertEqual(summary["cold"]["coreRequests"],3)
        self.assertEqual(summary["cold"]["coreBodyBytes"],sum(self.representations["/dist/"+n].encoded_bytes for n in ASSETS))
        self.assertEqual(summary["cached"]["observedCacheOutcome"],"no-core-requests")
        self.assertEqual(summary["cached"]["coreBodyBytes"],0)
        bad=[dict(x) for x in rows]
        next(x for x in bad if x["path"]=="/dist/lilypond.wasm")["bodyBytes"]-=1
        with self.assertRaisesRegex(ValueError,"Invalid measured asset response"):summarize(bad,"candidate",self.representations)
    def test_revalidation_is_not_no_request_cache_hit(self):
        summary=summarize(self.sample(revalidate=True),"candidate",self.representations)
        self.assertEqual(summary["cached"]["observedCacheOutcome"],"revalidation-only")
        self.assertEqual(summary["cached"]["coreRequests"],3)
        self.assertGreater(summary["cached"]["coreResponseHeaderBytes"],0)
        self.assertEqual(summary["cached"]["coreBodyBytes"],0)

if __name__=="__main__":
    unittest.main()
