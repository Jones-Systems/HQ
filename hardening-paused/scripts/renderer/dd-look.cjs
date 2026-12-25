const { open } = require('./dd-lib.cjs');
(async () => { const c = await open(process.argv[2]); try {
  console.log(c.version);
  console.log(JSON.stringify(await c.page.evaluate(() => ({ nodes: [...document.querySelectorAll('[data-node-id]')].map((n) => { const b = n.getBoundingClientRect(); return [n.dataset.nodeId, n.getAttribute('style')?.slice(0, 140), n.className, Math.round(b.x), Math.round(b.y), Math.round(b.width), Math.round(b.height)]; }),
    inputs: [...document.querySelectorAll('input,textarea,[contenteditable]')].map((n) => [n.getAttribute('aria-label'), n.placeholder, n.type, n.closest('.hq-canvas') !== null]), links: document.querySelectorAll('[data-link-id]').length, insp: document.querySelector('.hq-inspector')?.innerText.slice(0, 200) })), null, 1));
  await c.page.click('[data-node-id="item-a"]');
  console.log(JSON.stringify(await c.page.evaluate(() => ({ insp: document.querySelector('.hq-inspector')?.innerText.slice(0, 200), inputs: [...document.querySelectorAll('input,textarea')].map((n) => [n.getAttribute('aria-label'), n.value, n.closest('.hq-canvas') !== null]), handles: document.querySelectorAll('[data-resize-handle]').length, active: document.activeElement.outerHTML.slice(0, 200) })), null, 1));
  await c.page.screenshot({ path: __dirname + '/dd-look.png' });
} finally { await c.close(); } })();
