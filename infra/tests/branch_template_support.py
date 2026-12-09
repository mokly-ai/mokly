"""A fake branch sandbox for the candidate assertion: real executables in scratch folders."""

import importlib.util
import os
from pathlib import Path
import re
import tempfile
from types import SimpleNamespace
from unittest.mock import patch

from support import ROOT


BRANCH = ROOT / "infra/e2b/branch"
SCRIPT = ROOT / "infra/e2b/tests/assert_branch_template.py"
SPEC = importlib.util.spec_from_file_location("assert_branch_template", SCRIPT)
ASSERTION = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(ASSERTION)
PINS = ASSERTION.Pins(node="24.21.0", gh="2.106.1", claude="2.1.318", mokly="0.27.0",
                      chrome="159.0.8154.59")
USER_ID = 1000
HOST_STAT = os.stat
HOST_ACCESS = os.access
SWAPS = "Filename\tType\tSize\tUsed\tPriority\n/swapfile\tfile\t2097148\t0\t-2\n"
MOUNTINFO = "29 1 254:0 / / rw,nosuid,relatime - ext4 /dev/vda rw,discard\n"
# Each fake prints what the pinned release prints; `mokly` answers `connect --help` like 0.27.0.
# The browser loads its page only without `--no-sandbox`, as a template with a working sandbox does.
TOOLS = {
    "node": "echo v24.21.0",
    "npm": "echo 11.19.0",
    "npx": "echo 11.19.0",
    "git": "echo 'git version 2.47.3'",
    "gh": "printf 'gh version 2.106.1 (2026-12-04)\\nhttps://github.com/cli/cli/releases/tag/v2.106.1\\n'",
    "claude": "echo '2.1.318 (Claude Code)'",
    "mokly": ('case "$1" in --version) echo 0.27.0 ;; '
              'connect) echo "Usage: mokly connect [OPTIONS]" ;; *) exit 2 ;; esac'),
    "chrome-headless-shell": (
        'case "$1" in --version) echo "Google Chrome for Testing 159.0.8154.59" ;; *) '
        'for argument; do [ "$argument" = --no-sandbox ] && exit 9; done; '
        'echo "<html><head></head><body><p>Chromium sandbox</p></body></html>" ;; esac'),
    "sudo": "exit 1",
}


def dockerfile_arguments(path):
    """Read each `ARG NAME=value` pin of a template Dockerfile."""
    return dict(re.findall(r"^ARG ([A-Z0-9_]+)=(\S+)$", path.read_text(), re.MULTILINE))


def write_tool(folder, name, body):
    path = folder / name
    path.write_text(f"#!/bin/sh\n{body}\n")
    path.chmod(0o755)
    return path


class BranchSandboxFixture:
    """Patch the assertion's boundaries: a root-owned tool tree that user cannot write."""

    def setUp(self):
        scratch = tempfile.TemporaryDirectory()
        self.addCleanup(scratch.cleanup)
        self.scratch = Path(scratch.name)
        self.connect_bin = self.scratch / "connect-bin"
        self.process_bin = self.scratch / "process-bin"
        self.workspace = self.scratch / "workspace"
        self.homes = (self.scratch / "home", self.scratch / "root")
        for folder in (self.connect_bin, self.process_bin, self.workspace, *self.homes):
            folder.mkdir()
        for name, body in TOOLS.items():
            write_tool(self.connect_bin, name, body)
        self.swaps = self.scratch / "swaps"
        self.swaps.write_text(SWAPS)
        self.mountinfo = self.scratch / "mountinfo"
        self.mountinfo.write_text(MOUNTINFO)
        # Every path belongs to root and refuses user's writes, as in the template, except these.
        self.owners = {self.workspace: USER_ID}
        self.writable = set()
        environment = {"PATH": str(self.process_bin), "HOME": ASSERTION.TEMPLATE_HOME}
        patches = (
            patch.dict(os.environ, environment, clear=True),
            patch.object(ASSERTION, "CONNECT_PATH", str(self.connect_bin)),
            patch.object(ASSERTION, "WORKSPACE", self.workspace),
            patch.object(ASSERTION, "HOMES", self.homes),
            patch.object(ASSERTION, "SWAPS", self.swaps),
            patch.object(ASSERTION, "MOUNTINFO", self.mountinfo),
            patch.object(ASSERTION.os, "getuid", return_value=USER_ID),
            patch.object(ASSERTION.os, "geteuid", return_value=USER_ID),
            patch.object(ASSERTION.pwd, "getpwuid", return_value=SimpleNamespace(
                pw_name="user", pw_dir=ASSERTION.TEMPLATE_HOME)),
            patch.object(ASSERTION.os, "stat", side_effect=self.stat),
            patch.object(ASSERTION.os, "access", side_effect=self.access),
        )
        for item in patches:
            item.start()
            self.addCleanup(item.stop)

    def stat(self, path, *args, **kwargs):
        info = HOST_STAT(path, *args, **kwargs)
        if not isinstance(path, (str, os.PathLike)):
            return info
        fields = list(info[:10])
        fields[4] = self.owners.get(Path(path), 0)
        return os.stat_result(fields)

    def access(self, path, mode, *args, **kwargs):
        if mode == os.W_OK:
            return Path(path) in self.writable
        return HOST_ACCESS(path, mode, *args, **kwargs)

    def tool(self, name, body, folder=None):
        """Replace one fake tool, by default in the connect folder."""
        return write_tool(folder or self.connect_bin, name, body)

    def assert_fails(self, message):
        with self.assertRaisesRegex(ASSERTION.TemplateAssertionError, message):
            ASSERTION.verify(PINS)
