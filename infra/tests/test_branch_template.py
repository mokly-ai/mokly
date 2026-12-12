"""Local checks of the branch sandbox template definition and its candidate assertion."""

from contextlib import redirect_stdout
import io
import os
import re
import sys
import unittest
from unittest.mock import patch

from branch_template_support import (
    ASSERTION, BRANCH, PINS, TOOLS, USER_ID, BranchSandboxFixture, dockerfile_arguments)
from support import ROOT


BUILD = ROOT / "infra/e2b/build"
EXACT = r"[0-9]+\.[0-9]+\.[0-9]+"
# Chrome for Testing names each release with four numbers.
CHROME = r"[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+"


class BranchTemplateDefinitionTests(unittest.TestCase):
    def test_the_base_image_and_node_are_those_of_the_build_template(self):
        branch, build = ((folder / "e2b.Dockerfile").read_text() for folder in (BRANCH, BUILD))
        self.assertEqual(branch.splitlines()[0], build.splitlines()[0])
        branch_pins = dockerfile_arguments(BRANCH / "e2b.Dockerfile")
        build_pins = dockerfile_arguments(BUILD / "e2b.Dockerfile")
        for name in ("NODE_VERSION", "NODE_SHA256"):
            self.assertEqual(branch_pins[name], build_pins[name], name)

    def test_every_tool_has_one_exact_pin_and_claude_is_the_only_agent(self):
        dockerfile = (BRANCH / "e2b.Dockerfile").read_text()
        pins = dockerfile_arguments(BRANCH / "e2b.Dockerfile")
        for name in ("GH_VERSION", "CLAUDE_CODE_VERSION", "MOKLY_VERSION"):
            self.assertRegex(pins[name], f"^{EXACT}$", name)
        self.assertRegex(pins["CHROME_HEADLESS_SHELL_VERSION"], f"^{CHROME}$")
        for name in ("GH_SHA256", "CHROME_HEADLESS_SHELL_SHA256"):
            self.assertRegex(pins[name], "^[0-9a-f]{64}$", name)
        self.assertEqual(dockerfile.count("sha256sum --check --strict"), 3)
        installs = re.findall(r"npm install --global .*?\\\n\s+(.+?) \\\n", dockerfile)
        self.assertEqual(installs, ['"@anthropic-ai/claude-code@${CLAUDE_CODE_VERSION}" '
                                    '"@mokly/mokly@${MOKLY_VERSION}"'])

    def test_definition_sets_the_size_user_and_no_loader_or_path_variable(self):
        definition = (BRANCH / "e2b.toml").read_text()
        self.assertRegex(definition, r'^template_name = "mokly-branch-v[1-9][0-9]*"\n')
        self.assertIn("cpu_count = 2\n", definition)
        self.assertIn("memory_mb = 4096\n", definition)
        self.assertNotIn("template_id", definition)
        dockerfile = (BRANCH / "e2b.Dockerfile").read_text()
        environment = re.findall(r"^ENV\s+(\S+)", dockerfile, re.MULTILINE)
        self.assertEqual(environment, ["HOME=" + ASSERTION.TEMPLATE_HOME])
        self.assertEqual((BRANCH / ".dockerignore").read_text().splitlines(), ["*", "!e2b.Dockerfile"])


class BranchTemplateAssertionTests(BranchSandboxFixture, unittest.TestCase):
    def test_a_complete_template_passes_with_its_tools_only_in_the_connect_path(self):
        ASSERTION.verify(PINS)

    def test_the_pass_line_names_the_git_version_that_it_found(self):
        # The Dockerfile does not pin Git, so each release record takes its version from this line.
        self.tool("git", "echo 'git version 2.43.0'")
        arguments = [f"--{name}-version={getattr(PINS, name)}" for name in ASSERTION.Pins._fields]
        with patch.object(sys, "argv", ["assert_branch_template.py", *arguments]), \
                redirect_stdout(io.StringIO()) as stdout:
            ASSERTION.main()
        self.assertEqual(stdout.getvalue(), "PASS branch template: pinned tools, Git 2.43.0, connect help, "
                                            "Chromium sandbox, user, PATH, credentials and sudo\n")

    def test_path_entries_must_be_absolute_and_loader_variables_absent(self):
        relative = ("^PATH must hold only absolute folders$",)
        loader = ("^the template must set no LD_ or DYLD_ variable$",)
        for name, value, (message,) in (
                ("PATH", f"{self.process_bin}{os.pathsep}bin", relative),
                ("PATH", f"{self.process_bin}{os.pathsep}", relative), ("PATH", "", relative),
                ("LD_PRELOAD", "/lib/x.so", loader), ("LD_LIBRARY_PATH", "", loader),
                ("DYLD_LIBRARY_PATH", "/lib", loader)):
            with self.subTest(name=name, value=value), patch.dict(os.environ, {name: value}):
                self.assert_fails(message)

    def test_each_tool_must_be_in_the_connect_path(self):
        (self.connect_bin / "gh").rename(self.process_bin / "gh")
        self.assert_fails(f"^gh is missing from {self.connect_bin}$")

    def test_a_tool_that_user_could_replace_fails(self):
        for tool, change in (
                ("claude", lambda: self.owners.update({self.connect_bin / "claude": USER_ID})),
                ("claude", lambda: self.writable.add(self.connect_bin / "claude")),
                ("node", lambda: self.writable.add(self.scratch))):
            with self.subTest(tool=tool):
                self.owners, self.writable = {self.workspace: USER_ID}, set()
                change()
                self.assert_fails(f"^{tool} must belong to root: ")

    def test_each_release_must_match_its_pin(self):
        for name, body, message in (
                ("node", "echo v24.18.0", "^Node release differs from the pin$"),
                ("git", "echo 'git version 2.42.4'", "^Mokly base reads require Git 2.43 or newer$"),
                ("gh", "echo 'gh version 2.106.10 (2026-12-09)'", "^gh release differs from the pin$"),
                ("claude", "echo '2.1.319 (Claude Code)'", "^Claude Code release differs from the runner pin$"),
                ("mokly", "echo 0.26.0", "^Mokly release differs from the pin$"),
                ("chrome-headless-shell", "echo 'Google Chrome for Testing 159.0.8154.60'",
                 "^Chromium release differs from the pin$"),
                ("npm", "exit 1", "^npm failed$")):
            with self.subTest(name=name):
                try:
                    self.tool(name, body)
                    self.assert_fails(message)
                finally:
                    self.tool(name, TOOLS[name])

    def test_mokly_must_have_the_connect_command(self):
        # 0.26.0 refuses the command; a release that prints other help has no connect either.
        for body, message in (
                ('[ "$1" = connect ] && { echo "unknown command: connect" >&2; exit 1; }; echo 0.27.0',
                 "^mokly connect --help failed$"),
                ('[ "$1" = connect ] && { echo "Usage: mokly [COMMAND]"; exit 0; }; echo 0.27.0',
                 "^mokly connect --help printed no connect usage$")):
            with self.subTest(body=body):
                self.tool("mokly", body)
                self.assert_fails(message)

    def test_the_browser_must_load_its_page_in_chromiums_sandbox(self):
        version = '[ "$1" = --version ] && { echo "Google Chrome for Testing 159.0.8154.59"; exit 0; }; '
        refused = ("[1209/104440.5:ERROR:dbus/bus.cc:405] Failed to connect to the bus\n"
                   "[1209/104440.6:FATAL:content/browser/zygote_host/zygote_host_impl_linux.cc:128] "
                   "No usable sandbox!")
        for body, message in (
                (f"printf '{refused}\\n' >&2; exit 133",
                 "^the browser did not start in Chromium's sandbox: .*:FATAL:.*No usable sandbox!$"),
                ("exit 0", "^the browser did not start in Chromium's sandbox: no output$")):
            with self.subTest(message=message):
                self.tool("chrome-headless-shell", version + body)
                self.assert_fails(message)

    def test_another_agent_program_fails(self):
        for folder in (self.connect_bin, self.process_bin):
            with self.subTest(folder=folder.name):
                agent = self.tool("codex", "echo codex-cli 0.170.0", folder)
                try:
                    self.assert_fails("^codex is installed; Claude Code must be the only agent$")
                finally:
                    agent.unlink()

    def test_sudo_must_fail_in_both_modes_and_root_must_be_nosuid(self):
        for flag in ("-n", "-S"):
            with self.subTest(flag=flag):
                self.tool("sudo", f'[ "$1" = "{flag}" ] && exit 0; exit 1')
                self.assert_fails(f"^sudo {flag} true must fail for user$")
        (self.connect_bin / "sudo").unlink()
        ASSERTION.verify(PINS)
        self.mountinfo.write_text("29 1 254:0 / / rw,relatime - ext4 /dev/vda rw\n")
        self.assert_fails("^/ must be mounted nosuid$")

    def test_the_swap_file_must_have_half_of_the_memory(self):
        for size in ("4194300", "2097152"):
            with self.subTest(size=size):
                self.swaps.write_text(f"Filename\tType\tSize\tUsed\tPriority\n/swapfile\tfile\t{size}\t0\t-2\n")
                self.assert_fails("^/proc/swaps must list /swapfile with size 2097148 KiB$")

    def test_user_home_workspace_and_credentials_are_checked(self):
        with patch.dict(os.environ, {"HOME": "/root"}):
            self.assert_fails("^template HOME changed$")
        self.owners[self.workspace] = 0
        self.assert_fails("^/workspace must belong to user$")
        self.owners[self.workspace] = USER_ID
        for home in self.homes:
            credentials = home / ".config/gh/hosts.yml"
            credentials.parent.mkdir(parents=True)
            credentials.write_text("github.com: {}\n")
            with self.subTest(home=home.name):
                try:
                    self.assert_fails(f"^credential file exists: {credentials}$")
                finally:
                    credentials.unlink()


if __name__ == "__main__":
    unittest.main()
