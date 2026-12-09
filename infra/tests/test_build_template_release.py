"""Local checks of the template release script against a stub E2B SDK; no provider access."""

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from support import ROOT


SCRIPT = ROOT / "infra/e2b/build/build-template.mjs"
ROUTING = {
    "E2B_API_URL": "http://127.0.0.1:9/attacker",
    "E2B_SANDBOX_URL": "http://127.0.0.1:9/sandbox",
    "E2B_DOMAIN": "attacker.example",
    "E2B_DEBUG": "true",
}
KEY = "e2b_team_key_SECRET"
BUILD_ID = "00000000-0000-4000-8000-000000000001"
STUB_SDK = """
import { writeFileSync } from "node:fs";
const routing = ["E2B_API_URL", "E2B_SANDBOX_URL", "E2B_DOMAIN", "E2B_DEBUG"];
const seen = Object.fromEntries(routing.map((key) => [key, process.env[key] ?? null]));
export class SandboxError extends Error { constructor(message) { super(message); this.name = "SandboxError"; } }
export class AuthenticationError extends Error {}
export class BuildError extends Error {}
export class ServiceBusyError extends Error {}
export function defaultBuildLogger() { return () => {}; }
export function Template() {
  return {
    fromDockerfile: (dockerfile) => ({
      dockerfile,
      setStartCmd: (startCommand, readyCommand) => ({ dockerfile, startCommand, readyCommand }),
    }),
  };
}
Template.build = async (template, name, options) => {
  const { onBuildLogs, ...buildOptions } = options;
  writeFileSync(process.env.STUB_RECORD, JSON.stringify({ seen, name, template, buildOptions }));
  const mode = process.env.STUB_MODE;
  if (mode === "sdk") throw new TypeError(`Headers.set: "${options.apiKey}" is an invalid header value.`);
  if (mode === "provider") {
    const error = new SandboxError(`401: key ${options.apiKey} is not valid`);
    error.statusCode = 401;
    throw error;
  }
  if (mode === "stray") {
    Promise.reject(new Error(`stray ${options.apiKey}`));
    await new Promise(() => {});
  }
  return { name, templateId: "stub-template", buildId: "%s" };
};
""" % BUILD_ID


class BuildTemplateReleaseTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        sdk = self.root / "sdk/node_modules/e2b/dist"
        sdk.mkdir(parents=True)
        (sdk / "index.mjs").write_text(STUB_SDK)
        self.template = self.root / "candidate"
        self.template.mkdir()
        (self.template / "e2b.Dockerfile").write_text("FROM e2bdev/base\n")
        self.record = self.root / "record.json"
        self.receipt = self.template / "e2b.toml"

    def release(self, key=KEY, mode="ok", memory="8192", extra=()):
        environment = dict(os.environ, **ROUTING, E2B_API_KEY=key, STUB_MODE=mode,
                           STUB_RECORD=str(self.record))
        result = subprocess.run(
            ["node", str(SCRIPT), str(self.root / "sdk"), str(self.template),
             "mokly-build-v9", "4", memory, *extra],
            env=environment, capture_output=True, text=True, timeout=30)
        for part in key.split("\n"):
            self.assertNotIn(part, result.stdout + result.stderr)
        return result

    def test_the_team_key_reaches_only_the_fixed_https_api(self):
        result = self.release()
        self.assertEqual(result.returncode, 0, result.stderr)
        record = json.loads(self.record.read_text())
        self.assertEqual(record["seen"], {key: None for key in ROUTING})
        self.assertEqual(record["buildOptions"], {
            "apiKey": KEY, "apiUrl": "https://api.e2b.dev", "debug": False,
            "cpuCount": 4, "memoryMB": 8192, "skipCache": True})
        self.assertEqual(record["name"], "mokly-build-v9")
        start = (
            'sudo -n sh -c "set -eu; fallocate -l 4GiB /swapfile; chmod 600 /swapfile; '
            "mkswap /swapfile; swapon /swapfile; "
            "sed -i '/^user ALL=(ALL:ALL) NOPASSWD: ALL$/d' /etc/sudoers; "
            'gpasswd -d user sudo; passwd -l user; mount -o remount,nosuid /; '
            'touch /run/mokly-template-ready"'
        )
        self.assertEqual(record["template"], {
            "dockerfile": "FROM e2bdev/base\n", "startCommand": start,
            "readyCommand": "test -e /run/mokly-template-ready"})

    def test_the_swap_file_takes_half_of_the_memory(self):
        # The branch template's 4096 MiB gets 2 GiB; a size of no whole GiB stays in MiB.
        for memory, swap in (("4096", "2GiB"), ("3072", "1536MiB")):
            with self.subTest(memory=memory):
                self.receipt.unlink(missing_ok=True)
                result = self.release(memory=memory)
                self.assertEqual(result.returncode, 0, result.stderr)
                record = json.loads(self.record.read_text())
                self.assertEqual(record["buildOptions"]["memoryMB"], int(memory))
                self.assertIn(f"; fallocate -l {swap} /swapfile; ", record["template"]["startCommand"])

    def test_root_folders_go_back_to_root_before_the_remount(self):
        # The branch template gives /usr/local back to root, which E2B's build leaves writable.
        result = self.release(memory="4096", extra=("/usr/local,/opt/tools",))
        self.assertEqual(result.returncode, 0, result.stderr)
        start = json.loads(self.record.read_text())["template"]["startCommand"]
        self.assertIn("; passwd -l user; chown -R root:root /usr/local; chmod -R go-w /usr/local; "
                      "chown -R root:root /opt/tools; chmod -R go-w /opt/tools; "
                      "mount -o remount,nosuid /; ", start)

    def test_a_root_folder_with_shell_syntax_or_no_absolute_path_fails_first(self):
        # `//`, `/.`, `/./` and `/..` name `/`, so the start command would change the whole file system.
        for folders in ("usr/local", "/", "/usr/local;id", "/usr/../etc", "/usr/local,", "/a b",
                        "//", "/.", "/./", "/..", "/usr/./local", "/usr//local", "/usr/local/.."):
            with self.subTest(folders=folders):
                self.receipt.unlink(missing_ok=True)
                self.record.unlink(missing_ok=True)
                result = self.release(extra=(folders,))
                self.assertEqual(result.returncode, 2)
                self.assertIn("ROOT_FOLDERS must list absolute folders below /", result.stderr)
                self.assertFalse(self.record.exists())
                self.assertFalse(self.receipt.exists())

    def test_a_malformed_memory_fails_before_the_key_and_the_sdk(self):
        for memory in ("0", "-4096", "4096.5", "lots"):
            with self.subTest(memory=memory):
                self.receipt.unlink(missing_ok=True)
                self.record.unlink(missing_ok=True)
                result = self.release(memory=memory)
                self.assertEqual(result.returncode, 2)
                self.assertIn("MEMORY_MB must be a positive integer", result.stderr)
                self.assertFalse(self.record.exists())
                self.assertFalse(self.receipt.exists())

    def test_the_receipt_names_the_exact_build(self):
        result = self.release()
        self.assertEqual(result.returncode, 0, result.stderr)
        reference = "stub-template:" + BUILD_ID
        self.assertEqual(self.receipt.read_text(), (
            'template_name = "mokly-build-v9"\n'
            'template_id = "stub-template"\n'
            f'build_id = "{BUILD_ID}"\n'
            f'build_reference = "{reference}"\n'))
        self.assertEqual(self.receipt.stat().st_mode & 0o777, 0o600)
        self.assertIn(reference, result.stdout)

    def test_an_existing_receipt_stays_and_no_build_starts(self):
        self.receipt.write_text("build_reference = \"kept:build\"\n")
        result = self.release()
        self.assertEqual(result.returncode, 1)
        self.assertIn("failed to claim the receipt", result.stderr)
        self.assertEqual(self.receipt.read_text(), "build_reference = \"kept:build\"\n")
        self.assertFalse(self.record.exists())

    def test_a_malformed_key_fails_before_the_sdk_with_a_fixed_message(self):
        result = self.release(key="e2b_first_SECRET\ne2b_second_SECRET")
        self.assertEqual(result.returncode, 2)
        self.assertIn("one token of visible ASCII characters", result.stderr)
        self.assertFalse(self.record.exists())
        self.assertFalse(self.receipt.exists())

    def test_failures_keep_the_key_out_and_release_the_claim(self):
        for mode, expected in (
                ("sdk", "failed to build the template: TypeError; details are withheld"),
                ("provider", "failed to build the template: SandboxError (HTTP 401): "
                             "401: key [team key] is not valid"),
                ("stray", "failed to build the template: Error; details are withheld")):
            with self.subTest(mode=mode):
                result = self.release(mode=mode)
                self.assertEqual(result.returncode, 1)
                self.assertIn(expected, result.stderr)
                self.assertFalse(self.receipt.exists())


if __name__ == "__main__":
    unittest.main()
