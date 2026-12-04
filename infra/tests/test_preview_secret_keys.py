"""Encryption keys from preview deployment through API startup."""

import base64
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from preview_lifecycle_support import LifecycleDouble, ROOT, VERIFIER


class PreviewSecretKeysTests(unittest.TestCase):
    def test_redeploy_adds_key_without_verifier_and_keeps_it_after_verifier_copy(self):
        with tempfile.TemporaryDirectory() as temporary:
            double = LifecycleDouble(temporary)
            double.prime("namespace", "pvc", "postgres-secret", "signing-secret", "release")
            first = double.run("preview-deploy.sh", VERIFIER_STORE_RESULT="no-versions")
            self.assertEqual(first.returncode, 0, first.stderr)
            path = double.state / "preview-secret"
            self.assertTrue(path.exists(), "deployment must generate the namespace encryption key")
            first_data = json.loads(path.read_text())["data"]
            self.assertEqual(set(first_data), {"secret-keys"})
            value = base64.b64decode(first_data["secret-keys"], validate=True).decode("ascii")
            key_id, material = value.split(":")
            self.assertRegex(key_id, r"\A[a-f0-9]{32}\Z")
            self.assertRegex(material, r"\A[A-Za-z0-9_-]{43}\Z")
            self.assertEqual(len(base64.urlsafe_b64decode(material + "=")), 32)

            second = double.run("preview-deploy.sh")
            self.assertEqual(second.returncode, 0, second.stderr)
            self.assertEqual(double.stored_verifier(), VERIFIER)
            self.assertEqual(json.loads(path.read_text())["data"]["secret-keys"], first_data["secret-keys"])
            calls = double.calls()
            self.assertLess(calls.index("create -f "), calls.index("helm upgrade --install"))
            self.assertNotIn(value, calls + first.stdout + first.stderr + second.stdout + second.stderr)

    def test_redeploy_rejects_noncanonical_key_without_replacing_it(self):
        with tempfile.TemporaryDirectory() as temporary:
            double = LifecycleDouble(temporary)
            double.prime("namespace", "pvc", "postgres-secret", "signing-secret", "release", "preview-secret")
            path = double.state / "preview-secret"
            secret = json.loads(path.read_text())
            value = "0" * 32 + ":" + "A" * 42 + "B"
            secret["data"]["secret-keys"] = base64.b64encode(value.encode()).decode()
            path.write_text(json.dumps(secret))

            result = double.run("preview-deploy.sh")
            self.assertEqual(result.returncode, 1, result.stderr)
            self.assertIn("Secret/preview-sign-in has invalid secret-keys", result.stderr)
            self.assertNotIn("helm upgrade --install", double.calls())
            self.assertEqual(json.loads(path.read_text()), secret)
            self.assertNotIn(value, result.stdout + result.stderr)

    def test_api_entrypoint_exports_key_only_when_the_file_exists(self):
        with tempfile.TemporaryDirectory() as temporary:
            directory = Path(temporary)
            file = directory / "secret-keys"
            value = "test-key:" + "A" * 43
            file.write_text(value)
            observed = directory / "observed"
            variables = dict(
                os.environ, MKC_SECRETS_DIR=temporary, MKC_API_BIN="/bin/sh", MKC_TEST_OBSERVED=str(observed),
            )
            variables.pop("MKC_SECRET_KEYS", None)
            command = [
                "/bin/sh", str(ROOT / "infra/docker/entrypoint.sh"), "-c",
                'printf "%s" "${MKC_SECRET_KEYS-unset}" > "$MKC_TEST_OBSERVED"',
            ]
            mounted = subprocess.run(command, env=variables, capture_output=True, text=True, timeout=10)
            self.assertEqual(mounted.returncode, 0, mounted.stderr)
            self.assertEqual(observed.read_text(), value)
            self.assertEqual((mounted.stdout, mounted.stderr), ("", ""))

            file.unlink()
            absent = subprocess.run(command, env=variables, capture_output=True, text=True, timeout=10)
            self.assertEqual(absent.returncode, 0, absent.stderr)
            self.assertEqual(observed.read_text(), "unset")
