"""Connect exchange and link upgrade checks that end at each route's refusal."""

import json
import re


# The API issues codes of 22 characters and link tokens of 43. These values have
# other lengths, so they never name a real code or link: the checks create no
# link and close none.
CODE = "mkc-smoke-unknown-connect-code"
LINK_TOKEN = "mkc-smoke-unknown-link-token"
# Every field passes the exchange grammar, so the API reaches its code check.
EXCHANGE_BODY = json.dumps({
    "code": CODE, "linkVersion": 1, "moklyVersion": "0.0.0", "platform": "linux",
    "machineLabel": "mkc-smoke", "checkoutId": "0000000000000000",
    "repository": {"host": "github.com", "owner": "mokly-ai", "name": "mkc-smoke"},
    "configPath": "mokly.config.json", "branch": None,
    "headSha": "0000000000000000000000000000000000000000",
}).encode()


def outcome(response):
    """Return the status and the error reason; a reason outside the reason grammar is None."""
    try:
        data = json.loads(response.body)
    except ValueError:
        data = None
    error = data.get("error") if isinstance(data, dict) else None
    reason = error.get("reason") if isinstance(error, dict) else None
    if not (isinstance(reason, str) and len(reason) <= 64 and
            re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", reason)):
        reason = None
    return response.status, reason


def describe(status, reason):
    """Name an answer without copying any other text of its body."""
    return f"{status} {reason}" if reason else f"{status} with no valid error reason"


def exchange(client, api):
    """Pass only when the API refuses the unknown code at its code check."""
    received = outcome(client.post(api + "/v1/connect/exchange", EXCHANGE_BODY,
                                   {"Content-Type": "application/json"}))
    if received != (400, "connect-code-invalid"):
        raise ValueError("Connect exchange expected 400 connect-code-invalid, received " +
                         describe(*received))


def link_upgrade(client, api):
    """Pass only when the API refuses the unknown token at its token check."""
    received = outcome(client.upgrade(api + "/v1/connect/link", LINK_TOKEN))
    if received == (503, "unavailable"):
        raise ValueError("Connect link upgrade received 503 unavailable: a replica is at its "
                         "link cap or stopping, so the smoke retries")
    if received != (401, "connect-token-invalid"):
        raise ValueError("Connect link upgrade expected 401 connect-token-invalid, received " +
                         describe(*received))
