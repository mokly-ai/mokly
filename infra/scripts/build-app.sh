#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
revision=${MKC_REVISION:-$(git rev-parse HEAD)}
[[ "$revision" =~ ^[0-9a-f]{40}$ ]] || { echo 'Expected a full Git revision' >&2; exit 1; }
: "${EXPO_PUBLIC_MKC_API_ORIGIN:?Supply the API origin baked into the app}"
: "${EXPO_PUBLIC_MKC_APP_ORIGIN:?Supply the app origin baked into the app}"
: "${MKC_CATALOGUE_BASE_DOMAIN:?Supply the catalogue base domain baked into the app}"

build_app() {
  buildctl build --frontend dockerfile.v0 \
    --local context=. --local dockerfile=infra/docker \
    --opt filename=app.Dockerfile \
    --opt "build-arg:MKC_BUILD_SHA=$revision" \
    --opt "build-arg:EXPO_PUBLIC_MKC_API_ORIGIN=$EXPO_PUBLIC_MKC_API_ORIGIN" \
    --opt "build-arg:EXPO_PUBLIC_MKC_APP_ORIGIN=$EXPO_PUBLIC_MKC_APP_ORIGIN" \
    --opt "build-arg:MKC_CATALOGUE_BASE_DOMAIN=$MKC_CATALOGUE_BASE_DOMAIN" \
    --opt platform=linux/amd64 "$@"
}

if [[ $# -eq 0 ]]; then
  mkdir -p .context/images
  build_app --output type=docker,dest=.context/images/app.tar
  exit
fi
if [[ $# -ne 2 || $1 != --pages || ! $2 =~ ^[a-z0-9][a-z0-9-]*$ ]]; then
  echo 'Usage: build-app.sh [--pages OUTPUT_NAME]' >&2
  exit 2
fi
mkdir -p .context/app
output=".context/app/$2"
temporary=$(mktemp -d "$output.XXXXXX")
trap 'rm -rf -- "$temporary"' EXIT
build_app --opt target=pages --output "type=local,dest=$temporary"
rm -rf -- "$output"
mv -T -- "$temporary" "$output"
