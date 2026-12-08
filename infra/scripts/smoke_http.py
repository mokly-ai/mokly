"""HTTPS transport of the post-rollout smoke checks."""

from dataclasses import dataclass
import socket
import ssl
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, Request, build_opener


USER_AGENT = "mkc-smoke"


class PagesTlsError(Exception):
    """A Pages alias is still completing its first TLS certificate setup."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


@dataclass(frozen=True)
class Response:
    status: int
    headers: dict
    body: bytes


class HttpClient:
    def get(self, url, origin=None):
        headers = {"User-Agent": USER_AGENT}
        if origin:
            headers["Origin"] = origin
        return self.request(Request(url, headers=headers))

    def options(self, url, origin):
        return self.request(Request(url, method="OPTIONS", headers={
            "User-Agent": USER_AGENT, "Origin": origin,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        }))

    def request(self, request):
        try:
            response = build_opener(NoRedirect()).open(request, timeout=10)
        except HTTPError as error:
            response = error
        with response:
            return Response(response.status, {k.lower(): v for k, v in response.headers.items()},
                            response.read(2 * 1024 * 1024))

    def post(self, url, body, headers):
        request_headers = dict(headers)
        request_headers["User-Agent"] = USER_AGENT
        return self.request(Request(url, data=body, headers=request_headers, method="POST"))

    def resolve(self, host):
        socket.getaddrinfo(host, 443, type=socket.SOCK_STREAM)


def tls_failure(error):
    reason = getattr(error, "reason", error)
    text = str(reason).lower()
    return (isinstance(error, ssl.SSLError) or isinstance(reason, ssl.SSLError)
            or "ssl" in text or "tls" in text or "handshake" in text)


def pages_get(client, url):
    try:
        return client.get(url)
    except (OSError, URLError) as error:
        if tls_failure(error):
            raise PagesTlsError("Pages alias TLS handshake failed") from error
        raise
