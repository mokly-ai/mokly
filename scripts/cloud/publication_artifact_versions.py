"""Receiver artifact versions, read from the Plan fixture of the contract crate.

The fixture holds the envelope, the ownership marker and the index that the
workspace CLI writes. The receiver accepts one version of each artifact. The
dogfood test of the contract crate validates this Plan with the receiver, so
its versions are the versions that the receiver accepts.
"""

import json
from pathlib import Path
import tarfile


_PLAN = Path(__file__).resolve().parents[2] / "crates/mkc-mokly-contract/fixtures/plan.tar.gz"
_ENVELOPE = "mokly-upload.json"
_MARKER = ".mokly-export-artifact"
_INDEX = "mokly-viewer/index.json"


def _schema_versions(plan, names):
    """Return the `schemaVersion` of each named regular file in a gzip tar archive."""
    with tarfile.open(plan, mode="r:gz") as archive:
        members = {member.name: member for member in archive if member.isfile()}
        versions = {}
        for name in names:
            if name not in members:
                raise LookupError(
                    f"{plan} has no {name}. Run cargo xtask mokly-fixtures to regenerate it."
                )
            versions[name] = json.load(archive.extractfile(members[name]))["schemaVersion"]
    return versions


_VERSIONS = _schema_versions(_PLAN, [_ENVELOPE, _MARKER, _INDEX])

ENVELOPE_VERSION: int = _VERSIONS[_ENVELOPE]
INDEX_VERSION: int = _VERSIONS[_INDEX]
MARKER_VERSION: int = _VERSIONS[_MARKER]
