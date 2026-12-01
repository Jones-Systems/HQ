#!/usr/bin/env bash
# Renders every Threadline screen at 1440x900, one Chromium at a time (the host is shared).
# Usage, from this directory:  ./render.sh            all screens, light and dark (Warm Graphite)
#                              ./render.sh board      one screen, light and dark
set -u
cd "$(dirname "$0")"
here="$(pwd)"
screens=(board board-multi board-drag board-connect board-shortcuts flow-board flow-map flow-player
  compare-side compare-swipe compare-diff compare-overlay components component-detail references reference-graph
  states-1 states-2 sheet-nodes sheet-connectors sheet-controls sheet-inspector motion)
[ "$#" -gt 0 ] && screens=("$@")
shot() { # name, query, output
  timeout 90 chromium --headless=new --disable-gpu --hide-scrollbars --no-first-run --force-device-scale-factor=1 \
    --window-size=1440,900 --virtual-time-budget=1500 --screenshot="renders/$3.png" \
    "file://$here/index.html?screen=$1&$2" >/dev/null 2>&1 || echo "FAILED $3"
}
mkdir -p renders
for s in "${screens[@]}"; do
  shot "$s" "theme=light" "$s-light"
  shot "$s" "theme=dark&palette=graphite" "$s-dark"
done
if [ "$#" -eq 0 ]; then
  for p in slate harbor sage; do shot board "theme=dark&palette=$p" "board-dark-$p"; done
  shot flow-map "theme=dark&palette=harbor" "flow-map-dark-harbor"
fi
ls renders | wc -l
