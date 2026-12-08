#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

: "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID}"
: "${CLOUDFLARE_API_TOKEN:?Set CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_PROJECT_NAME:?Set CLOUDFLARE_PROJECT_NAME}"
: "${PAGES_BRANCH:?Set PAGES_BRANCH}"
: "${PAGES_DIRECTORY:?Set PAGES_DIRECTORY}"
: "${MKC_REVISION:?Set MKC_REVISION}"
: "${GITHUB_OUTPUT:?Set GITHUB_OUTPUT}"

project_url="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$CLOUDFLARE_PROJECT_NAME"
previous_deployment_id="$({
  curl --fail-with-body --silent --show-error \
    --header "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
    --header 'Content-Type: application/json' \
    "$project_url"
} | python3 -c '
import json
import sys

payload = json.load(sys.stdin)
if payload.get("success") is not True:
    raise SystemExit("Cloudflare Pages project lookup failed")
deployment = payload.get("result", {}).get("canonical_deployment")
if isinstance(deployment, dict):
    deployment = deployment.get("id")
if deployment is not None and not isinstance(deployment, str):
    raise SystemExit("Cloudflare Pages project returned an invalid canonical deployment")
print(deployment or "")
')"
printf 'previous_deployment_id=%s\n' "$previous_deployment_id" >> "$GITHUB_OUTPUT"

npx --no-install wrangler pages deploy "$PAGES_DIRECTORY" \
  --project-name "$CLOUDFLARE_PROJECT_NAME" --branch "$PAGES_BRANCH"
echo 'deployed=true' >> "$GITHUB_OUTPUT"
