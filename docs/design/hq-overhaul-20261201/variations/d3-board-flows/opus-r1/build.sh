#!/usr/bin/env bash
# Assembles the self-contained index.html from src/ (no network, no dependencies).
set -euo pipefail
cd "$(dirname "$0")"
{
  printf '<!doctype html>\n<html lang="en" data-theme="light" data-palette="graphite">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
  printf '<title>Drafting Table · D3 board and flows · opus-r1</title>\n<style>\n'
  cat src/00-hq-tokens.css src/01-hq-palettes.css src/02-hq-motion.css src/03-proposed-tokens.css src/10-app.css
  printf '</style>\n</head>\n<body>\n<div id="app"></div>\n<script>\n'
  cat src/20-core.js src/[3-7]*.js src/80-gallery.js src/90-main.js
  printf '</script>\n</body>\n</html>\n'
} > index.html
sed -n '/^<script>$/,/^<\/script>$/p' index.html | sed '1d;$d' > "${TMPDIR:-/tmp}/dt-opus-r1-check.js"
node --check "${TMPDIR:-/tmp}/dt-opus-r1-check.js" && echo "JS syntax OK"
echo "built index.html ($(wc -c < index.html) bytes)"
