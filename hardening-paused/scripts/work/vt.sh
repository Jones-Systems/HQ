#!/bin/bash
# vt.sh <tree> <paths...>: run only these tests
cd /tmp/claude-0/s/438329747010/scratchpad/work/$1 || exit 1; shift
TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 timeout 300 node_modules/.bin/vitest run "$@" --silent=false --disable-console-intercept=true 2>&1
