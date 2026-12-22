"""Static server for device validation. Serves one staged directory, optionally over TLS.

  server.py ROOT --port 8750 [--host 127.0.0.1] [--cert C --key K] [--control FILE] [--log FILE]

--control: JSON file re-read per request. {"cut": ["dist/lilypond.wasm"]} sends half of the
body and drops the connection (interrupted download); {"delayMs": 0} slows every response.
No upload endpoint exists: results leave a device only through its own export or driver.
"""
import argparse
import json
import ssl
import time
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

TYPES = {'.mjs': 'text/javascript', '.js': 'text/javascript', '.wasm': 'application/wasm',
         '.bin': 'application/octet-stream', '.json': 'application/json', '.html': 'text/html',
         '.webmanifest': 'application/manifest+json', '.png': 'image/png',
         '.crt': 'application/x-x509-ca-cert'}


class Handler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, **TYPES}
    control = None
    log = None

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Content-Type-Options', 'nosniff')
        super().end_headers()

    def rules(self):
        try:
            return json.loads(self.control.read_text()) if self.control else {}
        except (OSError, ValueError):
            return {}

    def do_GET(self):
        rules = self.rules()
        path = self.path.split('?')[0].lstrip('/')
        if rules.get('delayMs'):
            time.sleep(rules['delayMs'] / 1000)
        if path in rules.get('cut', []):
            data = Path(self.translate_path(self.path)).read_bytes()
            self.send_response(200)
            self.send_header('Content-Type', self.guess_type(path))
            self.send_header('Content-Length', str(len(data)))
            self.end_headers()
            self.wfile.write(data[:len(data) // 2])
            self.close_connection = True
            return
        super().do_GET()

    def log_message(self, fmt, *args):
        if self.log:
            with self.log.open('a') as out:
                out.write(json.dumps({'t': time.time(), 'client': self.client_address[0],
                                      'line': fmt % args}) + '\n')


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('root', type=Path)
    p.add_argument('--port', type=int, default=8750)
    p.add_argument('--host', default='127.0.0.1')
    p.add_argument('--cert')
    p.add_argument('--key')
    p.add_argument('--control', type=Path)
    p.add_argument('--log', type=Path)
    a = p.parse_args()
    Handler.control, Handler.log = a.control, a.log
    server = ThreadingHTTPServer((a.host, a.port), partial(Handler, directory=str(a.root)))
    if a.cert:
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(a.cert, a.key)
        server.socket = context.wrap_socket(server.socket, server_side=True)
    print(f'Serving {a.root} on {"https" if a.cert else "http"}://{a.host}:{a.port}/', flush=True)
    server.serve_forever()
