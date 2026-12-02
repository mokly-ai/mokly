#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
: "${MKC_DOMAIN:?Supply the application domain}"
: "${MKC_CATALOGUE_BASE_DOMAIN:?Supply the catalogue base domain}"
export MKC_CATALOGUE_BASE_DOMAIN
[[ $# -gt 0 ]] || { echo 'Supply at least one environment' >&2; exit 1; }
for environment in "$@"; do
  [[ "$environment" =~ ^(production|main-preview|preview-pr-[1-9][0-9]{0,8})$ ]] || { echo 'Invalid environment' >&2; exit 1; }
done
MKC_REVISION=${MKC_REVISION:-$(git rev-parse HEAD)}
export MKC_REVISION
bash infra/scripts/build-api.sh
bash infra/scripts/build-catalogue.sh
for environment in "$@"; do
  layout_output=$(python3 infra/scripts/render-values.py --domain-layout "$environment" "$MKC_DOMAIN")
  mapfile -t layout <<< "$layout_output"
  export EXPO_PUBLIC_MKC_API_ORIGIN="${layout[0]}"
  export EXPO_PUBLIC_MKC_APP_ORIGIN="${layout[1]}"
  bash infra/scripts/build-app.sh
  bash infra/scripts/build-app.sh --pages "$environment"
  mv .context/images/app.tar ".context/images/app-$environment.tar"
done
