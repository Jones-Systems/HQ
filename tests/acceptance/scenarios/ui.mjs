import assert from 'node:assert/strict';

export function uiDriver(context) {
  const evaluate = expression => context.cdp().evaluate(expression);
  async function click(text, scope = 'body') {
    const candidates = `const root = document.querySelector(${JSON.stringify(scope)}); const buttons = [...(root?.querySelectorAll('button') ?? [])].filter(b => (b.getAttribute('aria-label') ?? b.textContent.trim()) === ${JSON.stringify(text)} && !b.disabled && b.getAttribute('aria-disabled') !== 'true');`;
    await context.until(() => evaluate(`(() => { ${candidates} return buttons.length === 1; })()`), `unique enabled ${text}`);
    assert.equal(await evaluate(`(() => { ${candidates} if (buttons.length !== 1) return false; buttons[0].scrollIntoView({block:'center'}); buttons[0].click(); return true; })()`), true);
  }
  async function fill(label, value) {
    // Match a label by its own text: a descendant textarea's value is DOM text, not label text.
    const found = await evaluate(`(() => { const ownText = l => { const copy = l.cloneNode(true); copy.querySelectorAll('input, textarea, select').forEach(c => c.remove()); return copy.textContent.trim(); }; const labels = [...document.querySelectorAll('label')].filter(l => ownText(l) === ${JSON.stringify(label)}); if (labels.length !== 1) return false; const input = labels[0].control ?? labels[0].querySelector('input, textarea'); if (!input || input.disabled) return false; input.scrollIntoView({block:'center'}); input.focus(); input.select(); return true; })()`);
    assert.equal(found, true, `input ${label}`);
    await context.cdp().send('Input.insertText', { text: value });
    assert.equal(await evaluate('document.activeElement.value'), value);
  }
  async function sources() {
    await click('Settings', 'aside[aria-label="HQ navigation"]');
    // Settings opens on Overview; project sources live under the Projects & Jones category.
    await click('Projects & Jones', 'nav[aria-label="Settings categories"]');
    await context.until(() => evaluate(`!!document.querySelector(${JSON.stringify(SOURCE_PANEL)})`), 'Project sources settings');
  }
  async function readSources(route) {
    assert.ok(['status', 'list'].includes(route));
    const result = await evaluate(`window.hqServices.sources.call(${JSON.stringify(route)}, {})`);
    assert.equal(result?.ok, true, `source ${route} readback`);
    return result.value;
  }
  async function sourceRow(label, state) {
    return context.until(async () => {
      const statuses = await readSources('status');
      const source = statuses.find(item => item.label === label);
      const shown = await evaluate(`(() => { const r = (${SOURCE_ROW})(${JSON.stringify(label)}); return !!r && r.querySelector('.settings-row-status')?.textContent.includes(${JSON.stringify(SOURCE_STATE[state])}) && [...r.querySelectorAll('.settings-row-control button')].every(b => !b.disabled && b.getAttribute('aria-disabled') !== 'true' && b.getAttribute('aria-busy') !== 'true'); })()`);
      return source?.state === state && shown && source;
    }, `${label} ${state} in UI and main`);
  }
  return { evaluate, click, fill, sources, readSources, sourceRow };
}

export const SOURCE_PANEL = '[aria-label="Project sources"]';
// Enrolled source rows; the title is the label followed by a kind tag.
export const SOURCE_ROW = `label => [...document.querySelectorAll('${SOURCE_PANEL} .settings-list .settings-source')].find(r => r.querySelector('.settings-row-copy h3')?.firstChild?.textContent.trim() === label)`;
const SOURCE_STATE = { ready: 'Ready', partial: 'Partly read', stale: 'Stale', unavailable: 'Unavailable' };
