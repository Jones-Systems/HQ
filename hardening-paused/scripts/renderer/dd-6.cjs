const { open } = require('./dd-lib.cjs');
(async () => { for (const v of process.argv.slice(2)) { const c = await open(`${__dirname}/dd-dist/${v}`); const { page } = c; const F = (l) => page.locator(`.hq-inspector input[aria-label="${l}"]`);
  const t = async (l, x) => { await F(l).click(); await page.keyboard.press('Control+A'); await page.keyboard.type(x); await page.keyboard.press('Enter'); await page.waitForTimeout(60); return F(l).inputValue(); };
  console.log('==', v); await page.mouse.click(700, 800);
  for (const x of ['600', '8.4', '16', '16.0']) console.log('  grid', x, '-> field', await t('Grid size', x), '| toasts/alerts', await page.locator('[role=alert]').count());
  await page.locator('[data-node-id="item-a"]').click();
  for (const [l, x] of [['X', '99999999'], ['X', '80.123'], ['W', '99999999'], ['Y', '1e400']]) console.log('  frame', l, x, '-> field', await t(l, x), '| style', await page.locator('[data-node-id="item-a"]').evaluate((e) => [e.style.left, e.style.top, e.style.width].join(' ')));
  await c.close(); } })();
