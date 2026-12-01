#!/bin/sh
# Renders every Meridian screen to renders/, one Chromium at a time (the host is shared).
# Run from anywhere:  sh render.sh            all screens
#                     sh render.sh motion     only screens whose name contains "motion"
# Set EXTRA=--no-sandbox only if Chromium will not start without it.
set -eu
cd "$(dirname "$0")"
BASE="file://$(pwd)/index.html"
CHROME="${CHROME:-/usr/bin/chromium}"
ONLY="${1:-}"
mkdir -p renders

shot() { # file name, screen, theme, palette, window size
  case "$1" in *"$ONLY"*) ;; *) return 0 ;; esac
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size="$5" --virtual-time-budget=4000 ${EXTRA:-} \
    --screenshot="renders/$1.png" "$BASE?screen=$2&theme=$3&palette=$4" >/dev/null 2>&1
  echo "renders/$1.png"
}

# Required screens, then the extra ones, each in light and in dark (Warm Graphite, the default dark palette).
for screen in shell-design shell-social shell-work shell-narrow palette settings-overview settings-appearance \
              getting-started panels states motion \
              shell-design-compare palette-open settings-updates first-run peek sidebars states-nav states-tabrow states-command; do
  shot "$screen-light" "$screen" light graphite 1440,900
  shot "$screen-dark" "$screen" dark graphite 1440,900
done

# The other three dark palettes.
for palette in slate harbor sage; do
  shot "shell-design-dark-$palette" shell-design dark "$palette" 1440,900
done
shot settings-appearance-dark-harbor settings-appearance dark harbor 1440,900

# The real minimum window, 760 by 560.
for screen in narrow narrow-nav narrow-settings; do
  shot "$screen-light-760" "$screen" light graphite 760,560
  shot "$screen-dark-760" "$screen" dark graphite 760,560
done
