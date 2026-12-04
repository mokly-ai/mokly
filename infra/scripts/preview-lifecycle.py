#!/usr/bin/env python3
"""Validate namespace state and invoke PR preview cloud lifecycle operations."""

import base64
import binascii
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import sys

from preview_lifecycle_cloud import delete_dns, upsert_dns
from preview_lifecycle_core import CommandFailure, preview_parts
from preview_lifecycle_gcp import change_iam, delete_objects


PREVIEW_SECRET = "preview-sign-in"
PREVIEW_ROLLOUT_MARKER = "mokly.ai/preview-sign-in-rollout-marker"
PREVIEW_VERIFIER = re.compile(
    rb"\$scrypt\$ln=(?:[1-9]|1[0-6]),r=8,p=[1-8]\$([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})"
)
PREVIEW_SECRET_KEYS = re.compile(r"[a-f0-9]{32}:([A-Za-z0-9_-]{43})")


def load_stdin():
    value = json.load(sys.stdin)
    if not isinstance(value, dict):
        raise ValueError("expected a Kubernetes JSON object")
    return value


def secret_value(secret, name, key):
    if secret.get("kind") != "Secret" or secret.get("metadata", {}).get("name") != name:
        raise ValueError(f"expected Secret/{name}")
    if secret.get("type") != "Opaque":
        raise ValueError(f"Secret/{name} must be Opaque")
    encoded = secret.get("data", {}).get(key)
    if not isinstance(encoded, str):
        raise ValueError(f"Secret/{name} is missing {key}")
    try:
        return base64.b64decode(encoded, validate=True).decode("ascii")
    except (binascii.Error, UnicodeDecodeError) as error:
        raise ValueError(f"Secret/{name} has invalid {key}") from error


def validate_postgres_secret():
    secret = load_stdin()
    password = secret_value(secret, "postgres-credentials", "password")
    url = secret_value(secret, "postgres-credentials", "url")
    if not re.fullmatch(r"[a-f0-9]{64}", password):
        raise ValueError("Secret/postgres-credentials password must be 64 lowercase hex characters")
    expected = f"postgres://mokly:{password}@postgres:5432/mokly?sslmode=disable&connect_timeout=5"
    if url != expected:
        raise ValueError("Secret/postgres-credentials URL does not match its password")


def validate_signing_secret():
    secret = load_stdin()
    key = secret_value(secret, "catalogue-signing-key", "catalogue-signing-key")
    if not re.fullmatch(r"[a-f0-9]{64}", key):
        raise ValueError("Secret/catalogue-signing-key must contain 64 lowercase hex characters")


def write_private(path, value):
    descriptor = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(descriptor, "w") as output:
        output.write(value)


def generate_postgres(directory):
    password = secrets.token_hex(32)
    url = f"postgres://mokly:{password}@postgres:5432/mokly?sslmode=disable&connect_timeout=5"
    write_private(Path(directory) / "password", password)
    write_private(Path(directory) / "url", url)


def generate_signing(directory):
    write_private(Path(directory) / "catalogue-signing-key", secrets.token_hex(32))


def preview_verifier():
    try:
        password = sys.stdin.buffer.read().decode("utf-8").strip()
    except UnicodeDecodeError:
        raise ValueError("preview password must be UTF-8") from None
    if len(password) < 20:
        print("Warning: preview password has fewer than 20 characters.", file=sys.stderr)
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode("utf-8"), salt=salt, n=2**14, r=8, p=5, dklen=32)
    encoded_salt = base64.b64encode(salt).decode("ascii").rstrip("=")
    encoded_hash = base64.b64encode(digest).decode("ascii").rstrip("=")
    sys.stdout.write(f"$scrypt$ln=14,r=8,p=5${encoded_salt}${encoded_hash}")


def valid_preview_verifier(value):
    match = PREVIEW_VERIFIER.fullmatch(value)
    if match is None:
        return False
    for field in match.groups():
        decoded = base64.b64decode(field + b"=" * (-len(field) % 4), validate=True)
        if base64.b64encode(decoded).rstrip(b"=") != field:
            return False
    return True


def ensure_preview_secret_keys(secret):
    data = secret.setdefault("data", {})
    created = "secret-keys" not in data
    if created:
        value = f"{secrets.token_hex(16)}:{secrets.token_urlsafe(32)}"
        data["secret-keys"] = base64.b64encode(value.encode("ascii")).decode("ascii")

    value = secret_value(secret, PREVIEW_SECRET, "secret-keys")
    match = PREVIEW_SECRET_KEYS.fullmatch(value)
    if match is not None:
        padded = (match[1] + "=").encode("ascii")
        if base64.urlsafe_b64encode(base64.urlsafe_b64decode(padded)) == padded:
            return created
    raise ValueError(f"Secret/{PREVIEW_SECRET} has invalid secret-keys")


def prepare_preview_secret(store_result, verifier_path, manifest_path):
    current = sys.stdin.read()
    secret = json.loads(current) if current else {
        "apiVersion": "v1",
        "kind": "Secret",
        "metadata": {"name": PREVIEW_SECRET},
        "type": "Opaque",
    }
    if secret.get("kind") != "Secret" or secret["metadata"].get("name") != PREVIEW_SECRET:
        raise ValueError(f"expected Secret/{PREVIEW_SECRET}")
    added_keys = ensure_preview_secret_keys(secret)
    annotations = secret["metadata"].setdefault("annotations", {})
    data = secret["data"]
    stored = data.get(PREVIEW_SECRET)

    desired = stored if store_result == "unavailable" else None
    if store_result == "read":
        verifier = Path(verifier_path).read_bytes()
        if valid_preview_verifier(verifier):
            desired = base64.b64encode(verifier).decode("ascii")
        else:
            print("::warning::mkc-preview-sign-in-password contains an invalid preview verifier.", file=sys.stderr)
    if stored != desired:
        if desired is None:
            del data[PREVIEW_SECRET]
        else:
            data[PREVIEW_SECRET] = desired
        annotations[PREVIEW_ROLLOUT_MARKER] = secrets.token_hex(32)
    if added_keys or stored != desired:
        write_private(Path(manifest_path), json.dumps(secret))

    marker = annotations.get(PREVIEW_ROLLOUT_MARKER, "")
    print(marker if re.fullmatch(r"[a-f0-9]{64}", marker) else "none")


def helm_revision():
    value = json.load(sys.stdin)
    if not isinstance(value, list) or len(value) > 1:
        raise ValueError("Helm release listing is malformed")
    if not value:
        return
    revision = value[0].get("revision") if isinstance(value[0], dict) else None
    if not isinstance(revision, (str, int)) or not re.fullmatch(r"[1-9][0-9]*", str(revision)):
        raise ValueError("Helm deployed revision is malformed")
    print(revision)


def run(arguments):
    if not arguments:
        raise ValueError("supply a lifecycle command")
    command, *values = arguments
    if command == "validate" and len(values) == 1:
        preview_parts(values[0])
    elif command == "validate-postgres-secret" and not values:
        validate_postgres_secret()
    elif command == "validate-signing-secret" and not values:
        validate_signing_secret()
    elif command == "generate-postgres" and len(values) == 1:
        generate_postgres(values[0])
    elif command == "generate-signing" and len(values) == 1:
        generate_signing(values[0])
    elif command == "preview-verifier" and not values:
        preview_verifier()
    elif command == "prepare-preview-secret" and len(values) == 3 and values[0] in ("read", "missing", "unavailable"):
        prepare_preview_secret(*values)
    elif command == "helm-revision" and not values:
        helm_revision()
    elif command == "dns-upsert" and len(values) == 2:
        upsert_dns(values[0], values[1])
    elif command == "dns-delete" and len(values) == 2:
        delete_dns(values[0], values[1])
    elif command == "iam-upsert" and len(values) == 1:
        change_iam(values[0], True)
    elif command == "iam-remove" and len(values) == 1:
        change_iam(values[0], False)
    elif command == "objects-delete" and len(values) == 1:
        delete_objects(values[0])
    else:
        raise ValueError(f"invalid arguments for {command}")


def main():
    try:
        run(sys.argv[1:])
    except (CommandFailure, KeyError, OSError, ValueError, json.JSONDecodeError) as error:
        print(f"Preview lifecycle failed: {error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
