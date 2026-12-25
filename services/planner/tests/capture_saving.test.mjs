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
let version = 0;
let losing = false;
let held = null;
let refusing = false;
globalThis.fetch = async (path, init) => {
  const answer = (body) => ({ ok: true, status: 200, json: async () => structuredClone(body) });
  if (path === '/api/version') return answer({ state_version: version });
  if (path === '/api/state') return answer({ items, settings: { default_tz: 'UTC', week_start: 'sun', stale_days: 21 }, state_version: version });
  const body = JSON.parse(init.body);
  if (path === '/api/requests/replay') return answer({ response: answered.get(body.request_id) });
  if (refusing) return { ok: false, status: 400, json: async () => ({ error: 'validation', message: 'Refused.', errors: [{ field: 'title', message: 'Refused.' }] }) };
  let item;
  if (init.method === 'PATCH') {
    const at = items.findIndex((stored) => path === `/api/items/${stored.id}`);
    assert.equal(body.revision, items[at].revision);
    item = { ...items[at], ...body.patch, revision: body.revision + 1 };
    items[at] = item;
  } else {
    item = { next_steps: [], dates: [], references: [], priority: null, position: 1024, is_example: false, revision: 1, archived_at: null,
      reviewed_at: null, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', ...body.fields, id: `item00000${items.length}` };
    items.push(item);
  }
  version += 1;
  const stored = { item, changed: Object.keys(body.patch ?? {}), state_version: version };
  answered.set(init.headers['X-Request-Id'], stored);
  if (held) await held;
  if (losing) { losing = false; throw new TypeError('the answer was lost'); }
  return answer(stored);
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
const click = async (el) => { for (const fn of el.listeners.click) fn({ target: el, currentTarget: el, preventDefault() {}, stopPropagation() {} }); await settle(); };
const dialog = () => doc.querySelector('dialog');
const save = (label = 'Save') => dialog()?.querySelectorAll('button').find((el) => el.textContent === label);
const box = (tag, at = 0) => dialog().querySelectorAll(tag)[at];
/** Presses a button and answers only after `meanwhile`. */
const during = async (label, meanwhile) => {
  let release;
  held = new Promise((resolve) => { release = resolve; });
  await click(save(label));
  await meanwhile();
  held = null;
  release();
  await settle();
};
const newItem = async (title) => { items.length = 0; if (dialog()) await click(save('Cancel')); await click(doc.getElementById('fab')); box('input').value = title; };
const reconnect = async () => { windowListeners.online.forEach((fn) => fn()); await settle(); };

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

test('what is typed while a new item is being saved is stored in that item', async () => {
  await newItem('Buy');
  await during('Save', () => { box('input').value = 'Buy paint'; box('textarea').value = 'Two tins'; });
  assert.deepEqual(items.map((item) => [item.title, item.notes]), [['Buy paint', 'Two tins']]);
  assert.equal(dialog(), null);
});

test('what was typed during a save is not stored when Cancel is pressed', async () => {
  await newItem('Buy');
  await during('Save', async () => { box('input').value = 'Buy nothing'; await click(save('Cancel')); });
  assert.deepEqual(items.map((item) => item.title), ['Buy']);
});

test('the next title typed while Save & add another is still busy stays, and becomes its own item', async () => {
  await newItem('Buy');
  await during('Save & add another', () => { box('input').value = 'Paint'; });
  assert.equal(box('input').value, 'Paint');
  assert.equal(box('textarea').value, '');
  await click(save());
  assert.deepEqual(items.map((item) => item.title), ['Buy', 'Paint']);
  assert.equal(dialog(), null);
});

test('what was typed during a save stays when it is refused, and Save then changes the item that is already stored', async () => {
  await newItem('Buy');
  await during('Save', () => { box('input').value = 'Buy paint'; refusing = true; });
  assert.equal(box('input').value, 'Buy paint');
  refusing = false;
  await click(save());
  assert.deepEqual(items.map((item) => item.title), ['Buy paint']);
  assert.equal(dialog(), null);
});

test('what was typed during a save whose answer was lost stays, and is stored in the same item', async () => {
  await newItem('Buy');
  losing = true;
  await during('Save', () => { box('input').value = 'Buy paint'; });
  assert.equal(box('input').value, 'Buy paint');
  await click(save());
  assert.equal(box('input').value, 'Buy paint');
  await reconnect();
  await click(save());
  assert.deepEqual(items.map((item) => item.title), ['Buy paint']);
  assert.equal(dialog(), null);
});
