"""Desktop preview of Lakbay's web-based screens, without Android tools.

Serves the real Ride Summary assets (android/app/src/main/assets/ride) and the Philippine traffic and
weather page (res/raw/philippine_conditions.html). For Ride Summary it adds bridge.js, a stand-in for
RideSummaryActivity's `Ride` JavaScript interface, before the page's own scripts. The app files are
served unchanged otherwise, including their Content-Security-Policy.

Run:  python tools/ride_preview/server.py [port]      (default 8765)
Open: http://localhost:8765/ride/index.html            light theme
      http://localhost:8765/ride/index.html?theme=dark dark theme
      http://localhost:8765/conditions?lat=14.5995&lon=120.9842
      http://localhost:8765/viewer                     last saved/shared pictures
      http://localhost:8765/route-options?mode=motorcycle&theme=dark   routing options (car, motorcycle,
                                                       bicycle, walking), drawn from the app's layout files
"""
import http.server
import pathlib
import re
import sys
import urllib.parse

HERE = pathlib.Path(__file__).resolve().parent
REPO = HERE.parent.parent
RIDE = REPO / "android/app/src/main/assets/ride"
CONDITIONS = REPO / "android/app/src/main/res/raw/philippine_conditions.html"
OUT = HERE / "out"
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
         ".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".png": "image/png", ".txt": "text/plain"}


class Handler(http.server.BaseHTTPRequestHandler):
    def send(self, body, path, status=200):
        self.send_response(status)
        self.send_header("Content-Type", TYPES.get(pathlib.Path(path).suffix, "application/octet-stream"))
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        url = urllib.parse.urlsplit(self.path)
        path = url.path
        if path in ("/", "/ride", "/ride/"):
            self.send_response(302)
            self.send_header("Location", "/ride/index.html" + ("?" + url.query if url.query else ""))
            self.end_headers()
            return
        if path == "/route-options":
            import route_options
            q = urllib.parse.parse_qs(url.query)
            return self.send(route_options.render(q.get("theme", [""])[0] == "dark", q.get("mode", ["car"])[0]), "x.html")
        if path == "/conditions":
            return self.send(CONDITIONS.read_bytes(), "x.html")
        if path in ("/viewer", "/viewer.html"):
            return self.send((HERE / "viewer.html").read_bytes(), "x.html")
        if path == "/ride/bridge.js":
            return self.send((HERE / "bridge.js").read_bytes(), path)
        if path.startswith("/out/"):
            file = (OUT / path[5:]).resolve()
            if file.parent == OUT and file.is_file():
                return self.send(file.read_bytes(), path)
        if path.startswith("/ride/"):
            file = (RIDE / path[6:]).resolve()
            if RIDE in file.parents and file.is_file():
                body = file.read_bytes()
                if file.name == "index.html":
                    # Same-origin script, so the page's script-src 'self' policy allows it.
                    body = re.sub(rb"<head>", b'<head><script src="bridge.js"></script>', body, count=1)
                return self.send(body, path)
        self.send(b"Not found", "x.txt", 404)

    def do_POST(self):
        # The viewer page uploads exported pictures here so they can be inspected as files.
        url = urllib.parse.urlsplit(self.path)
        name = urllib.parse.parse_qs(url.query).get("name", [""])[0]
        if url.path != "/upload" or not re.fullmatch(r"[A-Za-z0-9_.-]+\.png", name):
            return self.send(b"Bad request", "x.txt", 400)
        length = int(self.headers.get("Content-Length") or 0)
        if not 0 < length <= 20_000_000:
            return self.send(b"Bad size", "x.txt", 413)
        OUT.mkdir(exist_ok=True)
        target = OUT / name
        if target.is_symlink():
            return self.send(b"Bad target", "x.txt", 400)
        target.write_bytes(self.rfile.read(length))
        self.send(b"saved", "x.txt")

    def log_message(self, fmt, *args):
        sys.stderr.write("%s\n" % (fmt % args))


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print(f"Lakbay preview on http://localhost:{port}/ride/index.html", flush=True)
    http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
