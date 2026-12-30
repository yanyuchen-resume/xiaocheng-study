"""Loopback integration fixture. All upstream calls terminate in memory."""
import io
import json
import sys
from functools import partial
from http.server import ThreadingHTTPServer
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import start


class MockUpstream(io.BytesIO):
    status = 200

    def __init__(self, host, timeout):
        self.host = host
        super().__init__(b'data: {"choices":[{"delta":{"content":"mock"}}],"usage":{"total_tokens":7}}\n\ndata: [DONE]\n\n')

    def request(self, method, path, body, headers):
        assert (self.host, path) in start.Static.targets.values()
        assert method == "POST"
        assert sorted(headers) == ["Authorization", "Content-Type"]
        assert headers["Authorization"] == "Bearer mock-local-test"
        payload = json.loads(body)
        assert payload["messages"] == [{"role": "user", "content": "Reply OK"}]
        assert payload["stream"] is True
        if payload["model"] == "redirect-fixture":
            self.status = 307
        elif payload["model"] == "billing-fixture":
            self.status = 429
            self.seek(0)
            self.truncate()
            self.write(b'{"error":{"code":"1113","message":"discard-this"}}')
            self.seek(0)

    def getresponse(self):
        return self

    def getheader(self, name, default):
        return "text/event-stream"


start.HTTPSConnection = MockUpstream
with ThreadingHTTPServer(("127.0.0.1", 4173), partial(start.Static, directory=str(start.root))) as server:
    server.serve_forever()
