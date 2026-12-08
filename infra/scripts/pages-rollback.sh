#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."

: "${CLOUDFLARE_ACCOUNT_ID:?Set CLOUDFLARE_ACCOUNT_ID}"
: "${CLOUDFLARE_API_TOKEN:?Set CLOUDFLARE_API_TOKEN}"
: "${CLOUDFLARE_PROJECT_NAME:?Set CLOUDFLARE_PROJECT_NAME}"

previous_deployment_id="${PAGES_PREVIOUS_DEPLOYMENT_ID:-}"
if [[ -z "$previous_deployment_id" ]]; then
  echo "No previous Pages deployment for $CLOUDFLARE_PROJECT_NAME; nothing to restore"
  exit 0
fi

rollback_url="https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/$CLOUDFLARE_PROJECT_NAME/deployments/$previous_deployment_id/rollback"
curl --fail-with-body --silent --show-error --request POST \
  --header "Authorization: Bearer $CLOUDFLARE_API_TOKEN" \
  --header 'Content-Type: application/json' \
  --data '{}' "$rollback_url" | python3 -c '
import json
import sys

payload = json.load(sys.stdin)
if payload.get("success") is not True:
    raise SystemExit("Cloudflare Pages rollback failed")
'
echo "Restored Pages deployment $previous_deployment_id for $CLOUDFLARE_PROJECT_NAME"
