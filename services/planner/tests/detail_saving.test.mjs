// What a person types or ticks in the item panel, while saves are slow, late or lost. The panel, the client state and
// the request layer are the real ones; `fetch` answers from a small in-memory Planner that keeps revisions.

import assert from 'node:assert/strict';
import test from 'node:test';
import { installFakeDom } from './fake_dom.mjs';

const page = installFakeDom();
const toasts = page.createElement('div');
toasts.id = 'toasts';
page.body.append(toasts);
const { state, subscribe, checkServer } = await import('../public/js/state.js');
const { mountDetail, renderDetail, closeDetailPanel } = await import('../public/js/detail.js');

const blank = { kind: 'idea', status: 'inbox', motivation: null, horizon: null, priority: null, area: null, notes: '', next_steps: [],
  dates: [], references: [], is_example: false, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z', archived_at: null, reviewed_at: null };
const ctx = { today: '2026-01-15', filters: {}, view: () => 'board', closeItem() {}, openItem() {} };
let open = null;
subscribe(() => { if (open) renderDetail(open, ctx); });

/** Lets every answered request and queued render finish. */
const settle = async () => { for (let i = 0; i < 30; i += 1) await Promise.resolve(); };

function planner(t, items) {
  const stored = new Map(items.map((item, i) => [item.id, { ...blank, revision: 1, position: 1024 * (i + 1), ...item }]));
  let version = 1;
  let holding = false;
  let down = false;
  let losing = false;
  const held = [];
  const answered = new Map();
  const answer = (status, body) => ({ ok: status < 400, status, json: async () => structuredClone(body) });
  const write = (path, body) => {
    const item = stored.get(path.split('/')[3]);
    const patch = { ...(body.patch ?? { status: body.status }) };
    if (patch.title) patch.title = patch.title.replace(/ +/g, ' ');
    if (body.revision !== item.revision) return answer(409, { error: 'revision_conflict', message: 'Changed elsewhere.', current: item });
    const changed = Object.keys(patch).filter((key) => JSON.stringify(item[key]) !== JSON.stringify(patch[key]));
    const next = { ...item, ...patch, revision: item.revision + 1 };
    stored.set(item.id, next);
    version += 1;
    return answer(200, { item: next, changed, state_version: version });
  };
  const original = globalThis.fetch;
  globalThis.fetch = async (path, init) => {
    if (down) throw new TypeError('offline');
    if (path === '/api/version') return answer(200, { state_version: version });
    if (path === '/api/state') return answer(200, { items: [...stored.values()], settings: state.settings, state_version: version });
    let result;
    if (path === '/api/requests/replay') {
      const envelope = JSON.parse(init.body);
      const inner = answered.get(envelope.request_id) ?? write(envelope.path, JSON.parse(atob(envelope.body_b64)));
      result = inner.ok ? answer(200, { response: await inner.json() }) : inner;
    } else {
      result = write(path, JSON.parse(init.body));
      answered.set(init.headers['X-Request-Id'], result);
    }
    if (losing) { losing = false; throw new TypeError('the answer was lost'); }
    if (holding) await new Promise((resolve) => held.push(resolve));
    return result;
  };
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.after(() => { closeDetailPanel(); open = null; globalThis.fetch = original; });
  Object.assign(state, { items: [...stored.values()], byId: new Map(stored), phase: 'ready', connection: 'online', version, unconfirmed: [], inFlight: 0 });
  const panel = document.createElement('aside');
  document.body.append(panel);
  mountDetail(panel, ctx);
  const field = (key) => panel.querySelectorAll('[data-field]').find((el) => el.dataset.field === key);
  const fire = (el, type, event = {}) => { for (const fn of el.listeners[type] ?? []) fn({ key: '', preventDefault() {}, stopPropagation() {}, currentTarget: el, ...event }); };
  return {
    panel, field, stored: (id) => stored.get(id),
    show: async (id) => { open = id; renderDetail(id, ctx); await settle(); },
    close: async () => { open = null; closeDetailPanel(); await settle(); },
    type: async (key, text) => { const el = field(key); el.value = text; fire(el, 'input'); await settle(); },
    blur: async (key) => { fire(field(key), 'blur'); await settle(); },
    tick: async (key) => { const el = field(key); el.checked = !el.checked; fire(el, 'change'); await settle(); },
    /** The pause after typing that saves notes by itself. */
    pause: async () => { t.mock.timers.tick(1200); await settle(); },
    enter: async (key) => { fire(field(key), 'keydown', { key: 'Enter' }); await settle(); },
    click: async (key) => { fire(field(key), 'click'); await settle(); },
    button: (label) => panel.querySelectorAll('button').find((el) => el.textContent === label),
    async press(label) { fire(this.button(label), 'click'); await settle(); },
    hold: () => { holding = true; },
    /** The server makes the next change, but its answer never arrives. */
    loseAnswer: () => { losing = true; },
    release: async () => { holding = false; while (held.length) { held.shift()(); await settle(); } },
    network: async (up) => { down = !up; await checkServer(); await settle(); },
    elsewhere: (id, change) => { const item = stored.get(id); stored.set(id, { ...item, ...change, revision: item.revision + 1 }); version += 1; },
    asks: () => { const host = panel.querySelector('.detail-conflict'); return Boolean(host) && !host.hidden; },
    says: () => panel.querySelector('.detail-save').textContent,
  };
}

test('notes typed while an earlier save is on its way stay in the field and are saved next', async (t) => {
  const p = planner(t, [{ id: 'item01a1', title: 'One' }]);
  await p.show('item01a1');
  p.hold();
  await p.type('notes', 'Buy');
  await p.pause();
  await p.type('notes', 'Buy paint');
  await p.release();
  assert.equal(p.field('notes').value, 'Buy paint');
  assert.notEqual(p.says(), 'Saved');
  await p.pause();
  assert.equal(p.stored('item01a1').notes, 'Buy paint');
});

test('a slow save followed by more typing is no change from elsewhere', async (t) => {
  const p = planner(t, [{ id: 'item02a1', title: 'One' }]);
  await p.show('item02a1');
  p.hold();
  await p.type('notes', 'Buy');
  await p.pause();
  await p.type('notes', 'Buy paint');
  await p.pause();
  await p.release();
  assert.equal(p.asks(), false);
  assert.equal(p.stored('item02a1').notes, 'Buy paint');
});

test('a late conflict on one item never puts its text into another', async (t) => {
  const p = planner(t, [{ id: 'item03a1', title: 'One' }, { id: 'item03b2', title: 'Two', notes: 'Second' }]);
  await p.show('item03a1');
  p.elsewhere('item03a1', { notes: 'From the phone' });
  p.hold();
  await p.type('notes', 'Mine');
  await p.show('item03b2');
  await p.release();
  await p.network(true);
  p.elsewhere('item03b2', { priority: 'high' });
  await p.network(true);
  assert.equal(p.field('notes').value, 'Second');
  assert.equal(p.asks(), false);
  // The text itself is still there, on the item it was typed for.
  await p.show('item03a1');
  assert.equal(p.field('notes').value, 'Mine');
  assert.equal(p.stored('item03a1').notes, 'From the phone');
});

test('a save that ends after the person moved on leaves what they type in the next item alone', async (t) => {
  const p = planner(t, [{ id: 'item04a1', title: 'One' }, { id: 'item04b2', title: 'Two' }]);
  await p.show('item04a1');
  p.hold();
  await p.type('notes', 'First');
  await p.show('item04b2');
  await p.type('notes', 'Second');
  await p.release();
  assert.equal(p.field('notes').value, 'Second');
  await p.pause();
  assert.equal(p.stored('item04a1').notes, 'First');
  assert.equal(p.stored('item04b2').notes, 'Second');
});

test('two steps ticked in a row are both saved', async (t) => {
  const steps = [{ id: 'step01', text: 'Sand', done: false }, { id: 'step02', text: 'Paint', done: false }];
  const p = planner(t, [{ id: 'item05a1', title: 'One', next_steps: steps }]);
  await p.show('item05a1');
  p.hold();
  await p.tick('step-done:step01');
  await p.tick('step-done:step02');
  await p.release();
  assert.equal(p.asks(), false);
  assert.deepEqual(p.stored('item05a1').next_steps.map((step) => step.done), [true, true]);
});

test('text the server never took is not called saved, and is still there after closing the item', async (t) => {
  const p = planner(t, [{ id: 'item06a1', title: 'One', notes: 'Old' }]);
  await p.show('item06a1');
  await p.type('notes', 'Never sent');
  state.connection = 'offline';
  await p.pause();
  await p.network(true);
  assert.equal(p.field('notes').value, 'Never sent');
  assert.notEqual(p.says(), 'All changes saved');
  await p.close();
  await p.show('item06a1');
  assert.equal(p.field('notes').value, 'Never sent');
  await p.blur('notes');
  assert.equal(p.stored('item06a1').notes, 'Never sent');
});

test('a title that is still being typed survives closing the item', async (t) => {
  const p = planner(t, [{ id: 'item07a1', title: 'One' }]);
  await p.show('item07a1');
  await p.type('title', 'One more');
  await p.close();
  await p.show('item07a1');
  assert.equal(p.field('title').value, 'One more');
});

test('text typed over a version that has changed elsewhere asks which one to keep', async (t) => {
  const p = planner(t, [{ id: 'item08a1', title: 'One', notes: 'Old' }]);
  await p.show('item08a1');
  await p.type('notes', 'Mine');
  p.elsewhere('item08a1', { notes: 'From the phone' });
  await p.network(true);
  await p.pause();
  assert.equal(p.stored('item08a1').notes, 'From the phone');
  assert.equal(p.field('notes').value, 'Mine');
  assert.equal(p.asks(), true);
  // Pressing the button first leaves the field, which must not replace the button under the pointer.
  const button = p.button('Keep mine');
  await p.blur('notes');
  assert.equal(p.button('Keep mine'), button);
  await p.press('Keep mine');
  assert.equal(p.stored('item08a1').notes, 'Mine');
  assert.equal(p.asks(), false);
});

test('a status chosen right after typing notes is not refused as changed elsewhere', async (t) => {
  const p = planner(t, [{ id: 'item09a1', title: 'One' }]);
  await p.show('item09a1');
  await p.type('notes', 'Ready');
  p.hold();
  await p.blur('notes');
  await p.click('status:done');
  await p.release();
  assert.equal(p.stored('item09a1').notes, 'Ready');
  assert.equal(p.stored('item09a1').status, 'done');
});

test('a step ticked here and a step added on another device are both kept', async (t) => {
  const p = planner(t, [{ id: 'item10a1', title: 'One', next_steps: [{ id: 'step01', text: 'Sand', done: false }] }]);
  await p.show('item10a1');
  p.elsewhere('item10a1', { next_steps: [{ id: 'step01', text: 'Sand', done: false }, { id: 'step02', text: 'Paint', done: false }] });
  await p.tick('step-done:step01');
  assert.deepEqual(p.stored('item10a1').next_steps, [{ id: 'step01', text: 'Sand', done: true }, { id: 'step02', text: 'Paint', done: false }]);
});

test('a step removed on another device while its words were changed here can be kept', async (t) => {
  const p = planner(t, [{ id: 'item14a1', title: 'One', next_steps: [{ id: 'step01', text: 'Sand', done: false }] }]);
  await p.show('item14a1');
  await p.type('step:step01', 'Sand the door');
  p.elsewhere('item14a1', { next_steps: [] });
  await p.blur('step:step01');
  assert.equal(p.asks(), true);
  await p.press('Keep mine');
  assert.deepEqual(p.stored('item14a1').next_steps, [{ text: 'Sand the door', done: false }]);
  assert.equal(p.asks(), false);
});

test('a reference the server refused is put back to try again', async (t) => {
  const p = planner(t, [{ id: 'item15a1', title: 'One' }]);
  await p.show('item15a1');
  await p.type('ref-label', 'Paint shop');
  await p.type('ref-url', 'https://example.com');
  state.connection = 'offline';
  await p.press('Add');
  await p.network(true);
  assert.equal(p.field('ref-label').value, 'Paint shop');
  await p.press('Add');
  assert.deepEqual(p.stored('item15a1').references, [{ kind: 'url', label: 'Paint shop', url: 'https://example.com' }]);
  assert.equal(p.field('ref-label').value, '');
});

test('a changed step the server never took keeps its new words', async (t) => {
  const p = planner(t, [{ id: 'item11a1', title: 'One', next_steps: [{ id: 'step01', text: 'Sand', done: false }] }]);
  await p.show('item11a1');
  await p.type('step:step01', 'Sand the door');
  state.connection = 'offline';
  await p.blur('step:step01');
  await p.network(true);
  assert.equal(p.field('step:step01').value, 'Sand the door');
  await p.blur('step:step01');
  assert.equal(p.stored('item11a1').next_steps[0].text, 'Sand the door');
});

test('a new step whose answer was lost is not offered a second time', async (t) => {
  const p = planner(t, [{ id: 'item12a1', title: 'One' }]);
  await p.show('item12a1');
  await p.type('new-step', 'Sand');
  p.loseAnswer();
  await p.enter('new-step');
  assert.equal(state.connection, 'offline');
  await p.network(true);
  assert.equal(p.stored('item12a1').next_steps.length, 1);
  assert.equal(p.field('new-step').value, '');
});

test('a reference that is still being typed survives another save', async (t) => {
  const p = planner(t, [{ id: 'item13a1', title: 'One' }]);
  await p.show('item13a1');
  const label = p.panel.querySelectorAll('input').find((el) => el.getAttribute('aria-label') === 'Reference label');
  await p.type('notes', 'Ready');
  p.hold();
  await p.blur('notes');
  label.value = 'Paint shop';
  for (const fn of label.listeners.input ?? []) fn({ currentTarget: label });
  await p.release();
  assert.equal(p.panel.querySelectorAll('input').find((el) => el.getAttribute('aria-label') === 'Reference label').value, 'Paint shop');
});

test('a title the server tidies while more is typed is no change from elsewhere', async (t) => {
  const p = planner(t, [{ id: 'item16a1', title: 'One' }]);
  await p.show('item16a1');
  p.hold();
  await p.type('title', 'One  more');
  await p.blur('title');
  await p.type('title', 'One  more time');
  await p.release();
  await p.blur('title');
  assert.equal(p.asks(), false);
  assert.equal(p.stored('item16a1').title, 'One more time');
});
