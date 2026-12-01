#!/usr/bin/env python3
"""Local preview with the motion tuning panel (python3 stdlib only, not a build step).

    python3 tools/preview.py [port]      # default 8000 -> http://localhost:8000/

Serves the repository exactly like `python3 -m http.server`, except that every HTML page gets
`<script type="module" src="/tools/motion-panel.js">` added before </body> on the way out.
Nothing on disk changes and no page references the panel, so GitHub Pages never loads it.
The panel writes the `--m-*` entrance tokens from assets/style.css live; Copy tokens gives
the values back as CSS for :root.
"""
import http.server
import io
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TAG = b'<script type="module" src="/tools/motion-panel.js"></script>'


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_head(self):
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            if not self.path.split("?", 1)[0].endswith("/"):
                return super().send_head()  # the usual redirect to the trailing slash
            path = os.path.join(path, "index.html")
        if not path.endswith(".html") or not os.path.isfile(path):
            return super().send_head()
        with open(path, "rb") as f:
            body = f.read()
        body = body.replace(b"</body>", TAG + b"\n</body>", 1)
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        return io.BytesIO(body)


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    print(f"Preview with motion panel: http://localhost:{port}/")
    http.server.ThreadingHTTPServer(("", port), Handler).serve_forever()
