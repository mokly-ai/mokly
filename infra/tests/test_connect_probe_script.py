"""The connect probe's in-pod script gets the outcome that the probe reads from each kind of peer."""

from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import os
import socket
import subprocess
import threading
import unittest

from support import load

probe = load("connect-probe")
# A run that must end on its own, with an answer or a refusal, gets the 10 seconds that a test
# allows. The silent peer test expects its timeout to expire, so that timeout stays short. No
# test measures elapsed time.
GUARD_SECONDS = 10
EXPIRY_SECONDS = 1
# How often the HTTP peer checks for shutdown; the 0.5 s default slows the test.
SHUTDOWN_POLL_SECONDS = 0.05


def run_script(port, seconds):
    """Run the probe's script as a pod does: timeout N bash -c SCRIPT connect-probe ADDRESS PORT."""
    # A clean environment keeps a developer's BASH_ENV and locale out of the run.
    return subprocess.run(["timeout", str(seconds), "bash", "-c", probe.SCRIPT, "connect-probe",
                           "127.0.0.1", str(port)],
                          capture_output=True, text=True, errors="replace", check=False,
                          env={"PATH": os.environ.get("PATH", os.defpath)})


def first_line(stdout):
    return stdout.split("\n", 1)[0].removesuffix("\r")


def answering_peer(test):
    """Start an HTTP/1.1 server that answers 421; return its port and the requests it records."""
    requests = []

    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def do_GET(self):
            requests.append((self.command, self.path, self.request_version,
                             self.headers.get_all("Host"), self.headers.get_all("Connection")))
            self.send_response(421, "Misdirected Request")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, *_):
            pass

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    thread = threading.Thread(target=server.serve_forever,
                              kwargs={"poll_interval": SHUTDOWN_POLL_SECONDS}, daemon=True)
    thread.start()
    test.addCleanup(server.server_close)
    test.addCleanup(thread.join)
    test.addCleanup(server.shutdown)
    return server.server_address[1], requests


class ConnectProbeScriptTests(unittest.TestCase):
    def test_a_421_answer_to_a_complete_request_exits_0_with_its_status_line(self):
        port, requests = answering_peer(self)
        result = run_script(port, GUARD_SECONDS)
        # http.server answers only after the blank line that ends the header block, so the
        # status line also shows that the script sent a complete request.
        self.assertEqual((result.returncode, first_line(result.stdout)),
                         (0, "HTTP/1.1 421 Misdirected Request"), result.stderr)
        self.assertEqual(requests, [("GET", "/links/00000000-0000-0000-0000-000000000000/screen/",
                                     "HTTP/1.1", ["api"], ["close"])])

    def test_a_closed_port_exits_neither_0_nor_124_with_no_output(self):
        with socket.socket() as reserved:
            # A bound socket that does not listen refuses each connection, and it keeps the
            # port from other processes during the run.
            reserved.bind(("127.0.0.1", 0))
            result = run_script(reserved.getsockname()[1], GUARD_SECONDS)
        self.assertNotIn(result.returncode, (0, 124), result.stderr)
        self.assertEqual(result.stdout, "")

    def test_a_silent_peer_exits_124_with_no_output_when_the_timeout_expires(self):
        with socket.socket() as peer:
            # The kernel accepts each connection to a listening socket, and this peer never answers.
            peer.bind(("127.0.0.1", 0))
            peer.listen()
            result = run_script(peer.getsockname()[1], EXPIRY_SECONDS)
        self.assertEqual((result.returncode, result.stdout), (124, ""), result.stderr)
