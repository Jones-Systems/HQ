const { chromium } = require('playwright'); const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
(async () => { const browser = await chromium.launch(); try { for (const tree of process.argv.slice(2)) for (const reduce of [false, true]) {
  const root = __dirname + '/dd2-dist/' + tree;
  const server = http.createServer((q, r) => { const p = new URL(q.url, 'http://x').pathname; fs.readFile(path.join(root, p === '/' ? 'index.html' : p), (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': T[path.extname(p === '/' ? 'a.html' : p)] ?? 'application/octet-stream' }); r.end(b); } }); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 }, reducedMotion: reduce ? 'reduce' : 'no-preference' });
  await page.goto(`http://127.0.0.1:${server.address().port}/`); await page.waitForFunction(() => window.ready === true);
  await page.evaluate(() => controller.openProject(controller.getSnapshot().registry.projects[0].id));
  const active = () => page.evaluate(() => { const a = document.activeElement; return a.tagName + ':' + (a.getAttribute('placeholder') ?? a.getAttribute('data-version') ?? a.getAttribute('aria-label') ?? a.textContent.slice(0, 24)); });
  const B = (t) => page.locator('.hqp-add-actions button', { hasText: t }).first();
  await B('Add version').waitFor(); const out = [];
  for (const name of ['Add view', 'Add version']) for (const how of ['Escape', 'Cancel']) {
    await B(name).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400); const open = await active();
    if (how === 'Escape') await page.keyboard.press('Escape'); else { await page.locator('.hqp-form button', { hasText: 'Cancel' }).focus(); await page.keyboard.press('Enter'); }
    await page.waitForTimeout(700); out.push(`${name}/${how}: open=${open} closed=${await active()}`); }
  // opened from a view group's own button, and reopened for another view
  const own = page.locator('.hqp-detail-body button', { hasText: /version/i }); const n = await own.count();
  if (n) { await own.first().focus(); const t = await active(); await page.keyboard.press('Enter'); await page.waitForTimeout(400); await page.keyboard.press('Escape'); await page.waitForTimeout(700); out.push(`group button (${n}) ${t}: closed=${await active()}`); }
  await B('Add version').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400); await page.keyboard.type('Second pass'); await page.keyboard.press('Escape'); await page.waitForTimeout(700); await B('Add version').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  out.push('reopened form is blank: ' + (await page.locator('.hqp-form input').first().inputValue() === '') + ', focus ' + await active());
  await page.keyboard.type('Added one'); await page.keyboard.press('Enter'); await page.waitForTimeout(800); out.push('after adding: ' + await active());
  // reopen during the exit
  await B('Add version').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400); await page.keyboard.type('abc'); await page.keyboard.press('Escape'); await page.waitForTimeout(40); await B('Add version').focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  out.push('reopened mid-exit: focus ' + await active() + ', value "' + await page.locator('.hqp-form input').first().inputValue().catch(() => '(closed)') + '"');
  console.log(`== ${tree}${reduce ? ' reduced motion' : ''}\n  ` + out.join('\n  ')); await page.close(); server.close(); } } finally { await browser.close(); } })();
