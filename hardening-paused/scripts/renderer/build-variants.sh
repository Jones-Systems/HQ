#!/bin/bash
# Builds the Design preview once per canvas variant, in the scratch copy.
S=/tmp/claude-0/s/438329747010/scratchpad; D=$S/renderer/dd
for v in "$@"; do
  cp $S/renderer/dd-variants/$v/*.tsx $D/modules/design/canvas/src/view/
  (cd $D && node_modules/.bin/vite build --config modules/design/preview/vite.config.ts --outDir $S/renderer/dd-dist/$v --emptyOutDir --logLevel warn) || exit 1
done
cp $S/renderer/dd-variants/base/*.tsx $D/modules/design/canvas/src/view/
