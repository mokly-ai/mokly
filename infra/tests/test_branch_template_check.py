"""Local checks of the branch template check script against a stub E2B SDK; no provider access."""

import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest

from branch_template_support import BRANCH, dockerfile_arguments
from support import ROOT


SCRIPT = BRANCH / "check-template.mjs"
ASSERTION = ROOT / "infra/e2b/tests/assert_branch_template.py"
ROUTING = {
    "E2B_API_URL": "http://127.0.0.1:9/attacker",
    "E2B_SANDBOX_URL": "http://127.0.0.1:9/sandbox",
    "E2B_DOMAIN": "attacker.example",
    "E2B_DEBUG": "true",
}
KEY = "e2b_team_key_SECRET"
REFERENCE = "stubtemplate:00000000-0000-4000-8000-000000000001"
# The release record takes the Git version from the assertion's line, which the check forwards.
ASSERTION_PASS = ("PASS branch template: pinned tools, Git 2.47.3, connect help, Chromium sandbox, "
                  "user, PATH, credentials and sudo")
STUB_SDK = """
import { writeFileSync } from "node:fs";
const routing = ["E2B_API_URL", "E2B_SANDBOX_URL", "E2B_DOMAIN", "E2B_DEBUG"];
const record = { seen: Object.fromEntries(routing.map((key) => [key, process.env[key] ?? null])), calls: [] };
const note = (...call) => { record.calls.push(call); writeFileSync(process.env.STUB_RECORD, JSON.stringify(record)); };
const modes = (process.env.STUB_MODE ?? "").split(",");
export class SandboxError extends Error { constructor(message) { super(message); this.name = "SandboxError"; } }
export class CommandExitError extends SandboxError {
  constructor(result) { super(result.stderr); this.name = "CommandExitError"; Object.assign(this, result); }
}
export class AuthenticationError extends Error {}
export class BuildError extends Error {}
export class ServiceBusyError extends Error {}
export const Sandbox = {
  async create(template, options) {
    note("create", template, options);
    if (modes.includes("create")) {
      const error = new SandboxError(`404: ${template} is not a build of ${options.apiKey}`);
      error.statusCode = 404;
      throw error;
    }
    return {
      files: { async write(path, data, opts) {
        note("write", path, data, opts);
        if (modes.includes("write")) throw new TypeError(`Headers.set: "${options.apiKey}" is invalid`);
      } },
      commands: { async run(cmd, opts) {
        note("run", cmd, opts);
        if (modes.includes("assertion")) throw new CommandExitError(
          { exitCode: 1, stdout: "", stderr: "FAIL branch template: gh release differs from the pin\\n" });
        return { exitCode: 0, stdout: `${process.env.STUB_PASS}\\n`, stderr: "" };
      } },
      async kill() {
        note("kill");
        if (modes.includes("kill")) throw new SandboxError("503: the sandbox did not stop");
        return true;
      },
    };
  },
};
"""


class BranchTemplateCheckTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)
        sdk = self.root / "sdk/node_modules/e2b/dist"
        sdk.mkdir(parents=True)
        (sdk / "index.mjs").write_text(STUB_SDK)
        self.record = self.root / "record.json"

    def check(self, key=KEY, mode="ok", reference=REFERENCE):
        environment = dict(os.environ, **ROUTING, E2B_API_KEY=key, STUB_MODE=mode,
                           STUB_RECORD=str(self.record), STUB_PASS=ASSERTION_PASS)
        result = subprocess.run(["node", str(SCRIPT), str(self.root / "sdk"), reference],
                                env=environment, capture_output=True, text=True, timeout=30)
        for part in key.split("\n"):
            self.assertNotIn(part, result.stdout + result.stderr)
        return result

    def calls(self):
        return json.loads(self.record.read_text())

    def test_the_assertion_runs_as_user_with_the_dockerfile_pins_and_the_sandbox_ends(self):
        result = self.check()
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout, f"{ASSERTION_PASS}\n"
                                        "PASS live branch template: assertion completed and candidate destroyed\n")
        record = self.calls()
        self.assertEqual(record["seen"], {key: None for key in ROUTING})
        pins = dockerfile_arguments(BRANCH / "e2b.Dockerfile")
        command = (f"python3 /workspace/assert_branch_template.py --node-version {pins['NODE_VERSION']} "
                   f"--gh-version {pins['GH_VERSION']} --claude-version {pins['CLAUDE_CODE_VERSION']} "
                   f"--mokly-version {pins['MOKLY_VERSION']} "
                   f"--chrome-version {pins['CHROME_HEADLESS_SHELL_VERSION']}")
        self.assertEqual(record["calls"], [
            ["create", REFERENCE, {"apiKey": KEY, "apiUrl": "https://api.e2b.dev", "debug": False,
                                   "timeoutMs": 360000}],
            ["write", "/workspace/assert_branch_template.py", ASSERTION.read_text(), {"user": "user"}],
            ["run", command, {"user": "user", "cwd": "/workspace", "shell": ["/bin/sh", "-c"],
                              "timeoutMs": 120000}],
            ["kill"],
        ])

    def test_a_failed_assertion_fails_the_check_and_still_ends_the_sandbox(self):
        result = self.check(mode="assertion")
        self.assertEqual(result.returncode, 1)
        self.assertIn("FAIL branch template: gh release differs from the pin", result.stderr)
        self.assertIn("FAIL live branch template: assertion exited 1; candidate destroyed", result.stderr)
        self.assertEqual(self.calls()["calls"][-1], ["kill"])

    def test_a_bare_template_id_a_tag_or_a_malformed_key_starts_no_sandbox(self):
        form = "BUILD_REFERENCE must name one build as TEMPLATE_ID:BUILD_ID, where BUILD_ID is a lowercase UUID"
        for key, reference, message in (
                (KEY, "stubtemplate", form), (KEY, "stubtemplate:default", form),
                ("e2b_first_SECRET\ne2b_second_SECRET", REFERENCE, "one token of visible ASCII characters")):
            with self.subTest(reference=reference):
                result = self.check(key=key, reference=reference)
                self.assertEqual(result.returncode, 2)
                self.assertIn(message, result.stderr)
                self.assertFalse(self.record.exists())

    def test_provider_failures_keep_the_key_out_and_end_a_started_sandbox(self):
        for mode, expected, ended in (
                ("create", "failed to start the sandbox: SandboxError (HTTP 404): "
                           f"404: {REFERENCE} is not a build of [team key]", False),
                ("write", "failed to write the assertion: TypeError; details are withheld", True)):
            with self.subTest(mode=mode):
                result = self.check(mode=mode)
                self.assertEqual(result.returncode, 1)
                self.assertIn("Template check " + expected, result.stderr)
                self.assertEqual(self.calls()["calls"][-1] == ["kill"], ended)

    def test_no_line_claims_a_destroyed_candidate_when_the_destroy_fails(self):
        for mode in ("kill", "assertion,kill"):
            with self.subTest(mode=mode):
                result = self.check(mode=mode)
                self.assertEqual(result.returncode, 1)
                self.assertIn("Template check failed to destroy the sandbox: SandboxError: "
                              "503: the sandbox did not stop", result.stderr)
                self.assertNotIn("candidate destroyed", result.stdout + result.stderr)


if __name__ == "__main__":
    unittest.main()
