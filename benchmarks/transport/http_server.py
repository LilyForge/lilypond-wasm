"""Loopback-only static benchmark server with exact HTTP response accounting.

Counts application bytes successfully written to the socket, not TCP/TLS overhead.
No compiler or dynamic content endpoint. Encoded representations are precomputed
from the exact staged assets; the browser transparently decodes them.
"""
import gzip
import hashlib
import threading
import subprocess
from dataclasses import dataclass
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

ENGINES = {"candidate": "/dist/", "reference": "/reference/dist/"}
ASSETS = ("lilypond.mjs", "lilypond.wasm", "runtime.data.bin")
MARKER = "/phase-marker.txt"

@dataclass(frozen=True)
class Representation:
    file: Path
    raw_bytes: int
    encoded_bytes: int
    sha256: str
    encoding: str
    etag: str

def prepare(stage, cache, encoding):
    if encoding not in ("raw", "gzip", "br"):
        raise ValueError("Invalid content encoding")
    result = {}
    for prefix in ENGINES.values():
        for name in ASSETS:
            url = prefix + name
            original = stage / url.lstrip("/")
            data = original.read_bytes()
            if not data:
                raise ValueError(f"Empty engine asset: {url}")
            if encoding == "raw":
                encoded, path = data, original
            else:
                path = cache / url.lstrip("/")
                path.parent.mkdir(parents=True, exist_ok=True)
                encoded = (gzip.compress(data, compresslevel=9, mtime=0) if encoding == "gzip"
                           else subprocess.check_output(["brotli", "-q", "11", "-c", str(original)]))
                path.write_bytes(encoded)
            result[url] = Representation(path, len(data), len(encoded), hashlib.sha256(data).hexdigest(),
                                         encoding, '"' + hashlib.sha256(encoded).hexdigest() + '"')
    return result

def accepts_encoding(header, encoding):
    for item in header.lower().split(","):
        token, *params = item.strip().split(";")
        if token.strip() != encoding:
            continue
        quality = next((p.strip()[2:] for p in params if p.strip().startswith("q=")), "1")
        try:
            return 0 < float(quality) <= 1
        except ValueError:
            return False
    return False

class Server(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, address, handler, representations):
        super().__init__(address, handler)
        self.representations = representations
        self.records, self.sequence, self.lock = [], 0, threading.Lock()

    def begin(self):
        with self.lock:
            self.sequence += 1
            return self.sequence

    def finish(self, row):
        with self.lock:
            self.records.append(row)

    def snapshot(self):
        with self.lock:
            return sorted(self.records, key=lambda x:x["sequence"])

class Handler(SimpleHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".wasm": "application/wasm", ".mjs": "text/javascript", ".bin": "application/octet-stream"}

    def log_message(self, *_):
        pass

    def _record(self, method, action):
        self.row = {"sequence": self.server.begin(), "method":method, "path":self.path,
                    "status":None, "responseHeaderBytes":0, "bodyBytes":0,
                    "contentLength":None, "contentEncoding":"identity", "complete":False}
        try:
            action()
            self.row["complete"] = True
        finally:
            self.server.finish(self.row)

    def do_GET(self):
        self._record("GET", super().do_GET)

    def do_HEAD(self):
        self._record("HEAD", super().do_HEAD)

    def send_response(self, code, message=None):
        self.row["status"] = code
        super().send_response(code, message)

    def send_header(self, keyword, value):
        if keyword.lower()=="content-length":
            self.row["contentLength"] = int(value)
        if keyword.lower()=="content-encoding":
            self.row["contentEncoding"] = value
        super().send_header(keyword, value)

    def end_headers(self):
        marker = urlsplit(self.path).path == MARKER
        self.send_header("Cache-Control", "no-store" if marker else "public, max-age=3600")
        # Header buffer is exact status line + headers + final CRLF. Count only
        # after a successful write. HTTP error bodies are not copied by copyfile
        # and are deliberately excluded from successful static transfer totals.
        size = sum(map(len, self._headers_buffer)) + 2
        super().end_headers()
        self.row["responseHeaderBytes"] = size

    def send_head(self):
        request = urlsplit(self.path).path
        representation = self.server.representations.get(request)
        if representation is None:
            return super().send_head()
        enc = representation.encoding
        if enc != "raw" and not accepts_encoding(self.headers.get("Accept-Encoding", ""), enc):
            self.send_error(406, "Requested benchmark encoding not accepted")
            return None
        unchanged = self.headers.get("If-None-Match") == representation.etag
        self.send_response(304 if unchanged else 200)
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("ETag", representation.etag)
        if enc != "raw":
            self.send_header("Content-Encoding", enc)
        if unchanged:
            self.end_headers()
            return None
        self.send_header("Content-Type", self.guess_type(request))
        self.send_header("Content-Length", str(representation.encoded_bytes))
        self.end_headers()
        return representation.file.open("rb")

    def copyfile(self, source, outputfile):
        while chunk := source.read(64 * 1024):
            outputfile.write(chunk)
            self.row["bodyBytes"] += len(chunk)
