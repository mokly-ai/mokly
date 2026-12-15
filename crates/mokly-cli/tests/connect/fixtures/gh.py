#!/usr/bin/env python3
"""Report the arguments and the GitHub login variables that gh received."""

import json
import os
import sys

LOGINS = ("GH_TOKEN", "GITHUB_TOKEN", "GH_ENTERPRISE_TOKEN", "GITHUB_ENTERPRISE_TOKEN")

print(json.dumps({"args": sys.argv[1:], **{name: os.environ.get(name) for name in LOGINS}}))
sys.exit(@EXIT_STATUS@)
