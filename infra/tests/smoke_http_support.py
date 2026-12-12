"""HTTP integration fixtures exercise the real client and each rollout failure."""

import base64
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
import threading
import unittest

from support import load

smoke = load("smoke")
# How often a double checks for shutdown; the 0.5 s default slows each test.
SHUTDOWN_POLL_SECONDS = 0.05
REVISION = "a" * 40
APP = "https://br-main.preview.example.invalid"
API = "https://br-main.preview.api.example.invalid"
DOMAIN = "catalogue.example.invalid"
DESKTOP = smoke.smoke_admission.DESKTOP_ORIGIN
CSP = ("default-src 'none'; script-src 'self' 'unsafe-inline'; "
       "style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; "
       "connect-src 'self'; media-src 'self'; frame-src 'self'; object-src 'none'; "
       "base-uri 'none'; form-action 'none'; frame-ancestors 'self' " + APP)
EXCHANGE_FIELDS = {"code", "linkVersion", "moklyVersion", "platform", "machineLabel",
                   "checkoutId", "repository", "configPath", "branch", "headSha"}
SEMVER = (r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)"
          r"(?:-(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*)"
          r"(?:\.(?:0|[1-9][0-9]*|[0-9]*[A-Za-z-][0-9A-Za-z-]*))*)?"
          r"(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?")


def error_answer(status, reason):
    """Return a double answer with the API error envelope."""
    return [status, {"Content-Type": "application/json"},
            json.dumps({"error": {"reason": reason}}).encode()]


def matches(pattern, value):
    return isinstance(value, str) and re.fullmatch(pattern, value) is not None


def valid_exchange(content_type, body):
    """Check the field set and simple field grammars; the real API checks the full grammar in the running-API smoke."""
    try:
        data = json.loads(body)
    except ValueError:
        return False
    if (content_type.split(";")[0].strip() != "application/json" or
            not isinstance(data, dict) or set(data) != EXCHANGE_FIELDS):
        return False
    version, label, repository = data["moklyVersion"], data["machineLabel"], data["repository"]
    return (matches(r"[A-Za-z0-9_-]{1,256}", data["code"]) and
            type(data["linkVersion"]) is int and data["linkVersion"] == 1 and
            matches(SEMVER, version) and len(version.encode()) <= 255 and
            data["platform"] in ("linux", "macos") and
            matches(r"[^\x00-\x1f\x7f-\x9f]+", label) and len(label.encode()) <= 100 and
            matches(r"[0-9a-f]{16}", data["checkoutId"]) and
            isinstance(repository, dict) and set(repository) == {"host", "owner", "name"} and
            all(matches(r"(?s).+", value) for value in repository.values()) and
            matches(r"(?s).+", data["configPath"]) and
            (data["branch"] is None or isinstance(data["branch"], str)) and
            matches(r"[0-9a-f]{40}|[0-9a-f]{64}", data["headSha"]))


def valid_upgrade(version, headers):
    """Apply the API's handshake checks, so only a WebSocket upgrade reaches the token check."""
    def tokens(name):
        return {token.strip().lower() for value in headers.get_all(name, [])
                for token in value.split(",")}

    def single(name):
        values = headers.get_all(name, [])
        return values[0] if len(values) == 1 else ""

    try:
        key = base64.b64decode(single("Sec-WebSocket-Key"), validate=True)
    except ValueError:
        key = b""
    scheme, _, token = single("Authorization").partition(" ")
    return (version == "HTTP/1.1" and "websocket" in tokens("Upgrade") and
            "upgrade" in tokens("Connection") and single("Sec-WebSocket-Version") == "13" and
            len(key) == 16 and scheme.lower() == "bearer" and
            matches(r"[A-Za-z0-9._~+/-]+", token.lstrip(" ").rstrip("=")))


class SmokeTransport(unittest.TestCase):
    def setUp(self):
        self.allowed_origins = {APP, DESKTOP}
        self.credentialed_origins = {"/v1/health": {APP}, "/": {APP, DESKTOP}}
        self.preflight_headers = {
            "/v1/health": {
                "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE",
                "Access-Control-Allow-Headers": "authorization,content-type,x-csrf-token,x-request-id",
            },
            "/": {
                "Access-Control-Allow-Methods": "GET,HEAD,POST",
                "Access-Control-Allow-Headers": "content-type,x-request-id",
            },
        }
        self.responses = {
            "/v1/health": [200, {"Content-Type": "application/json", "Cache-Control": "no-store",
                "Access-Control-Allow-Origin": APP, "Access-Control-Allow-Credentials": "true",
                "Vary": "Origin"},
                json.dumps({"status": "ok", "version": "0.1.0", "revision": REVISION, "migrations": "current"}).encode()],
            "/sign-in": [200, {"Content-Type": "text/html", "X-Robots-Tag": "noindex"},
                b'<!doctype html><html><script src="/_expo/static/js/web/entry-abcdef1234567890.js"></script></html>'],
            "/_expo/static/js/web/entry-abcdef1234567890.js": [200, {
                "Content-Type": "text/javascript", "Cache-Control": "public, max-age=31536000, immutable"},
                b"console.log('app')"],
            "/preview-root-app": [200, {"Content-Type": "text/html", "Cache-Control": "no-cache",
                "X-Robots-Tag": "noindex"},
                b'<!doctype html><html><script src="/_expo/static/js/web/entry-abcdef1234567890.js"></script></html>'],
            "/docs/": [200, {"Content-Type": "text/html"},
                b"<!doctype html><html>site documentation</html>"],
            "/": [404, {"Content-Type": "text/plain", "Cache-Control": "no-store",
                "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": APP,
                "Access-Control-Allow-Credentials": "true", "Vary": "Origin, Cookie, Accept-Encoding",
                "Content-Security-Policy": CSP + " " + DESKTOP}, b"Not found"],
        }
        self.billing_responses = {
            "unsigned": [400, {"Content-Type": "application/json"},
                         json.dumps({"error": {"reason": "validation-failed"}}).encode()],
            "forged": [401, {"Content-Type": "application/json"},
                       json.dumps({"error": {"reason": "webhook-signature-invalid"}}).encode()],
        }
        # The answer to a valid exchange body, and the answers to valid upgrades in order.
        self.exchange_answer = error_answer(400, "connect-code-invalid")
        self.upgrade_answers = [error_answer(401, "connect-token-invalid")]
        self.requests = []
        owner = self

        class Handler(BaseHTTPRequestHandler):
            def do_GET(self):
                if self.path == "/v1/connect/link":
                    self.record()
                    valid = valid_upgrade(self.request_version, self.headers)
                    self.send(*(owner.upgrade_answer() if valid else error_answer(400, "validation-failed")))
                    return
                self.respond(False)

            def do_OPTIONS(self):
                self.respond(True)

            def record(self):
                owner.requests.append((self.path, {k.lower(): v for k, v in self.headers.items()}))

            def send(self, status, headers, body):
                self.send_response(status)
                for key, value in headers.items():
                    self.send_header(key, value)
                self.end_headers()
                self.wfile.write(body)

            def respond(self, preflight):
                self.record()
                status, headers, body = owner.responses[self.path]
                headers = dict(headers)
                origin = self.headers.get("Origin")
                if origin != APP:
                    headers.pop("Access-Control-Allow-Origin", None)
                    if origin in owner.allowed_origins:
                        headers["Access-Control-Allow-Origin"] = origin
                if origin not in owner.credentialed_origins.get(self.path, ()):
                    headers.pop("Access-Control-Allow-Credentials", None)
                if preflight:
                    headers.update(owner.preflight_headers[self.path])
                self.send(200 if preflight else status, headers, body)

            def do_POST(self):
                self.record()
                length = int(self.headers.get("Content-Length", "0"))
                body = self.rfile.read(length)
                if self.path == "/v1/connect/exchange":
                    valid = valid_exchange(self.headers.get("Content-Type", ""), body)
                    self.send(*(owner.exchange_answer if valid else error_answer(400, "validation-failed")))
                    return
                if self.path != "/v1/billing/webhooks":
                    self.send_error(404)
                    return
                key = "forged" if self.headers.get("Stripe-Signature") else "unsigned"
                self.send(*owner.billing_responses[key])

            def log_message(self, *_):
                pass

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.thread = threading.Thread(
            target=self.server.serve_forever,
            kwargs={"poll_interval": SHUTDOWN_POLL_SECONDS},
            daemon=True,
        )
        self.thread.start()
        port = self.server.server_address[1]

        class LocalTransport(smoke.HttpClient):
            def get(self, url, origin=None):
                parsed = smoke.urlsplit(url)
                path = ("/preview-root-app" if parsed.hostname == smoke.urlsplit(APP).hostname
                        and parsed.path == "/" else parsed.path)
                return super().get(f"http://127.0.0.1:{port}" + path, origin)

            def options(self, url, origin, requested_headers="content-type"):
                path = smoke.urlsplit(url).path
                return super().options(f"http://127.0.0.1:{port}" + path, origin, requested_headers)

            def resolve(self, _):
                return super().resolve("localhost")

            def post(self, url, body, headers):
                path = smoke.urlsplit(url).path
                return super().post(f"http://127.0.0.1:{port}" + path, body, headers)

            def upgrade(self, url, token):
                path = smoke.urlsplit(url).path
                return super().upgrade(f"http://127.0.0.1:{port}" + path, token)

        self.client = LocalTransport()

    def tearDown(self):
        self.server.shutdown()
        self.server.server_close()
        self.thread.join()

    def upgrade_answer(self):
        """Return the next queued upgrade answer; the last one repeats."""
        return self.upgrade_answers.pop(0) if len(self.upgrade_answers) > 1 else self.upgrade_answers[0]

    def check(self, enabled=True):
        results = []
        smoke.checks(self.client, APP, API, DOMAIN, REVISION, True, enabled, results)
        return results
