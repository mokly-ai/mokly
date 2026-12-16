#!/bin/sh
if [ "$1" = "--version" ]; then
    printf '%s\n' 'codex-cli @CODEX_VERSION@'
    exit 0
fi
exit 1
