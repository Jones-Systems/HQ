#!/bin/bash
S=/tmp/claude-0/s/438329747010/scratchpad; D=$S/renderer/dd; cd $D
for v in "$@"; do cp $S/renderer/dd-variants/$v/*.tsx modules/design/canvas/src/view/; echo "== $v"
 DEBUG_PRINT_LIMIT=0 NO_COLOR=1 TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run --config modules/design/canvas/vitest.config.ts 2>&1 | grep -E "FAIL|AssertionError|Test Files|Tests |Error:" | sort -u | head -30; done
cp $S/renderer/dd-variants/base/*.tsx modules/design/canvas/src/view/
