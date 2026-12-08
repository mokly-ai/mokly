#!/usr/bin/env bash
# Deploy one PR preview's app build to its branch pr-N of mokly-app-preview.
#
# The build comes from the unprivileged PR build job, so this trusted script
# deploys it unchanged only when it holds static files alone and its build
# configuration names the preview's origins and the tested revision.
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $# -eq 2 ]] || {
  echo 'preview-pages-deploy.sh requires one preview-pr-N environment and one build folder' >&2
  exit 1
}
[[ "$1" =~ ^preview-pr-([1-9][0-9]{0,8})$ ]] || {
  echo 'This command accepts only preview-pr-N' >&2
  exit 1
}
environment=$1
branch="pr-${BASH_REMATCH[1]}"
build=$2
: "${MKC_REVISION:?Supply the tested revision}"
: "${MKC_DOMAIN:?Supply the application domain}"
: "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID}"
: "${CLOUDFLARE_API_TOKEN:?Set CLOUDFLARE_API_TOKEN}"
[[ "$MKC_REVISION" =~ ^[0-9a-f]{40}$ ]] || { echo 'Expected a full Git revision' >&2; exit 1; }
[[ -d "$build" ]] || { echo "The app Pages build folder $build does not exist." >&2; exit 1; }

if [[ -n "$(find "$build" ! -type d ! -type f -print -quit)" || -e "$build/_worker.js" ]]; then
  echo 'The app Pages build must contain only static files.' >&2
  exit 1
fi

layout_output=$(python3 infra/scripts/render-values.py --domain-layout "$environment" "$MKC_DOMAIN")
mapfile -t layout <<< "$layout_output"
python3 - "$build/build-config.json" "${layout[0]}" "${layout[1]}" "$MKC_REVISION" <<'PY'
import json
import sys

path, api_origin, app_origin, revision = sys.argv[1:]
expected = {"apiOrigin": api_origin, "appOrigin": app_origin, "revision": revision}
try:
    with open(path, encoding="utf-8") as source:
        configuration = json.load(source)
except (OSError, UnicodeDecodeError, ValueError):
    configuration = None
if not isinstance(configuration, dict):
    raise SystemExit("The app Pages build has no readable build-config.json.")
wrong = [name for name, value in expected.items() if configuration.get(name) != value]
if wrong:
    raise SystemExit(
        "The app Pages build configuration does not name this preview's " + ", ".join(wrong) + "."
    )
PY

npx --no-install wrangler pages deploy "$build" --project-name mokly-app-preview \
  --branch "$branch" --commit-hash "$MKC_REVISION"
