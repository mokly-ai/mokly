"""Encryption keys from preview deployment through API startup, and the API's mounted key files."""

import base64
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from preview_lifecycle_support import LifecycleDouble, ROOT, VERIFIER


ROLLOUT_ANNOTATION = "mokly.ai/preview-sign-in-rollout-marker"


class PreviewSecretKeysTests(unittest.TestCase):
    def test_redeploy_that_only_adds_key_changes_rollout_marker(self):
        with tempfile.TemporaryDirectory() as temporary:
            double = LifecycleDouble(temporary)
            double.prime("namespace", "pvc", "postgres-secret", "signing-secret", "release", "preview-secret")
            path = double.state / "preview-secret"
            before = json.loads(path.read_text())
            before["data"]["preview-sign-in"] = base64.b64encode(VERIFIER).decode("ascii")
            old_marker = "a" * 64
            before["metadata"]["annotations"] = {ROLLOUT_ANNOTATION: old_marker}
            path.write_text(json.dumps(before))

            result = double.run("preview-deploy.sh")
            self.assertEqual(result.returncode, 0, result.stderr)
            after = json.loads(path.read_text())
            self.assertEqual(set(after["data"]), {"preview-sign-in", "secret-keys"})
            self.assertEqual(double.stored_verifier(), VERIFIER)
            marker = after["metadata"]["annotations"][ROLLOUT_ANNOTATION]
            self.assertRegex(marker, r"^[a-f0-9]{64}$")
            self.assertNotEqual(marker, old_marker)
            self.assertEqual(double.helm_rollout_markers(), [marker])
            calls = double.calls()
            self.assertEqual(calls.count("replace -f "), 1)
            self.assertLess(calls.index("replace -f "), calls.index("helm upgrade --install"))

    def test_redeploy_keeps_rollout_marker_when_key_only_secret_is_unchanged(self):
        with tempfile.TemporaryDirectory() as temporary:
            double = LifecycleDouble(temporary)
            first = double.run("preview-deploy.sh", VERIFIER_STORE_RESULT="no-versions")
            self.assertEqual(first.returncode, 0, first.stderr)
            path = double.state / "preview-secret"
            before = path.read_bytes()
            secret = json.loads(before)
            self.assertEqual(set(secret["data"]), {"secret-keys"})
            marker = secret["metadata"]["annotations"][ROLLOUT_ANNOTATION]

            result = double.run("preview-deploy.sh", VERIFIER_STORE_RESULT="no-versions")
            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(path.read_bytes(), before)
            self.assertEqual(double.helm_rollout_markers(), [marker, marker])
            self.assertNotIn("replace -f ", double.calls())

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
        for name, setting, value in (
            ("secret-keys", "MKC_SECRET_KEYS", "test-key:" + "A" * 43),
            ("title-key", "MKC_TITLE_KEY", "sk-ant-test-title-key"),
            ("anthropic-api-key", "MKC_ANTHROPIC_API_KEY", "sk-ant-test-mokly-key"),
        ):
            with self.subTest(setting=setting), tempfile.TemporaryDirectory() as temporary:
                directory = Path(temporary)
                file = directory / name
                file.write_text(value)
                observed = directory / "observed"
                variables = dict(
                    os.environ, MKC_SECRETS_DIR=temporary, MKC_API_BIN="/bin/sh", MKC_TEST_OBSERVED=str(observed),
                )
                variables.pop(setting, None)
                command = [
                    "/bin/sh", str(ROOT / "infra/docker/entrypoint.sh"), "-c",
                    f'printf "%s" "${{{setting}-unset}}" > "$MKC_TEST_OBSERVED"',
                ]
                mounted = subprocess.run(command, env=variables, capture_output=True, text=True, timeout=10)
                self.assertEqual(mounted.returncode, 0, mounted.stderr)
                self.assertEqual(observed.read_text(), value)
                self.assertEqual((mounted.stdout, mounted.stderr), ("", ""))

                file.unlink()
                absent = subprocess.run(command, env=variables, capture_output=True, text=True, timeout=10)
                self.assertEqual(absent.returncode, 0, absent.stderr)
                self.assertEqual(observed.read_text(), "unset")
