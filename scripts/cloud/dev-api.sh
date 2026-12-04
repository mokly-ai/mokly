#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/cloud/dev-publication-env.sh
export MKC_DESKTOP_CLIENT="${MKC_DESKTOP_CLIENT:-true}"
if [[ "$MKC_ENV" == development && -z "${MKC_SECRET_KEYS+x}" ]]; then
  mkc_secret_keys_file="$PWD/.context/secret-keys"
  mkc_create_local_secret "$mkc_secret_keys_file" python3 -c \
    'import secrets; print(f"dev-{secrets.token_hex(16)}:{secrets.token_urlsafe(32)}")'
  MKC_SECRET_KEYS=$(cat "$mkc_secret_keys_file")
  export MKC_SECRET_KEYS
fi
umask 077
mkc_preview_file="$PWD/.context/preview-password"
if [[ ! -e "$mkc_preview_file" ]]; then
  mkc_create_local_secret "$mkc_preview_file" python3 -c \
    'import secrets; print(secrets.token_urlsafe(24), end="")'
fi
python3 - "$mkc_preview_file" <<'PY'
from pathlib import Path
import stat
import sys

path = Path(sys.argv[1])
metadata = path.lstat()
if not stat.S_ISREG(metadata.st_mode) or stat.S_IMODE(metadata.st_mode) != 0o600:
    raise SystemExit(".context/preview-password must be a regular mode-0600 file")
PY
MKC_PREVIEW_SIGN_IN_VERIFIER=$(python3 infra/scripts/preview-lifecycle.py preview-verifier < "$mkc_preview_file")
export MKC_PREVIEW_SIGN_IN_VERIFIER
export MKC_PREVIEW_SIGN_IN_EMAIL=preview@mokly.ai
export MKC_PREVIEW_SIGN_IN_PLAN=team
export MKC_BIND="${MKC_BIND:-127.0.0.1:8080}"
export MKC_API_ORIGIN="${MKC_API_ORIGIN:-http://localhost:8080}"
export MKC_MAILER="${MKC_MAILER:-log}"
if [[ $# -eq 0 ]]; then
  set -- serve
fi
if [[ "$1" == preview-seed ]]; then
  mkc_seed_directory="$MKC_FILE_STORE_ROOT/seed/local"
  rm -rf -- "$mkc_seed_directory"
  mkdir -p "$mkc_seed_directory"
  for mkc_seed_input in plan.tar.gz blobs; do
    if [[ -e ".context/seed/catalogue/$mkc_seed_input" ]]; then
      mkdir -p "$mkc_seed_directory/catalogue"
      cp -R ".context/seed/catalogue/$mkc_seed_input" "$mkc_seed_directory/catalogue/"
    fi
  done
  python3 - "$mkc_seed_directory/request.json" "$(git rev-parse HEAD)" <<'PY'
import json
from pathlib import Path
import sys

request = {
    "schemaVersion": 1,
    "environment": "local",
    "revision": sys.argv[2],
    "pullRequest": None,
}
Path(sys.argv[1]).write_text(json.dumps(request) + "\n", encoding="utf-8")
PY
  set -- preview-seed --run local "${@:2}"
fi
exec cargo run --locked -p mkc-api -- "$@"
