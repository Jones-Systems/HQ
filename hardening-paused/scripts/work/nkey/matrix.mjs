// For every focusable control on every Work page: does one N keydown open quick capture, and what is written?
import { writeFileSync } from 'node:fs';
import { open } from './lib.mjs';
const variant = process.argv[2];
const n = (c) => c.replace("if (event.key !== 'n' && event.key !== 'N') return;", "if (!(event.target instanceof Node) || !element.contains(event.target) || (event.key !== 'n' && event.key !== 'N')) return;").replace("element.addEventListener('keydown', onKeyDown);\n    return () => element.removeEventListener('keydown', onKeyDown);\n  }, [root, open]);", "document.addEventListener('keydown', onKeyDown);\n    return () => document.removeEventListener('keydown', onKeyDown);\n  }, [root, open]);");
const b = await open(variant === 'fix' ? { '/capture/DraftsPanel.tsx': n } : {}, 'm-' + variant);
const out = {};
const probe = `(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const sel = 'button, a[href], input, select, textarea, summary, [tabindex], [contenteditable]';
  const name = (e) => (e.tagName.toLowerCase() + ' ' + (e.getAttribute('role') ?? '') + ' [' + (e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 40) + '] ' + String(e.className?.baseVal ?? e.className).split(' ')[0]);
  const visible = (e) => e.getClientRects().length > 0 && !e.disabled && !e.closest('[inert]');
  const list = [...document.querySelectorAll(sel)].filter(visible);
  const rows = []; const shown = 'dialog[open], [role=dialog]:not([hidden])';
  for (const e of list) {
    if (!e.isConnected || !visible(e)) { rows.push([name(e), 'gone']); continue; }
    e.focus(); const at = document.activeElement === e ? '' : ' (focus not taken)';
    const before = window.writes.length;
    e.dispatchEvent(new KeyboardEvent('keydown', { key: 'n', code: 'KeyN', bubbles: true, cancelable: true }));
    await sleep(25);
    const d = document.querySelector(shown);
    rows.push([name(e) + at, d ? 'capture' : '-', JSON.stringify(window.writes.slice(before))]);
    for (let t = 0; t < 60 && document.querySelector(shown); t++) { (document.querySelector(shown).querySelector('input') ?? document.activeElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); await sleep(25); }
    if (document.querySelector(shown)) { rows.push(['STUCK', '']); break; }
  }
  return JSON.stringify(rows);
})()`;
const pages = [['board', 'status=active&n=3'], ['review', 'n=3'], ['calendar', 'n=3&date=2026-10-20&status=active'], ['board/week', 'n=3&date=2026-10-20&status=active'], ['board/by-date', 'n=3&date=2026-10-20&status=active'], ['glance', 'n=3&status=active'], ['list', 'n=3&status=active'], ['timeline', 'n=3&date=2026-10-20&status=active'], ['archive', 'n=3'], ['settings', 'n=3'], ['item/it-0', 'n=3&status=active']];
for (const [page, q] of pages) {
  try { await b.go('page=' + encodeURIComponent(page) + '&' + q, '.wd-domain button'); out[page] = JSON.parse(await b.ev(probe)); }
  catch (error) { out[page] = [['ERROR ' + error.message, '']]; }
}
writeFileSync(`matrix-${variant}.json`, JSON.stringify(out, null, 1));
for (const p in out) console.log(variant, p, out[p].length, 'controls,', out[p].filter(r => r[1] === 'capture').length, 'open capture', out[p][0][0].startsWith('ERROR') ? out[p][0][0] : '');
console.log('page errors', b.errors.length, b.errors.slice(0, 3)); await b.close(); process.exit(0);
