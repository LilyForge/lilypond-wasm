"""Local static server: no execution endpoint, explicit Wasm MIME."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import argparse, functools
class Handler(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.wasm':'application/wasm','.mjs':'text/javascript','.bin':'application/octet-stream'}
    def end_headers(self):
        self.send_header('Cache-Control','public, max-age=3600' if getattr(self.server, 'allow_cache', False) else 'no-store')
        super().end_headers()
if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__);p.add_argument('directory',type=Path);p.add_argument('--port',type=int,default=8000);p.add_argument('--cache',action='store_true');a=p.parse_args()
    if not (a.directory/'browser.html').is_file(): raise SystemExit('browser smoke assets missing')
    with ThreadingHTTPServer(('127.0.0.1',a.port),functools.partial(Handler,directory=str(a.directory))) as server:
        server.allow_cache=a.cache
        server.serve_forever()
