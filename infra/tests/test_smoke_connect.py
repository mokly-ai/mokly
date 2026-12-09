"""The smoke reaches the connect exchange and the link upgrade without a link."""

from contextlib import redirect_stderr, redirect_stdout
import io
import json
import os
from pathlib import Path
import tempfile
from unittest.mock import patch

from smoke_http_support import API, APP, DOMAIN, REVISION, SmokeTransport, error_answer, smoke

NOT_FOUND = [404, {"Content-Type": "text/html"}, b"<html><body>Not Found</body></html>"]


class ConnectSmokeTests(SmokeTransport):
    def test_both_connect_checks_pass_with_a_valid_body_and_a_websocket_upgrade(self):
        results = self.check()
        self.assertIn({"check": "connect-exchange", "passed": True}, results)
        self.assertIn({"check": "connect-link-upgrade", "passed": True}, results)

    def test_every_other_exchange_answer_fails_with_its_status_and_reason(self):
        for answer, received in (
            (NOT_FOUND, "404 with no valid error reason"),
            (error_answer(400, "validation-failed"), "400 validation-failed"),
            (error_answer(429, "rate-limited"), "429 rate-limited"),
            ([200, {"Content-Type": "application/json"}, b'{"linkToken": "token"}'],
             "200 with no valid error reason"),
            (error_answer(502, "Upstream page: <html>bad gateway</html>"),
             "502 with no valid error reason"),
        ):
            with self.subTest(received=received):
                self.exchange_answer = answer
                with self.assertRaisesRegex(
                        ValueError, "expected 400 connect-code-invalid, received " + received + "$"):
                    self.check()

    def test_an_unavailable_replica_fails_the_attempt_so_that_the_smoke_retries(self):
        self.upgrade_answers = [error_answer(503, "unavailable")]
        with self.assertRaisesRegex(ValueError, "503 unavailable.*link cap or stopping.*smoke retries"):
            self.check()

    def test_every_other_upgrade_answer_fails_with_its_status_and_reason(self):
        for answer, received in (
            (error_answer(400, "validation-failed"), "400 validation-failed"),
            (NOT_FOUND, "404 with no valid error reason"),
            (error_answer(401, "unauthenticated"), "401 unauthenticated"),
            ([101, {"Upgrade": "websocket", "Connection": "Upgrade",
                    "Sec-WebSocket-Accept": "s3pPLMBiTxaQ9kYGzzhZRbK+xOo="}, b""],
             "101 with no valid error reason"),
        ):
            with self.subTest(received=received):
                self.upgrade_answers = [answer]
                with self.assertRaisesRegex(
                        ValueError, "expected 401 connect-token-invalid, received " + received + "$"):
                    self.check()

    def test_the_smoke_retries_an_unavailable_upgrade_until_the_token_check_answers(self):
        self.upgrade_answers = [error_answer(503, "unavailable"),
                                error_answer(401, "connect-token-invalid")]
        clock = [0]

        def sleep(seconds):
            clock[0] += seconds

        with tempfile.TemporaryDirectory() as temporary:
            report = Path(temporary) / "smoke.json"
            environment = {
                "MKC_APP_ORIGIN": APP, "MKC_API_ORIGIN": API, "MKC_CATALOGUE_DOMAIN": DOMAIN,
                "MKC_REVISION": REVISION, "MKC_DESKTOP_CLIENT": "true",
                "MKC_SMOKE_REPORT": str(report),
            }
            with patch.dict(os.environ, environment, clear=True), \
                    patch.object(smoke, "HttpClient", return_value=self.client), \
                    patch.object(smoke.time, "monotonic", side_effect=lambda: clock[0]), \
                    patch.object(smoke.time, "sleep", side_effect=sleep), \
                    redirect_stderr(io.StringIO()), redirect_stdout(io.StringIO()):
                result = smoke.main()
            data = json.loads(report.read_text())
        self.assertEqual(result, 0)
        self.assertEqual(data["attempt"], 2)
        self.assertIn({"check": "connect-exchange", "passed": True}, data["checks"])
        self.assertIn({"check": "connect-link-upgrade", "passed": True}, data["checks"])
