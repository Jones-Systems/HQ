// The New item dialog when the answer to Save is lost. The app is the real one; `fetch` answers from a small in-memory
// Planner that remembers request ids, as the replay route does.

import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom } from './fake_dom.mjs';

const doc = installFakeDom();
for (const id of ['sidebar', 'topbar', 'banner', 'filter-chips', 'main', 'detail', 'tabbar', 'fab', 'toasts', 'live-region']) {
  const el = doc.createElement('div');
  el.id = id;
  doc.body.append(el);
}
globalThis.requestAnimationFrame = (fn) => setTimeout(fn, 0);
globalThis.setInterval = () => 0;
globalThis.history = { pushState() {}, replaceState() {} };
const windowListeners = {};
globalThis.window.addEventListener = (type, fn) => { (windowListeners[type] ||= []).push(fn); };

const items = [];
const answered = new Map();
let losing = false;
globalThis.fetch = async (path, init) => {
  const answer = (body) => ({ ok: true, status: 200, json: async () => structuredClone(body) });
  if (path === '/api/version') return answer({ state_version: items.length });
  if (path === '/api/state') return answer({ items, settings: { default_tz: 'UTC', week_start: 'sun', stale_days: 21 }, state_version: items.length });
  const body = JSON.parse(init.body);
  if (path === '/api/requests/replay') return answer({ response: answered.get(body.request_id) });
  const item = { next_steps: [], dates: [], references: [], priority: null, position: 1024, is_example: false, revision: 1, archived_at: null,
    reviewed_at: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...body.fields, id: `item00000${items.length}` };
  items.push(item);
  answered.set(init.headers['X-Request-Id'], { item, state_version: items.length });
  if (losing) { losing = false; throw new TypeError('the answer was lost'); }
  return answer({ item, state_version: items.length });
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const click = async (el) => { for (const fn of el.listeners.click) fn({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} }); await settle(); };
const dialog = () => doc.querySelector('dialog');
const save = () => dialog()?.querySelectorAll('button').find((el) => el.textContent === 'Save');

await import('../public/js/app.js');
await settle();

test('a new item whose answer was lost is stored once, also when Save is pressed again', async () => {
  await click(doc.getElementById('fab'));
  dialog().querySelectorAll('input')[0].value = 'Paint the door';
  losing = true;
  await click(save());
  windowListeners.online.forEach((fn) => fn());
  await settle();
  if (save()) await click(save());
  assert.deepEqual(items.map((item) => item.title), ['Paint the door']);
  assert.equal(dialog(), null);
});
