"""Serve only the production directory on a stable loopback origin."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import webbrowser
import sys

root = Path(__file__).resolve().with_name("dist")
if not (root / "sw.js").is_file():
    raise SystemExit("未找到 dist，请运行 npm run build 或解压完整试用包。")


class Static(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map,
                      ".mjs": "text/javascript", ".webmanifest": "application/manifest+json"}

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
