#!/usr/bin/env python3
"""Verify a fresh branch sandbox candidate: pinned tools, connect, browser sandbox, user, PATH and sudo."""

import argparse
import os
from pathlib import Path
import pwd
import re
import shutil
import subprocess
import tempfile
from typing import NamedTuple


TEMPLATE_HOME = "/home/user"
WORKSPACE = Path("/workspace")
# The API starts `mokly connect` with exactly this PATH, so each tool must be in it.
CONNECT_PATH = "/usr/local/bin:/usr/bin:/bin"
# The Mokly MCP server finds this browser on PATH and makes its pictures with it.
BROWSER = "chrome-headless-shell"
TOOLS = ("node", "npm", "npx", "git", "gh", "claude", "mokly", BROWSER)
# The runner also drives Codex; the branch template installs Claude Code alone.
OTHER_AGENTS = ("codex",)
# Mokly reads a comparison base through NUL-terminated `cat-file` batches, which Git 2.42 added.
GIT_MINIMUM = (2, 43)
# One page that the browser loads in its own sandbox, and the limit of that start.
BROWSER_PAGE = "<p>Chromium sandbox</p>"
BROWSER_LIMIT_SECONDS = 30
# Half of the template's 4 GiB of memory, less the one 4 KiB page of the swap header.
SWAPFILE_SIZE_KIB = 2097148
SWAPS = Path("/proc/swaps")
MOUNTINFO = Path("/proc/self/mountinfo")
HOMES = (Path(TEMPLATE_HOME), Path("/root"))
CREDENTIAL_FILES = (
    ".mokly-git-credentials", ".git-credentials", ".netrc", ".npmrc",
    ".aws/credentials", ".aws/config", ".docker/config.json",
    ".config/gcloud/application_default_credentials.json", ".config/gh/hosts.yml",
    ".claude/.credentials.json", ".ssh/id_rsa", ".ssh/id_ed25519", ".ssh/id_ecdsa",
)


class Pins(NamedTuple):
    """The releases that the template definition pins."""

    node: str
    gh: str
    claude: str
    mokly: str
    chrome: str


class TemplateAssertionError(RuntimeError):
    """A candidate does not meet the branch sandbox template contract."""


def require(condition, message):
    if not condition:
        raise TemplateAssertionError(message)


def command(argv, failure):
    """Run a bounded probe on empty stdin without a shell; return its exit status and stdout."""
    try:
        result = subprocess.run(argv, capture_output=True, text=True, timeout=10,
                                stdin=subprocess.DEVNULL)
    except (OSError, subprocess.TimeoutExpired) as error:
        raise TemplateAssertionError(failure) from error
    return result.returncode, result.stdout.strip()


def output(argv, failure):
    status, stdout = command(argv, failure)
    require(status == 0, failure)
    return stdout


def verify_environment():
    require(os.environ.get("HOME") == TEMPLATE_HOME, "template HOME changed")
    entries = os.environ.get("PATH", "").split(os.pathsep)
    require(all(os.path.isabs(entry) for entry in entries), "PATH must hold only absolute folders")
    require(not any(name.startswith(("LD_", "DYLD_")) for name in os.environ),
            "the template must set no LD_ or DYLD_ variable")


def verify_account():
    account = pwd.getpwuid(os.getuid())
    require(account.pw_name == "user" and os.getuid() != 0, "workload account must be user")
    require(os.geteuid() == os.getuid(), "workload effective user changed")
    require(account.pw_dir == TEMPLATE_HOME, "user account home changed")
    require(WORKSPACE.is_dir() and WORKSPACE.stat().st_uid == os.getuid(),
            "/workspace must belong to user")


def verify_credentials():
    for home in HOMES:
        for relative in CREDENTIAL_FILES:
            path = home / relative
            try:
                present = path.exists() or path.is_symlink()
            except PermissionError:
                require(home != Path(TEMPLATE_HOME), "credential file cannot be inspected")
                continue
            require(not present, f"credential file exists: {path}")


def verify_root_owned(name, path):
    """Require root to own the tool and each folder above it, so user cannot replace it."""
    real = Path(os.path.realpath(path))
    for entry in sorted({real, *real.parents, *Path(path).parents}):
        info = os.stat(entry)
        require(info.st_uid == 0 and not os.access(entry, os.W_OK),
                f"{name} must belong to root: {entry}")


def verify_tools(pins):
    """Check each tool and its release; return the Git version, which the Dockerfile does not pin."""
    for agent in OTHER_AGENTS:
        require(shutil.which(agent) is None and shutil.which(agent, path=CONNECT_PATH) is None,
                f"{agent} is installed; Claude Code must be the only agent")
    paths = {name: shutil.which(name, path=CONNECT_PATH) for name in TOOLS}
    for name, path in paths.items():
        require(path is not None, f"{name} is missing from {CONNECT_PATH}")
        verify_root_owned(name, path)
    require(output([paths["node"], "--version"], "node failed") == "v" + pins.node,
            "Node release differs from the pin")
    output([paths["npm"], "--version"], "npm failed")
    git = re.match(r"git version ((\d+)\.(\d+)\S*)", output([paths["git"], "--version"], "git failed"))
    require(git is not None and (int(git[2]), int(git[3])) >= GIT_MINIMUM,
            "Mokly base reads require Git 2.43 or newer")
    gh = output([paths["gh"], "--version"], "gh failed").splitlines()
    require(gh[:1] != [] and gh[0].startswith(f"gh version {pins.gh} "),
            "gh release differs from the pin")
    claude = output([paths["claude"], "--version"], "claude failed").split()
    require(claude[:1] == [pins.claude], "Claude Code release differs from the runner pin")
    require(output([paths["mokly"], "--version"], "mokly failed") == pins.mokly,
            "Mokly release differs from the pin")
    usage = output([paths["mokly"], "connect", "--help"], "mokly connect --help failed")
    require("Usage: mokly connect" in usage, "mokly connect --help printed no connect usage")
    require(output([paths[BROWSER], "--version"], "chrome-headless-shell failed")
            == f"Google Chrome for Testing {pins.chrome}", "Chromium release differs from the pin")
    return git[1]


def error_line(stderr):
    """The last FATAL line of the browser, else its last line that holds text."""
    lines = [line.strip() for line in stderr.splitlines() if line.strip()]
    fatal = [line for line in lines if ":FATAL:" in line]
    return (fatal or lines or ["no output"])[-1]


def verify_browser():
    """Load one page in a browser with Chromium's own sandbox, as a picture of the MCP server does.

    Chromium refuses to start without a usable sandbox unless `--no-sandbox` is given, so a
    loaded page proves that the sandbox starts for user, whose root mount is nosuid.
    """
    browser = shutil.which(BROWSER, path=CONNECT_PATH)
    with tempfile.TemporaryDirectory() as profile:
        try:
            result = subprocess.run(
                [browser, "--headless", f"--user-data-dir={profile}", "--dump-dom",
                 f"data:text/html,{BROWSER_PAGE}"],
                capture_output=True, text=True, timeout=BROWSER_LIMIT_SECONDS,
                stdin=subprocess.DEVNULL)
        except (OSError, subprocess.TimeoutExpired) as error:
            raise TemplateAssertionError(
                f"the browser did not load a page in {BROWSER_LIMIT_SECONDS} seconds") from error
    require(result.returncode == 0 and BROWSER_PAGE in result.stdout,
            f"the browser did not start in Chromium's sandbox: {error_line(result.stderr)}")


def proc_fields(path):
    try:
        contents = path.read_text(encoding="utf-8")
    except (OSError, UnicodeError) as error:
        raise TemplateAssertionError(f"{path} could not be read") from error
    return [line.split() for line in contents.splitlines()]


def verify_swap_and_sudo():
    require(
        any(len(fields) >= 3 and fields[0] == "/swapfile" and fields[2] == str(SWAPFILE_SIZE_KIB)
            for fields in proc_fields(SWAPS)),
        f"/proc/swaps must list /swapfile with size {SWAPFILE_SIZE_KIB} KiB",
    )
    sudo = shutil.which("sudo", path=CONNECT_PATH)
    for flag in ("-n", "-S") if sudo is not None else ():
        status, _ = command([sudo, flag, "true"], "sudo could not run")
        require(status != 0, f"sudo {flag} true must fail for user")
    require(
        any(len(fields) >= 6 and fields[4] == "/" and "nosuid" in fields[5].split(",")
            for fields in proc_fields(MOUNTINFO)),
        "/ must be mounted nosuid",
    )


def verify(pins):
    """Check the whole candidate and return the Git version that it holds."""
    verify_environment()
    verify_account()
    verify_credentials()
    git = verify_tools(pins)
    verify_browser()
    verify_swap_and_sudo()
    return git


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    for name in Pins._fields:
        parser.add_argument(f"--{name}-version", required=True)
    arguments = parser.parse_args()
    try:
        git = verify(Pins(*(getattr(arguments, f"{name}_version") for name in Pins._fields)))
    except TemplateAssertionError as error:
        parser.exit(1, f"FAIL branch template: {error}\n")
    print(f"PASS branch template: pinned tools, Git {git}, connect help, Chromium sandbox, user, PATH, "
          "credentials and sudo")


if __name__ == "__main__":
    main()
