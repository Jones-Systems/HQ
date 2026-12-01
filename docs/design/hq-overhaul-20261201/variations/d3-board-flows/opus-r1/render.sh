#!/usr/bin/env bash
# Serial headless renders: ./render.sh [screen ...]   (default: every screen, light + dark Warm Graphite)
# Extra: PALETTE=harbor ./render.sh canvas  -> renders/canvas-dark-harbor.png
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"
ALL="canvas canvas-multi canvas-drag canvas-connect shortcuts flow-board flow-player flow-storyboard flow-outline compare-swipe compare-overlay compare-strip compare-matrix components component-detail references reference-graph states-a states-b sheet-canvas sheet-connectors motion"
SCREENS="${*:-$ALL}"
PAL="${PALETTE:-graphite}"
THEMES="${THEMES:-light dark}"
mkdir -p renders
for s in $SCREENS; do
  for t in $THEMES; do
    if [ "$PAL" = "graphite" ]; then out="renders/${s}-${t}.png"; else out="renders/${s}-${t}-${PAL}.png"; fi
    [ "$t" = "light" ] && [ "$PAL" != "graphite" ] && continue
    chromium --headless=new --disable-gpu --hide-scrollbars --no-sandbox --force-device-scale-factor=1 --window-size=1440,900 \
      --virtual-time-budget=1500 --screenshot="$out" "file://${ROOT}/index.html?theme=${t}&palette=${PAL}&screen=${s}" >/dev/null 2>&1
    echo "rendered $out"
  done
done
