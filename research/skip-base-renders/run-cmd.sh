#!/usr/bin/env bash
# Usage: run-cmd.sh LABEL REPO_DIR -- mokly args...
# Runs one cold mokly command in a systemd user unit with a fresh XDG_CACHE_HOME.
set -u
label="$1"; repo="$2"; shift 3
export XDG_RUNTIME_DIR=/run/user/1000
work=/home/user/work/runs/$label
rm -rf "$work"; mkdir -p "$work/cache"
start=$(date +%s.%N)
systemd-run --user --unit="mokly-$label" --wait --collect \
  -p MemoryMax=6800M -p MemorySwapMax=1500M \
  --working-directory="$repo" \
  --setenv=PATH="$PATH" --setenv=HOME="$HOME" \
  --setenv=XDG_CACHE_HOME="$work/cache" \
  ${MOKLY_RESEARCH_DUMP:+--setenv=MOKLY_RESEARCH_DUMP="$MOKLY_RESEARCH_DUMP"} \
  ${RESEARCH_PROBE_DIR:+--setenv=RESEARCH_PROBE_DIR="$RESEARCH_PROBE_DIR"} \
  ${PROBE_NODE_OPTIONS:+--setenv=NODE_OPTIONS="$PROBE_NODE_OPTIONS"} \
  ${EXTRA_ENV:+--setenv=$EXTRA_ENV} \
  /bin/bash -c "./node_modules/.bin/mokly $* > '$work/stdout.log' 2> '$work/stderr.log'; echo EXIT=\$? > '$work/exit.txt'" \
  > "$work/systemd.log" 2>&1
end=$(date +%s.%N)
printf 'wall_s=%.1f\n' "$(echo "$end - $start" | bc)" > "$work/wall.txt"
cat "$work/exit.txt" "$work/wall.txt"
