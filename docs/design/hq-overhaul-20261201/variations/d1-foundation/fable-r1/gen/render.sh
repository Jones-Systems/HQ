#!/bin/sh
# Renders one board at 1440x900. Usage: sh gen/render.sh <screen> <light|dark> [palette]   (serial; one Chromium at a time)
cd "$(dirname "$0")/.." || exit 1
screen="$1"; theme="$2"; palette="$3"
name="$screen-$theme"; query="theme=$theme&screen=$screen"
if [ -n "$palette" ]; then name="$screen-$theme-$palette"; query="$query&palette=$palette"; fi
chromium --headless=new --disable-gpu --hide-scrollbars --no-first-run --virtual-time-budget=2500 --window-size=1440,900 \
  --screenshot="renders/$name.png" "file://$(pwd)/index.html?$query" >/dev/null 2>&1
ls -la "renders/$name.png" | awk '{print $5, $9}'
