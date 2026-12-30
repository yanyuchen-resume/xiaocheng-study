"""Serve the production build and two opt-in vendor routes on loopback."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from http.client import HTTPSConnection, HTTPException
import json
import re
import webbrowser
import sys

root = Path(__file__).resolve().with_name("dist")
if not (root / "sw.js").is_file():
    raise SystemExit("未找到 dist，请运行 npm run build 或解压完整试用包。")


class Static(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".webmanifest": "application/manifest+json"}

    # This private launcher accepts only same-origin JSON from its own page.
    # Upstream hosts and paths are fixed. No redirect, cookies, logs or retries.
    targets = {
        "/_study/zhipu": ("open.bigmodel.cn", "/api/paas/v4/chat/completions"),
        "/_study/silicon": ("api.siliconflow.cn", "/v1/chat/completions"),
    }

    def do_HEAD(self):
        if self.path != "/_study":
            return super().do_HEAD()
        self.send_response(204)
        self.send_header("X-Study-Local", "1")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()

    def reject(self, code):
        self.send_response(code)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_POST(self):
        self.close_connection = True
        target = self.targets.get(self.path)
        if (not target or self.headers.get("Host") != "127.0.0.1:4173"
                or self.headers.get("Origin") != "http://127.0.0.1:4173"
                or self.headers.get("Content-Type") != "application/json"
                or "Transfer-Encoding" in self.headers):
            return self.reject(403)
        auth = self.headers.get("Authorization", "")
        if not re.fullmatch(r"Bearer [!-~]{1,4096}", auth):
            return self.reject(401)
        try:
            length = int(self.headers.get("Content-Length", "0"))
        except ValueError:
            return self.reject(400)
        if not 0 < length <= 1024 * 1024:
            return self.reject(413)
        host, path = target
        conn = HTTPSConnection(host, timeout=60)
        started = False
        try:
            self.connection.settimeout(60)
            body = self.rfile.read(length)
            if len(body) != length:
                return self.reject(400)
            conn.request("POST", path, body, {"Content-Type": "application/json",
                                               "Authorization": auth})
            with conn.getresponse() as result:
                if result.status != 200:
                    code = result.status if 400 <= result.status < 600 else 502
                    # Classify known billing/model failures without forwarding the error text.
                    if code in (400, 403, 429):
                        try:
                            error = json.loads(result.read(8192)).get("error", {})
                            tag = str(error.get("code", ""))
                            if tag in ("1113", "insufficient_quota", "insufficient_balance"):
                                code = 402
                            elif tag in ("1211", "1212", "model_not_found"):
                                code = 404
                        except (ValueError, AttributeError, RecursionError):
                            pass
                    return self.reject(code)
                stream = result.getheader("Content-Type", "").startswith("text/event-stream")
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream" if stream else "application/json")
                self.send_header("Cache-Control", "no-store")
                self.send_header("X-Content-Type-Options", "nosniff")
                self.end_headers()
                started = True
                while True:
                    chunk = result.read1(16384)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
        except (OSError, HTTPException):
            if not started:
                self.reject(502)
        finally:
            conn.close()

    def list_directory(self, path):
        self.send_error(404)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    url = "http://127.0.0.1:4173/"
    try:
        server = ThreadingHTTPServer(("127.0.0.1", 4173), partial(Static, directory=str(root)))
    except OSError:
        raise SystemExit("无法使用本机端口 4173，请先检查是否有其他程序正在使用。")
    print("小城 Study 2.0    " + url + "    Ctrl+C 退出", flush=True)
    with server:
        if "--no-open" not in sys.argv:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
