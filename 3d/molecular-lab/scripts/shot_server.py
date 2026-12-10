# -*- coding: utf-8 -*-
"""本地收图小服务：接收浏览器 POST 的图片二进制并落盘，用于渲染结果验证。

用法：python scripts/shot_server.py [port] [outdir]
接口：POST /shot?name=xxx.jpg
"""
import os
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8766
OUTDIR = sys.argv[2] if len(sys.argv) > 2 else os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "shots"
)
os.makedirs(OUTDIR, exist_ok=True)


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        if parsed.path != "/shot":
            self.send_response(404)
            self.end_headers()
            return
        qs = urllib.parse.parse_qs(parsed.query)
        name = os.path.basename((qs.get("name") or ["shot.jpg"])[0]) or "shot.jpg"
        length = int(self.headers.get("Content-Length", 0))
        body = self.rfile.read(length)
        path = os.path.join(OUTDIR, name)
        with open(path, "wb") as fh:
            fh.write(body)
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "text/plain")
        self.end_headers()
        self.wfile.write(f"{path} {len(body)}".encode())

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    print(f"shot server on http://127.0.0.1:{PORT}/shot  -> {OUTDIR}")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
