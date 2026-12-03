#!/usr/bin/env bash
# Usage: run-build.sh LABEL REPO_DIR [extra mokly args...]
# Runs one cold `mokly build --base 9d94cdcc` in a systemd user unit with the
# shared-context memory limits, a fresh XDG_CACHE_HOME, and a 1 s memory sampler.
set -u
label="$1"; repo="$2"; shift 2
export XDG_RUNTIME_DIR=/run/user/1000
work=/home/user/work/runs/$label
rm -rf "$work"; mkdir -p "$work"
cache="$work/cache"; out="mokly-static/$label"; rm -rf "$repo/$out"; mkdir -p "$cache"
( while true; do
    printf '%s %s %s\n' "$(date +%s)" \
      "$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)" \
      "$(awk '/SwapTotal/{t=$2}/SwapFree/{f=$2}END{print int((t-f)/1024)}' /proc/meminfo)"
    sleep 1
  done ) > "$work/mem.log" &
sampler=$!
start=$(date +%s.%N)
systemd-run --user --unit="mokly-$label" --wait --collect \
  -p MemoryMax=6800M -p MemorySwapMax=1500M \
  --working-directory="$repo" \
  --setenv=PATH="$PATH" --setenv=HOME="$HOME" \
  --setenv=XDG_CACHE_HOME="$cache" \
  ${MOKLY_RESEARCH_DUMP:+--setenv=MOKLY_RESEARCH_DUMP="$MOKLY_RESEARCH_DUMP"} \
  ${RESEARCH_PROBE_DIR:+--setenv=RESEARCH_PROBE_DIR="$RESEARCH_PROBE_DIR"} \
  ${PROBE_NODE_OPTIONS:+--setenv=NODE_OPTIONS="$PROBE_NODE_OPTIONS"} \
  /bin/bash -c "./node_modules/.bin/mokly build --config mokly.config.json --base 9d94cdcc --out '$out' $* > '$work/stdout.log' 2> '$work/stderr.log'; echo EXIT=\$? > '$work/exit.txt'" \
  > "$work/systemd.log" 2>&1
end=$(date +%s.%N)
kill $sampler 2>/dev/null
printf 'wall_s=%.1f\n' "$(echo "$end - $start" | bc)" > "$work/wall.txt"
cat "$work/exit.txt" "$work/wall.txt"
awk 'NR==1||$2<min{min=$2} $3>max{max=$3} END{print "min_mem_available_mib=" min, "max_swap_mib=" max+0}' "$work/mem.log"
grep -E "Memory peak|Memory swap peak|CPU time" "$work/systemd.log"
