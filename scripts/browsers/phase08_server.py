"""Phase 08 static server for the Playwright driver, controlled on stdin.

Same handler as scripts/phase08/browser_test.py (request log with Service-Worker and
Sec-Fetch-Dest headers; blocked mode drops the connection). Commands, one per line:
block, unblock, requests (prints one JSON line), quit. Prints the port first.
"""
import functools, json, sys, threading
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'phase08'))
from browser_test import ServerHandler  # noqa: E402


def main():
    root = Path(sys.argv[1]).resolve()
    server = ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(ServerHandler, directory=str(root)))
    server.requests = []; server.request_details = []; server.blocked_requests = []; server.blocked = False
    threading.Thread(target=server.serve_forever, daemon=True).start()
    print(server.server_port, flush=True)
    for line in sys.stdin:
        cmd = line.strip()
        if cmd == 'block': server.blocked = True
        elif cmd == 'unblock': server.blocked = False
        elif cmd == 'requests':
            print(json.dumps({'requests': server.requests, 'blockedRequests': server.blocked_requests,
                              'requestDetails': server.request_details}), flush=True); continue
        elif cmd == 'quit': break
        print('ok', flush=True)
    server.shutdown()


if __name__ == '__main__':
    main()
