#!/usr/bin/env bash
# Builds index.html + app.css + app.js from src/ (no network, no dependencies).
# The page ships a Content-Security-Policy meta with style-src 'self' and script-src 'self':
# no inline <style>, no inline <script>, and no style="" attributes in markup. Geometry is written through CSSOM
# (element.style.cssText from data-css, see hydrate() in src/90-main.js), which CSP allows.
set -euo pipefail
cd "$(dirname "$0")"
cat src/00-hq-tokens.css src/01-hq-palettes.css src/02-hq-motion.css src/03-proposed-tokens.css src/04-r2-tokens.css src/10-app.css src/12-r2.css > app.css
cat src/20-core.js src/3*.js src/4*.js src/5*.js src/6*.js src/7*.js src/80-gallery.js src/90-main.js > app.js
cat > index.html <<'HTML'
<!doctype html>
<html lang="en" data-theme="light" data-palette="graphite">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self'; script-src 'self'; img-src 'self' data:">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Drafting Table r2</title>
<link rel="stylesheet" href="app.css">
</head>
<body>
<div id="app"></div>
<script src="app.js"></script>
</body>
</html>
HTML
node --check app.js
echo "JS syntax OK"
if grep -n 'style="' app.js >/dev/null; then echo "FAIL: style attribute in markup strings"; grep -c 'style="' app.js; exit 1; else echo "no style= attributes in markup strings"; fi
echo "built index.html, app.css ($(wc -c < app.css) bytes), app.js ($(wc -c < app.js) bytes)"
