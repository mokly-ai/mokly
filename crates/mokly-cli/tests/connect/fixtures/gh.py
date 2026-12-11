#!/usr/bin/env python3
"""Report the arguments and the GitHub login variables that gh received."""

import json
import os
import sys

print(
    json.dumps(
        {
            "args": sys.argv[1:],
            "GH_TOKEN": os.environ.get("GH_TOKEN"),
            "GITHUB_TOKEN": os.environ.get("GITHUB_TOKEN"),
        }
    )
)
sys.exit(@EXIT_STATUS@)
