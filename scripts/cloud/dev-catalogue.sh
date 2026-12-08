#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../.."
source scripts/cloud/dev-publication-env.sh
export MKC_DESKTOP_CLIENT="${MKC_DESKTOP_CLIENT:-true}"
# `npm run build` writes the probe; without it the server serves uploaded probes.
export MKC_FRAME_PROBE_FILE="${MKC_FRAME_PROBE_FILE:-$PWD/packages/frame/dist/browser/frame-probe.js}"
exec cargo run --locked -p mkc-catalogue-server -- serve
