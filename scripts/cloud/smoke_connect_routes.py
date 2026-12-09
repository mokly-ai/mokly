"""The deployment smoke's own connect checks, sent to the real API."""

from pathlib import Path
import sys


ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "infra/scripts"))

import smoke_connect
from smoke import HttpClient


def connect_routes(api):
    """Send the smoke's exchange body and link upgrade, so the real routes apply their full checks."""
    client = HttpClient()
    smoke_connect.exchange(client, api.url)
    smoke_connect.link_upgrade(client, api.url)
    print("PASS connect routes: the deployment smoke's exchange reaches the code check "
          "and its link upgrade reaches the token check")
