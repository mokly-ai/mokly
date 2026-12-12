#!/usr/bin/env bash
# Shared local settings sourced by the API and catalogue launchers.
set -euo pipefail

mkc_create_local_secret() (
  local path="$1"
  shift
  if [[ -f "$path" ]]; then
    return 0
  fi

  local temporary
  temporary=$(mktemp "$path.XXXXXX")
  trap 'rm -- "$temporary"' EXIT
  chmod 600 "$temporary"
  "$@" > "$temporary"
  ln "$temporary" "$path" 2>/dev/null || test -f "$path"
)

export MKC_ENV="${MKC_ENV:-development}"
export MKC_DATABASE_URL="${MKC_DATABASE_URL:-postgres://postgres:postgres@localhost/mkc_test}"
export MKC_APP_ORIGIN="${MKC_APP_ORIGIN:-http://localhost:8081}"
export MKC_CATALOGUE_ORIGIN="${MKC_CATALOGUE_ORIGIN:-http://localhost:8082}"
export MKC_CATALOGUE_BIND="${MKC_CATALOGUE_BIND:-127.0.0.1:8082}"
export MKC_FILE_STORE="${MKC_FILE_STORE:-local}"
export MKC_FILE_STORE_ROOT="${MKC_FILE_STORE_ROOT:-$PWD/.context/blobs}"
mkdir -p .context
chmod 700 .context
if [[ -z "${MKC_CATALOGUE_SIGNING_KEY:-}" ]]; then
  mkc_key_file="$PWD/.context/catalogue-signing-key"
  mkc_create_local_secret "$mkc_key_file" python3 -c 'import secrets; print(secrets.token_hex(32))'
  export MKC_CATALOGUE_SIGNING_KEY
  MKC_CATALOGUE_SIGNING_KEY=$(cat "$mkc_key_file")
fi
export RUSTC_WRAPPER="${RUSTC_WRAPPER:-}"
