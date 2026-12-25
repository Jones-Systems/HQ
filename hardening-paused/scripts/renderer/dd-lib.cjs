const { chromium } = require('playwright');
const http = require('node:http'); const fs = require('node:fs'); const path = require('node:path');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
exports.open = async (root, dest = 'review/canvas') => {
  const server = http.createServer((q, r) => { const p = new URL(q.url, 'http://x').pathname; const f = path.join(root, p === '/' ? 'index.html' : p);
    fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': T[path.extname(f)] ?? 'application/octet-stream' }); r.end(b); } }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const load = async () => { await page.goto('about:blank'); await page.goto(url);
    await page.waitForFunction(() => !!window.__hqdPreview && document.querySelectorAll('button').length > 5);
    await page.evaluate((d) => { window.__hqdPreview.shell.destinations.design = d; window.__hqdPreview.shell.setAppearance('dark'); }, dest);
    await page.waitForTimeout(700); };
  await load();
  return { page, browser, errors, load, version: browser.version(), close: async () => { await browser.close(); server.close(); } };
};
