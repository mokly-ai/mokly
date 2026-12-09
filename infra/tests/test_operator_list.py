"""The API image entrypoint delivers the operator list from its secret mount."""

import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from support import ROOT


class OperatorListTests(unittest.TestCase):
    def test_entrypoint_exports_a_mounted_list_and_keeps_a_set_value_without_one(self):
        listed = "operator@example.com,second@example.com"
        cases = (
            ("stable mount", listed + "\n", None, listed),
            ("PR preview value without a mount", None, "preview@mokly.ai", "preview@mokly.ai"),
            ("no list", None, None, "unset"),
        )
        for name, mounted, inherited, expected in cases:
            with self.subTest(name=name), tempfile.TemporaryDirectory() as temporary:
                root = Path(temporary)
                secrets = root / "secrets"
                secrets.mkdir()
                if mounted is not None:
                    (secrets / "operator-emails").write_text(mounted)
                observed = root / "observed"
                api = root / "mkc-api"
                api.write_text(
                    "#!/bin/sh\n"
                    "printf '%s' \"${MKC_OPERATOR_EMAILS-unset}\" > \"$MKC_TEST_OBSERVED\"\n"
                )
                api.chmod(0o755)
                variables = {key: value for key, value in os.environ.items()
                             if key != "MKC_OPERATOR_EMAILS"}
                if inherited is not None:
                    variables["MKC_OPERATOR_EMAILS"] = inherited
                variables.update(MKC_SECRETS_DIR=str(secrets), MKC_API_BIN=str(api),
                                 MKC_TEST_OBSERVED=str(observed))
                result = subprocess.run(
                    ["/bin/sh", str(ROOT / "infra/docker/entrypoint.sh"), "serve"],
                    env=variables, capture_output=True, text=True, timeout=15,
                )
                self.assertEqual(result.returncode, 0, result.stderr)
                self.assertEqual(observed.read_text(), expected)
                self.assertEqual(result.stdout + result.stderr, "")


if __name__ == "__main__":
    unittest.main()
