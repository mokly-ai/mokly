#!/usr/bin/env bash
export XDG_RUNTIME_DIR=/run/user/1000
work=/home/user/work/runs/c709-env
rm -rf "$work" /home/user/work/c709/mokly-static/c709-env; mkdir -p "$work/cache"
start=$(date +%s)
systemd-run --user --unit=mokly-c709-env --wait --collect -p MemoryMax=6800M -p MemorySwapMax=1500M \
  --working-directory=/home/user/work/c709 --setenv=PATH="$PATH" --setenv=HOME="$HOME" \
  --setenv=XDG_CACHE_HOME="$work/cache" --setenv=TZ=Pacific/Auckland --setenv=LANG=de_DE.UTF-8 \
  /bin/bash -c "./node_modules/.bin/mokly build --config mokly.config.json --no-changes --out mokly-static/c709-env > '$work/stdout.log' 2> '$work/stderr.log'; echo EXIT=\$? > '$work/exit.txt'" > "$work/systemd.log" 2>&1
echo "wall_s=$(( $(date +%s) - start ))" > "$work/wall.txt"
cat "$work/exit.txt" "$work/wall.txt"
