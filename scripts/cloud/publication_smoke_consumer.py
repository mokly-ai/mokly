"""One isolated npm installation for published CLI builds and captures."""

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
import re
import subprocess

from publication_smoke_fixture import cli_result, fixture_environment


@dataclass(frozen=True)
class PublishedCli:
    installation: Path
    executable: Path
    version: str


REGISTRY = "--registry=https://registry.npmjs.org"
LOOKUP = ["npm", "view", REGISTRY, "--json", "@mokly/mokly@latest", "version", "time"]
# A release of several packages, such as Babel's, publishes them one after
# another over minutes. A dependency that is younger than this can belong to a
# release that npm has not finished publishing.
SETTLED = timedelta(hours=1)


def _latest_release(installation, environment):
    """The version that npm `latest` names now, and the time npm published it."""
    result = subprocess.run(
        LOOKUP, cwd=installation, env=environment, capture_output=True, text=True, timeout=120,
    )
    if result.returncode:
        raise AssertionError("Published CLI lookup failed:\n" + cli_result(result))
    try:
        metadata = json.loads(result.stdout)
        version = metadata["version"]
        return version, datetime.fromisoformat(metadata["time"][version])
    except (ValueError, KeyError, TypeError) as error:
        raise AssertionError("Published CLI lookup returned no publish time:\n" + cli_result(result)) from error


def _cutoff(published, now):
    """The newest publish time that the install admits, in npm's UTC form."""
    cutoff = max(published, now - SETTLED).astimezone(timezone.utc)
    return cutoff.isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _release(version):
    """A SemVer release as numbers, without its pre-release or build part."""
    return tuple(int(part) for part in re.split(r"[-+]", version, maxsplit=1)[0].split("."))


def minimum_cli_version(root):
    """The cloud's CLI floor, `MIN_MOKLY_VERSION` of the build sandbox."""
    source = (root / "crates/mkc-build-sandbox/src/versions.rs").read_text(encoding="utf8")
    match = re.search(r'pub const MIN_MOKLY_VERSION: &str = "([^"]+)";', source)
    if not match:
        raise AssertionError("MIN_MOKLY_VERSION is missing from the build sandbox")
    return match.group(1)


def install_published_cli(workspace, now=None, floor=None):
    """
    Install npm `latest` in its own prefix. With a `floor`, return nothing
    when `latest` is below it, because the cloud refuses that release until
    the first release at the floor ships.
    """
    installation = workspace / "consumer"
    installation.mkdir(parents=True)
    (installation / "package.json").write_text(json.dumps({"private": True, "type": "module"}) + "\n")
    environment = fixture_environment(workspace)
    version, published = _latest_release(installation, environment)
    if floor is not None and _release(version) < _release(floor):
        print(f"Published CLI @mokly/mokly@{version} is below the cloud floor {floor}")
        return None
    # The install admits only packages published an hour ago or earlier, so a
    # third-party release that npm finishes within that hour cannot be half
    # present. The CLI publishes last in its own release, so the cutoff never
    # falls before any package of that release.
    cutoff = _cutoff(published, now or datetime.now(timezone.utc))
    result = subprocess.run([
        "npm", "install", "--prefix", str(installation), "--workspaces=false",
        "--ignore-scripts", "--no-audit", "--no-fund", REGISTRY, "--before=" + cutoff,
        "@mokly/mokly@" + version, "react@19", "react-dom@19",
    ], cwd=installation, env=environment, capture_output=True, text=True, timeout=480)
    if result.returncode:
        raise AssertionError("Published CLI installation failed:\n" + cli_result(result))
    package = installation / "node_modules/@mokly/mokly"
    boundary = installation.resolve()
    message = "Published CLI is linked or outside its isolated installation"
    if package.is_symlink() or not package.resolve().is_relative_to(boundary):
        raise AssertionError(message)
    metadata = json.loads((package / "package.json").read_bytes())
    executable = package / metadata["bin"]["mokly"]
    if executable.is_symlink() or not executable.resolve().is_relative_to(boundary):
        raise AssertionError(message)
    if not executable.is_file():
        raise AssertionError("Published CLI executable is missing from its isolated installation")
    print("Published CLI installed: @mokly/mokly@" + metadata["version"])
    return PublishedCli(installation, executable, metadata["version"])


def workspace_cli(root):
    """Use the built workspace executable while the cloud build runner's CLI floor predates a release that this receiver accepts."""
    package = root / "packages/mokly"
    metadata = json.loads((package / "package.json").read_bytes())
    executable = package / metadata["bin"]["mokly"]
    if not executable.is_file() or not (package / "dist/shim.mjs").is_file():
        raise AssertionError("Missing workspace Mokly CLI; run npm run build")
    print("Workspace CLI used: @mokly/mokly@" + metadata["version"])
    return PublishedCli(root, executable, metadata["version"])
