#!/usr/bin/env bash
# Serial headless renders: ./render.sh [screen ...]. Wide screens 1440x900, narrow 760x560 (-narrow- in the name), decisions light only.
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"
THEMES="${THEMES:-light dark}"
mkdir -p renders
shot() { # id theme w h out
  chromium --headless=new --disable-gpu --hide-scrollbars --no-sandbox --force-device-scale-factor=1 --window-size="$3,$4" \
    --virtual-time-budget=1500 --screenshot="$5" "file://${ROOT}/index.html?theme=$2&palette=graphite&screen=$1" >/dev/null 2>&1
  echo "rendered $5"
}
for s in "$@"; do
  case "$s" in
    d1|d3|d7) shot "$s" light 1440 900 "renders/${s}-board-light.png" ;;
    *-narrow) base="${s%-narrow}"; for t in $THEMES; do shot "$s" "$t" 760 560 "renders/${base}-narrow-${t}.png"; done ;;
    forced) echo "forced: use node forced.mjs" ;;
    *) for t in $THEMES; do shot "$s" "$t" 1440 900 "renders/${s}-${t}.png"; done ;;
  esac
done
