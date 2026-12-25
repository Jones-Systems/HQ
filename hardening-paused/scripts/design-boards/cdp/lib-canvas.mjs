import { chrome, serve, center } from './cdp.mjs';
export const D='/tmp/claude-0/s/438329747010/scratchpad/design-boards/';
export async function open(dest = 'review/canvas', dist = 'preview-dist') {
  const site = await serve(D + dist);
  const p = await chrome();
  await p.send('Page.navigate', { url: site.url });
  await p.waitFor(`!!window.__hqdPreview && document.querySelectorAll('button').length > 5`);
  await p.evaluate(`window.__hqdPreview.shell.destinations.design = ${JSON.stringify(dest)}; window.__hqdPreview.shell.setAppearance('dark')`);
  await p.sleep(900);
  const sel = {
    field: (label) => `document.querySelector('.hq-inspector input[aria-label=${JSON.stringify(label)}]')`,
    node: (id) => `document.querySelector('[data-node-id=${JSON.stringify(id)}]')`,
  };
  const click = async (s) => { const c = await p.evaluate(center(s)); await p.click(c.x, c.y); };
  const frame = (id) => p.evaluate(`(() => { const s = ${sel.node(id)}.style; return [s.left, s.top, s.width, s.height].join(' '); })()`);
  const inspector = () => p.evaluate(`({ heading: document.querySelector('.hq-inspector h2')?.textContent, X: ${sel.field('X')}?.value, Y: ${sel.field('Y')}?.value, label: ${sel.field('Frame label')}?.value })`);
  const replace = async (label, text) => { await click(sel.field(label)); await p.evaluate(`${sel.field(label)}.select()`); await p.type(text); };
  return { p, sel, click, frame, inspector, replace, async close() { await p.close(); site.close(); } };
}
