#!/usr/bin/env bash
# Usage: install-mokly.sh MOKLY_WORKTREE CORE_BINARY CONSUMER_REPO
# Installs a Mokly build over CONSUMER_REPO/node_modules/@mokly.
set -eu
src="$1"; core="$2"; repo="$3"
dest="$repo/node_modules/@mokly"
for pkg in ui model frame viewer; do
  rm -rf "$dest/$pkg/dist"
  cp -r "$src/packages/$pkg/dist" "$dest/$pkg/dist"
  cp "$src/packages/$pkg/package.json" "$dest/$pkg/package.json"
done
for part in dist bin docs; do
  rm -rf "$dest/mokly/$part"
  cp -r "$src/packages/mokly/$part" "$dest/mokly/$part"
done
cp "$src/packages/mokly/package.json" "$src/packages/mokly/config.schema.json" "$dest/mokly/"
cp "$core" "$dest/native-linux-x64-gnu/bin/mokly"
sed -i "s/\"version\": \"[0-9.]*\"/\"version\": \"$(node -p "require('$src/packages/mokly/package.json').version")\"/" "$dest/native-linux-x64-gnu/package.json"
echo "installed: $(cd "$repo" && ./node_modules/.bin/mokly --version)"
