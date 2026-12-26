// Client logic: date formatting/placement, drop ordering, the write/sync
// state machine, the fetch wrapper and drag gestures. Runs with
// `node --test tests/`; the DOM is the fake in fake_dom.mjs and every request
// goes to a stubbed fetch, so no browser, network or filesystem is touched.

import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { installFakeDom } from './fake_dom.mjs';

const doc = installFakeDom();
const toasts = doc.createElement('div');
toasts.id = 'toasts';
doc.body.append(toasts);

import {
  dateState, formatValue, isoWeekOf, monthGrid, periodBounds, primaryDate, valueContaining,
} from '../public/js/dates.js';
import { matchesFilters, reviewBuckets } from '../public/js/model.js';
import { anchorsForDrop, anchorsToRestore, projectMove, sortByPosition, stepAnchors } from '../public/js/ordering.js';

test('period bounds never invent a day for coarse precisions', () => {
  assert.deepEqual(periodBounds('month', '2027-02'), ['2027-02-01', '2027-02-28']);
  assert.deepEqual(periodBounds('quarter', '2027-Q2'), ['2027-04-01', '2027-06-30']);
  assert.deepEqual(periodBounds('year', '2028'), ['2028-01-01', '2028-12-31']);
  assert.deepEqual(periodBounds('week', '2026-W53'), ['2026-12-28', '2027-01-03']);
  assert.equal(periodBounds('week', '2025-W53'), null);
  assert.equal(periodBounds('day', '2026-02-30'), null);
  assert.equal(formatValue({ precision: 'quarter', value: '2027-Q2' }), 'Q2 2027');
  assert.equal(formatValue({ precision: 'month', value: '2026-11' }, '2026-10-10'), 'November');
});

test('ISO weeks and containing values', () => {
  assert.equal(isoWeekOf('2026-01-01'), '2026-W01');
  assert.equal(isoWeekOf('2027-01-01'), '2026-W53');
  assert.equal(valueContaining('quarter', '2026-11-14'), '2026-Q4');
  assert.equal(valueContaining('month', '2026-11-14'), '2026-11');
});

test('only open deadlines become overdue; targets just pass', () => {
  const today = '2026-10-10';
  assert.equal(dateState({ kind: 'deadline', precision: 'day', value: '2026-10-01' }, today, true), 'overdue');
  assert.equal(dateState({ kind: 'deadline', precision: 'day', value: '2026-10-01' }, today, false), 'passed');
  assert.equal(dateState({ kind: 'target', precision: 'day', value: '2026-10-01' }, today, true), 'passed');
  assert.equal(dateState({ kind: 'target', precision: 'month', value: '2026-10' }, today, true), 'current');
  assert.equal(dateState({ kind: 'event', precision: 'day', value: today }, today, true), 'today');
});

test('primary date prefers the earliest date that has not ended', () => {
  const dates = [
    { id: 'a', kind: 'target', precision: 'day', value: '2026-09-01' },
    { id: 'b', kind: 'target', precision: 'quarter', value: '2027-Q1' },
    { id: 'c', kind: 'deadline', precision: 'day', value: '2026-12-01' },
  ];
  assert.equal(primaryDate(dates, '2026-10-10').id, 'c');
  assert.equal(primaryDate([dates[0]], '2026-10-10').id, 'a');
});

test('month grid covers whole weeks starting on the chosen weekday', () => {
  const sun = monthGrid(2026, 11, 'sun');
  assert.equal(sun[0][0], '2026-11-01');
  assert.ok(sun.every((w) => w.length === 7));
  const mon = monthGrid(2026, 11, 'mon');
  assert.equal(mon[0][0], '2026-10-26');
  assert.equal(mon.at(-1).at(-1), '2026-12-06');
});

test('drop anchors follow the visible neighbour', () => {
  assert.deepEqual(anchorsForDrop(['a', 'd'], 1), { after_id: 'a' });
  assert.deepEqual(anchorsForDrop(['a', 'd'], 0), { before_id: 'a' });
  assert.deepEqual(anchorsForDrop([], 0), { place: 'top' });
  assert.deepEqual(stepAnchors(['a', 'b', 'c'], 'c', -1), { after_id: 'a' });
  assert.deepEqual(stepAnchors(['a', 'b', 'c'], 'a', 1), { after_id: 'b' });
  assert.equal(stepAnchors(['a', 'b'], 'a', -1), null);
  assert.deepEqual(anchorsToRestore(['a', 'b', 'c'], 'b'), { after_id: 'a' });
  assert.deepEqual(anchorsToRestore(['a', 'b'], 'a'), { before_id: 'b' });
});

test('projected move matches the server rule with hidden cards', () => {
  const mk = (id, status, position) => ({ id, status, position, created_at: '2026-01-01T00:00:00.000Z' });
  const items = [mk('a', 'next', 1), mk('b', 'next', 2), mk('c', 'next', 3), mk('d', 'next', 4), mk('x', 'inbox', 1)];
  const plan = projectMove(items, 'x', 'next', { after_id: 'a' });
  const order = [...plan.entries()].sort((p, q) => p[1].position - q[1].position).map(([id]) => id);
  assert.deepEqual(order, ['a', 'x', 'b', 'c', 'd']);
  assert.equal(projectMove(items, 'x', 'next', { after_id: 'zzz' }), null);
});

test('filters and review buckets', () => {
  const base = { notes: '', next_steps: [], references: [], dates: [], archived_at: null, area: null,
    motivation: null, horizon: null, kind: 'idea', priority: null, updated_at: '2026-01-01T00:00:00.000Z' };
  const items = [
    { ...base, id: '1', title: 'Garden', status: 'inbox', area: 'Home', position: 1 },
    { ...base, id: '2', title: 'Passport', status: 'active', motivation: 'need', position: 1,
      dates: [{ id: 'd', kind: 'deadline', precision: 'day', value: '2026-10-01' }] },
  ];
  assert.equal(items.filter((i) => matchesFilters(i, { q: 'garden', area: '', motivation: '', horizon: '', kind: '', priority: '' })).length, 1);
  assert.equal(items.filter((i) => matchesFilters(i, { q: '', area: '__none', motivation: '', horizon: '', kind: '', priority: '' })).length, 1);
  const b = reviewBuckets(items, '2026-10-10', { stale_days: 21 });
  assert.equal(b.inbox.length, 1);
  assert.equal(b.overdue.length, 1);
  assert.equal(b.stale.length, 1);
});

// ------------------------------------------------- writes, sync and fetch

const { api, ApiError, NetworkError } = await import('../public/js/api.js');
const st = await import('../public/js/state.js');
const { registerDragType, initDrag, isDragging } = await import('../public/js/drag.js');
const { openDateEditor } = await import('../public/js/date-editor.js');
const { h } = await import('../public/js/dom.js');

const flush = () => new Promise((r) => setImmediate(r));
const ok = (body) => ({ ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(body)) });
const SETTINGS = { default_tz: 'America/New_York', week_start: 'sun', stale_days: 21 };

/** Stub fetch until the test supplies each response. */
function heldFetch(t) {
  const originalFetch = globalThis.fetch;
  const calls = [];
  let closed = false;
  globalThis.fetch = (path, init) => new Promise((resolve, reject) => {
    if (closed) {
      reject(new TypeError('Test finished'));
      return;
    }
    const call = { path, init, body: init.body ? JSON.parse(init.body) : null };
    call.resolve = (reply) => { call.done = true; resolve(reply); };
    call.reject = (error) => { call.done = true; reject(error); };
    calls.push(call);
  });
  t.after(async () => {
    // Release a held read and any queued follow-up even if an assertion failed.
    closed = true;
    for (const call of calls) {
      if (!call.done) call.reject(new TypeError('Test finished'));
    }
    await flush();
    globalThis.fetch = originalFetch;
  });
  return calls;
}

async function seed(items, version) {
  // A fresh snapshot can start at any version and clears the previous refresh.
  st.state.phase = 'loading';
  st.state.inFlight = 0;
  st.state.unconfirmed = [];
  st.state.pendingIds.clear();
  const fetch = globalThis.fetch;
  globalThis.fetch = async () => ok({ items, settings: SETTINGS, state_version: version });
  try {
    await st.load({ quiet: true });
  } finally {
    globalThis.fetch = fetch;
  }
}

// `projectMove` is a pinned copy of Work's upstream file that defaults to the top; the client supplies the bottom.
test('projected board move without an anchor or place lands at the bottom, as on the server', async () => {
  const mk = (id, status, position) => ({ id, status, position, created_at: '2026-01-01T00:00:00.000Z' });
  const order = () => st.state.items.filter((it) => it.status === 'next').sort((p, q) => p.position - q.position).map((it) => it.id);
  const cases = [
    [{}, ['a', 'b', 'x']],
    [{ place: 'bottom' }, ['a', 'b', 'x']],
    [{ place: 'top' }, ['x', 'a', 'b']],
    [{ after_id: 'a' }, ['a', 'x', 'b']],
    [{ before_id: 'b' }, ['a', 'x', 'b']],
  ];
  for (const [anchors, expected] of cases) {
    await seed([mk('a', 'next', 1), mk('b', 'next', 2), mk('x', 'inbox', 1)], 1);
    assert.ok(st.projectBoardMove('x', 'next', anchors), JSON.stringify(anchors));
    assert.deepEqual(order(), expected, JSON.stringify(anchors));
  }
  await seed([], 1);
});

test('a capture that renumbers a restored column refreshes the board order', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const before = Number.MAX_SAFE_INTEGER - 1;
  const restored = [
    { id: 'first', status: 'next', position: Number.MIN_SAFE_INTEGER },
    { id: 'second', status: 'next', position: 0 },
  ];
  const captured = { id: 'captured', status: 'next', position: 1024 };
  await seed(restored, before);
  const calls = heldFetch(t);

  const write = st.mutate({
    method: 'POST', path: '/api/items', body: { fields: { title: 'Capture', status: 'next' } },
  });
  assert.equal(calls[0].path, '/api/items');
  calls[0].resolve(ok({ item: captured, state_version: before + 1, positions_rebalanced: true }));
  await write;
  assert.equal(st.state.version, before + 1);
  assert.deepEqual(sortByPosition(st.state.items), [...restored, captured]);

  t.mock.timers.tick(250);
  await flush();
  assert.deepEqual(calls.map((c) => [c.init.method, c.path]), [['POST', '/api/items'], ['GET', '/api/state']]);
  const items = [captured, { ...restored[0], position: 2048 }, { ...restored[1], position: 3072 }];
  calls[1].resolve(ok({ items, settings: SETTINGS, state_version: before + 1 }));
  await flush();
  assert.deepEqual(sortByPosition(st.state.items), items);
});

test('a rebalance refresh that gets HTTP 503 retries on a same-version poll', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const restored = { id: 'restored', status: 'next', position: -(2 ** 63) + 2560 };
  const captured = { id: 'captured', status: 'next', position: 1024 };
  await seed([restored], 5);
  const calls = heldFetch(t);

  const write = st.mutate({ method: 'POST', path: '/api/items', body: { fields: { title: 'Capture' } } });
  calls[0].resolve(ok({ item: captured, state_version: 6, positions_rebalanced: true }));
  await write;
  t.mock.timers.tick(250);
  assert.equal(calls[1].path, '/api/state');
  calls[1].resolve({ ok: false, status: 503, json: async () => ({ error: 'unavailable' }) });
  await flush();
  assert.equal(st.state.connection, 'online');
  assert.equal(st.state.version, 6);
  assert.deepEqual(sortByPosition(st.state.items), [restored, captured]);

  const retry = st.checkServer();
  assert.equal(calls[2].path, '/api/version');
  calls[2].resolve(ok({ state_version: 6 }));
  await flush();
  assert.equal(calls[3]?.path, '/api/state');
  const items = [captured, { ...restored, position: 2048 }];
  calls[3].resolve(ok({ items, settings: SETTINGS, state_version: 6 }));
  await retry;
  assert.deepEqual(sortByPosition(st.state.items), items);

  const poll = st.checkServer();
  assert.equal(calls[4].path, '/api/version');
  calls[4].resolve(ok({ state_version: 6 }));
  await flush();
  assert.equal(calls.length, 5, 'the refresh is settled');
  await poll;
});

test('a bulk restore refresh that gets HTTP 503 retries on a same-version poll', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const displaced = { id: 'displaced', title: 'Displaced' };
  const items = Array.from({ length: 5001 }, (_, i) => ({ id: `restored-${i}`, title: `Restored ${i}` }));
  const name = 'backup-20261114T120000Z.json';
  await seed([displaced], 5);
  const calls = heldFetch(t);

  const restore = st.mutate({ method: 'POST', path: '/api/backups/restore', body: { name, confirm: 'replace' } });
  assert.equal(calls[0].path, '/api/backups/restore');
  calls[0].resolve(ok({ mode: 'replace', imported: items.length, skipped: 0, backup: 'undo.json', state_version: 6 }));
  await restore;
  const followUp = st.load({ quiet: true }); // The restore dialog immediately reads back.
  assert.equal(calls[1].path, '/api/state');
  t.mock.timers.tick(250);
  assert.equal(calls.length, 2, 'the explicit read handles the scheduled refresh');
  calls[1].resolve({ ok: false, status: 503, json: async () => ({ error: 'unavailable' }) });
  await followUp;
  assert.equal(st.state.version, 6);
  assert.deepEqual(st.state.items, [displaced]);

  const retry = st.checkServer();
  assert.equal(calls[2]?.path, '/api/version');
  calls[2].resolve(ok({ state_version: 6 }));
  await flush();
  assert.equal(calls[3]?.path, '/api/state');
  calls[3].resolve(ok({ items, settings: SETTINGS, state_version: 6 }));
  await retry;
  assert.deepEqual(st.state.items, items);
  assert.equal(st.state.byId.has(displaced.id), false);

  const poll = st.checkServer();
  calls[4].resolve(ok({ state_version: 6 }));
  await flush();
  assert.equal(calls.length, 5, 'the restored snapshot settles the refresh');
  await poll;
});

test('a standalone restore schedules a snapshot refresh', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const displaced = { id: 'displaced' };
  const restored = { id: 'restored' };
  await seed([displaced], 5);
  const calls = heldFetch(t);

  const restore = st.mutate({ method: 'POST', path: '/api/backups/restore',
    body: { name: 'backup-20261114T120000Z.json', confirm: 'replace' } });
  calls[0].resolve(ok({ mode: 'replace', imported: 1, skipped: 0, backup: 'undo.json', state_version: 6 }));
  await restore;
  assert.equal(st.state.version, 6);
  assert.deepEqual(st.state.items, [displaced]);
  t.mock.timers.tick(250);
  assert.equal(calls[1]?.path, '/api/state');
  calls[1].resolve(ok({ items: [restored], settings: SETTINGS, state_version: 6 }));
  await flush();
  assert.deepEqual(st.state.items, [restored]);
});

for (const pendingRestore of [false, true]) {
  const condition = pendingRestore ? 'with a pending restore refresh' : 'without a pending refresh';
  test(`a takeover from v12 through v11 back to v12 waits for the old read ${condition}`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const oldCard = { id: 'old', title: 'Old workspace' };
    const newCard = { id: 'new', title: 'New workspace' };
    await seed([oldCard], pendingRestore ? 11 : 12);
    const calls = heldFetch(t);
    if (pendingRestore) {
      const restore = st.mutate({ method: 'POST', path: '/api/backups/restore',
        body: { name: 'backup-20261114T120000Z.json', confirm: 'replace' } });
      calls[0].resolve(ok({ mode: 'replace', imported: 1, skipped: 0, backup: 'undo.json', state_version: 12 }));
      await restore;
    }
    assert.equal(st.state.version, 12);

    const start = calls.length;
    const delayed = st.load({ quiet: true });
    const oldRead = calls[start];
    assert.equal(oldRead?.path, '/api/state');

    const refresh = st.checkServer();
    const version = calls[start + 1];
    assert.equal(version?.path, '/api/version');
    version.resolve(ok({ state_version: 11 }));
    await flush();
    assert.equal(calls.length, start + 2, 'the takeover read waits for the old workspace read');

    oldRead.resolve(ok({ items: [oldCard], settings: SETTINGS, state_version: 13 }));
    await delayed;
    assert.equal(st.state.version, 13);
    assert.deepEqual(st.state.items, [oldCard]);
    assert.equal(calls[start + 2]?.path, '/api/state');
    calls[start + 2].resolve(ok({ items: [newCard], settings: SETTINGS, state_version: 12 }));
    await refresh;
    assert.equal(st.state.version, 12);
    assert.deepEqual(st.state.items, [newCard]);
    assert.equal(st.state.byId.has(oldCard.id), false);
    assert.equal(st.state.connection, 'online');

    const poll = st.checkServer();
    assert.equal(calls[start + 3]?.path, '/api/version');
    calls[start + 3].resolve(ok({ state_version: 12 }));
    await flush();
    assert.equal(calls.length, start + 4, 'the new workspace is current');
    await poll;
  });
}

test('a poll adopts the workspace returned after the version check', async (t) => {
  const oldCard = { id: 'old' };
  await seed([oldCard], 12);
  const calls = heldFetch(t);

  const poll = st.checkServer();
  calls[0].resolve(ok({ state_version: 2 }));
  await flush();
  assert.equal(calls[1]?.path, '/api/state');
  const newCard = { id: 'new' };
  calls[1].resolve(ok({ items: [newCard], settings: SETTINGS, state_version: 1 }));
  await poll;

  assert.equal(st.state.version, 1);
  assert.deepEqual(st.state.items, [newCard]);
});

test('a concurrent load and poll coalesce into one follow-up snapshot read', async (t) => {
  await seed([], 5);
  const calls = heldFetch(t);
  const first = st.load();
  assert.equal(calls[0]?.path, '/api/state');

  const poll = st.checkServer();
  assert.equal(calls[1]?.path, '/api/version');
  calls[1].resolve(ok({ state_version: 7 }));
  await flush();
  const queued = st.load({ quiet: true });
  assert.equal(st.load({ quiet: true }), queued);
  assert.equal(calls.length, 2, 'only the first snapshot request is in flight');

  const card = { id: 'card', title: 'First edit' };
  calls[0].resolve(ok({ items: [card], settings: SETTINGS, state_version: 6 }));
  await first;
  assert.equal(st.state.version, 6);
  assert.deepEqual(st.state.items, [card]);
  assert.equal(calls.length, 3);
  assert.equal(calls[2]?.path, '/api/state');

  const edited = { ...card, title: 'Latest edit' };
  calls[2].resolve(ok({ items: [edited], settings: SETTINGS, state_version: 7 }));
  await Promise.all([poll, queued]);
  assert.equal(st.state.version, 7);
  assert.deepEqual(st.state.items, [edited]);

  const current = st.checkServer();
  assert.equal(calls[3]?.path, '/api/version');
  calls[3].resolve(ok({ state_version: 7 }));
  await flush();
  assert.equal(calls.length, 4, 'the follow-up satisfied all queued refreshes');
  await current;
});

test('a queued refresh stays pending across a snapshot commit and a failed follow-up', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await seed([], 5);
  const calls = heldFetch(t);
  const captured = { id: 'card', title: 'Capture' };
  const capture = st.mutate({ method: 'POST', path: '/api/items', body: {} });
  calls[0].resolve(ok({ item: captured, state_version: 6, positions_rebalanced: true }));
  await capture;
  t.mock.timers.tick(250);
  assert.equal(calls[1]?.path, '/api/state');

  const poll = st.checkServer();
  calls[2].resolve(ok({ state_version: 6 }));
  await flush();
  assert.equal(calls.length, 3);

  const refreshed = { ...captured, position: 1024 };
  calls[1].resolve(ok({ items: [refreshed], settings: SETTINGS, state_version: 6 }));
  await flush();
  assert.deepEqual(st.state.items, [refreshed]);
  assert.equal(calls[3]?.path, '/api/state');
  calls[3].resolve({ ok: false, status: 503, json: async () => ({ error: 'unavailable' }) });
  await poll;

  const retry = st.checkServer();
  calls[4].resolve(ok({ state_version: 6 }));
  await flush();
  assert.equal(calls[5]?.path, '/api/state', 'the first commit kept the queued refresh pending');
  const edited = { ...refreshed, title: 'External edit' };
  calls[5].resolve(ok({ items: [edited], settings: SETTINGS, state_version: 7 }));
  await retry;
  assert.equal(st.state.version, 7);
  assert.deepEqual(st.state.items, [edited]);
});

test('an initial load finishes before its quiet follow-up can recover from an error', async (t) => {
  st.state.phase = 'error';
  const calls = heldFetch(t);
  const initial = st.load();
  assert.equal(st.state.phase, 'loading');
  const queued = st.load();
  assert.equal(calls.length, 1);

  calls[0].resolve({ ok: false, status: 503, json: async () => ({ error: 'unavailable' }) });
  await initial;
  assert.equal(st.state.phase, 'error');
  assert.match(st.state.loadError, /503/);
  assert.equal(calls[1]?.path, '/api/state');
  calls[1].resolve(ok({ items: [], settings: SETTINGS, state_version: 2 }));
  await queued;
  assert.equal(st.state.phase, 'ready');
  assert.equal(st.state.loadError, null);
  assert.equal(st.state.version, 2);
  assert.deepEqual(st.state.items, []);
});

test('a queued load defers its snapshot until an active write settles', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const original = { id: 'card', title: 'Old title' };
  await seed([original], 5);
  const calls = heldFetch(t);
  const first = st.load();
  const queued = st.load();
  const write = st.mutate({ method: 'PATCH', path: '/api/items/card', body: {} });
  assert.deepEqual(calls.map((call) => call.path), ['/api/state', '/api/items/card']);

  calls[0].resolve(ok({ items: [], settings: SETTINGS, state_version: 5 }));
  await first;
  await flush();
  assert.equal(calls.length, 2);
  await queued;
  assert.deepEqual(st.state.items, [original], 'the overlapping snapshot was discarded');
  t.mock.timers.tick(250);
  assert.equal(calls.length, 2, 'the scheduled refresh also waits for the write');

  const edited = { ...original, title: 'Edited title' };
  calls[1].resolve(ok({ item: edited, state_version: 6 }));
  await write;
  t.mock.timers.tick(250);
  assert.equal(calls[2]?.path, '/api/state');
  calls[2].resolve(ok({ items: [edited], settings: SETTINGS, state_version: 6 }));
  await flush();
  assert.equal(st.state.version, 6);
  assert.deepEqual(st.state.items, [edited]);
});

test('a snapshot across another confirmed write keeps the rebalance refresh pending', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const original = { id: 'a', revision: 3, title: 'old', position: -(2 ** 63) };
  const captured = { id: 'b', revision: 1, title: 'captured', position: 1024 };
  await seed([original], 5);
  const calls = heldFetch(t);
  const capture = st.mutate({ method: 'POST', path: '/api/items', body: {} });
  calls[0].resolve(ok({ item: captured, state_version: 6, positions_rebalanced: true }));
  await capture;
  t.mock.timers.tick(250);

  const write = st.mutate({ method: 'PATCH', path: '/api/items/a', body: {} });
  assert.deepEqual(calls.map((c) => c.path), ['/api/items', '/api/state', '/api/items/a']);
  const edited = { ...original, revision: 4, title: 'new', position: 2048 };
  calls[2].resolve(ok({ item: edited, changed: ['title'], state_version: 7 }));
  await write;
  const beforeEdit = [captured, { ...original, position: 2048 }];
  calls[1].resolve(ok({ items: beforeEdit, settings: SETTINGS, state_version: 6 }));
  await flush();
  assert.deepEqual(st.getItem('a'), edited);
  assert.equal(st.state.version, 7);

  const poll = st.checkServer();
  calls[3].resolve(ok({ state_version: 7 }));
  await flush();
  assert.equal(calls[4]?.path, '/api/state');
  const items = [captured, edited];
  calls[4].resolve(ok({ items, settings: SETTINGS, state_version: 7 }));
  await poll;
  assert.deepEqual(st.state.items, items);
  t.mock.timers.tick(250);
  assert.equal(calls.length, 5, 'the committed snapshot satisfies the scheduled refresh');
});

test('a refresh wanted while another write is in flight is retried, not dropped', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await seed([], 5);
    const calls = heldFetch(t);
    const first = st.mutate({ method: 'POST', path: '/api/items', body: {} });
    const second = st.mutate({ method: 'POST', path: '/api/items', body: {} });
    await flush();
    // Another device wrote version 6, so this write confirms as 7.
    calls[0].resolve(ok({ state_version: 7 }));
    await first;
    mock.timers.tick(300);
    await flush();
    assert.equal(calls.length, 2, 'the refresh waits while the second write is in flight');
    calls[1].resolve(ok({ state_version: 8 }));
    await second;
    mock.timers.tick(300);
    await flush();
    assert.equal(calls[2]?.path, '/api/state', 'the other device’s change is loaded');
    calls[2].resolve(ok({ items: [], settings: SETTINGS, state_version: 8 }));
    await flush();
  } finally {
    mock.timers.reset();
  }
});

/** Answer every call as it arrives: replay envelopes, normal writes and snapshots. */
async function answerAll(calls, version, respond = null) {
  for (let i = 0; i < 12; i += 1) {
    await flush();
    for (const call of calls.filter((c) => !c.done)) {
      const custom = respond && respond(call);
      if (custom) call.resolve(custom);
      else if (call.path === '/api/state') call.resolve(ok({ items: [], settings: SETTINGS, state_version: version.value }));
      else if (call.path === '/api/requests/replay') {
        version.value += 1;
        call.resolve(ok({ outcome: 'applied_now', status: 200, response: { state_version: version.value } }));
      } else {
        version.value += 1;
        call.resolve(ok({ state_version: version.value }));
      }
    }
  }
}

const decode = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

test('reconnecting after a restore refresh fails adopts v2 after polling v12', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const displaced = { id: 'displaced' };
  const restored = { id: 'restored' };
  await seed([displaced], 11);
  const calls = heldFetch(t);

  const restore = st.mutate({ method: 'POST', path: '/api/backups/restore',
    body: { name: 'backup-20261114T120000Z.json', confirm: 'replace' } });
  calls[0].resolve(ok({ mode: 'replace', imported: 1, skipped: 0, backup: 'undo.json', state_version: 12 }));
  await restore;
  const refresh = st.load({ quiet: true });
  assert.equal(calls[1]?.path, '/api/state');
  calls[1].reject(new TypeError('connection reset'));
  await refresh;
  assert.equal(st.state.connection, 'offline');
  assert.equal(st.state.version, 12);
  assert.deepEqual(st.state.items, [displaced]);

  const reconnect = st.checkServer();
  assert.equal(calls[2]?.path, '/api/version');
  calls[2].resolve(ok({ state_version: 12 }));
  await flush();
  assert.equal(calls[3]?.path, '/api/state');
  calls[3].resolve(ok({ items: [restored], settings: SETTINGS, state_version: 2 }));
  await reconnect;
  assert.equal(st.state.connection, 'online');
  assert.equal(st.state.version, 2);
  assert.deepEqual(st.state.items, [restored]);

  const poll = st.checkServer();
  calls[4].resolve(ok({ state_version: 2 }));
  await flush();
  assert.equal(calls.length, 5, 'the reconnect snapshot settled the refresh');
  await poll;
});

test('a confirmed replay is followed by a fresh workspace snapshot', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  await seed([], 12);
  const calls = heldFetch(t);

  const write = st.mutate({ method: 'POST', path: '/api/items', body: {} });
  calls[0].reject(new TypeError('connection reset'));
  await assert.rejects(write, NetworkError);

  const reconnect = st.checkServer();
  calls[1].resolve(ok({ state_version: 2 }));
  await flush();
  assert.equal(calls[2]?.path, '/api/requests/replay');
  const saved = { id: 'saved' };
  calls[2].resolve(ok({ outcome: 'applied_now', status: 201,
    response: { item: saved, state_version: 13 } }));
  await flush();
  assert.equal(calls[3]?.path, '/api/state');
  assert.equal(st.state.version, 13);
  assert.deepEqual(st.state.items, [saved]);

  const items = [saved, { id: 'other' }];
  calls[3].resolve(ok({ items, settings: SETTINGS, state_version: 13 }));
  await reconnect;
  assert.equal(st.state.version, 13);
  assert.deepEqual(st.state.items, items);
  assert.equal(st.state.unconfirmed.length, 0);
});

for (const activeRead of [false, true]) {
  const condition = activeRead ? 'with an active snapshot read' : 'without an active snapshot read';
  test(`a second reconnect joins a rejected replay and adopts v2 ${condition}`, async (t) => {
    const oldCard = { id: 'old' };
    const newCard = { id: 'new' };
    await seed([oldCard], 12);
    const calls = heldFetch(t);
    const rejections = [];

    const write = st.mutate({
      method: 'POST', path: '/api/items', body: {},
      onRejected: (err) => rejections.push(err.code),
    });
    calls[0].reject(new TypeError('connection reset'));
    await assert.rejects(write, NetworkError);

    const first = st.checkServer();
    assert.equal(calls[1]?.path, '/api/version');
    calls[1].resolve(ok({ state_version: 12 }));
    await flush();
    const replay = calls[2];
    assert.equal(replay?.path, '/api/requests/replay');

    const earlier = activeRead ? st.load({ quiet: true }) : null;
    const earlierRead = earlier ? calls.at(-1) : null;
    const start = calls.length;
    const lost = st.checkServer();
    assert.equal(calls[start]?.path, '/api/version');
    calls[start].reject(new TypeError('connection reset'));
    await lost;
    assert.equal(st.state.connection, 'offline');

    const second = st.checkServer();
    assert.equal(calls[start + 1]?.path, '/api/version');
    calls[start + 1].resolve(ok({ state_version: 2 }));
    await flush();
    const snapshotIndex = start + 2;
    assert.equal(calls.length, snapshotIndex, 'the second reconnect shares the first replay');

    replay.resolve({ ok: false, status: 409, json: async () => ({ error: 'replay_indeterminate' }) });
    await flush();
    assert.deepEqual(rejections, ['replay_indeterminate']);
    assert.equal(st.state.unconfirmed.length, 0);
    if (earlier) {
      assert.equal(earlierRead.path, '/api/state');
      assert.equal(calls.length, snapshotIndex, 'the reconnect waits for the active snapshot read');
      earlierRead.resolve(ok({ items: [oldCard], settings: SETTINGS, state_version: 12 }));
      await earlier;
    }

    assert.equal(calls.length, snapshotIndex + 1);
    assert.equal(calls[snapshotIndex]?.path, '/api/state');
    calls[snapshotIndex].resolve(ok({ items: [newCard], settings: SETTINGS, state_version: 2 }));
    await Promise.all([first, second]);
    assert.equal(st.state.connection, 'online');
    assert.equal(st.state.version, 2);
    assert.deepEqual(st.state.items, [newCard]);
    assert.equal(st.state.byId.has(oldCard.id), false);
  });
}

test('reconnecting during a reconnect snapshot reads the new workspace', async (t) => {
  const oldCard = { id: 'old' };
  const newCard = { id: 'new' };
  await seed([oldCard], 12);
  const calls = heldFetch(t);

  st.state.connection = 'offline';
  const first = st.checkServer();
  assert.equal(calls[0]?.path, '/api/version');
  calls[0].resolve(ok({ state_version: 12 }));
  await flush();
  const oldRead = calls[1];
  assert.equal(oldRead?.path, '/api/state');

  const lost = st.checkServer();
  assert.equal(calls[2]?.path, '/api/version');
  calls[2].reject(new TypeError('connection reset'));
  await lost;
  assert.equal(st.state.connection, 'offline');

  let reconnectsFinished = 0;
  const second = st.checkServer().then(() => { reconnectsFinished += 1; });
  assert.equal(calls[3]?.path, '/api/version');
  calls[3].resolve(ok({ state_version: 2 }));
  await flush();
  const third = st.retryUnconfirmed().then(() => { reconnectsFinished += 1; });
  assert.equal(calls.length, 4, 'the later reconnects wait for the active snapshot');

  oldRead.resolve(ok({ items: [oldCard], settings: SETTINGS, state_version: 12 }));
  await flush();
  assert.equal(calls[4]?.path, '/api/state', 'the workspace switch needs a fresh snapshot');
  assert.equal(reconnectsFinished, 0, 'the later reconnects wait for the fresh snapshot');

  calls[4].resolve(ok({ items: [newCard], settings: SETTINGS, state_version: 2 }));
  await flush();
  assert.equal(calls.length, 5, 'the later reconnects share one follow-up snapshot');
  await Promise.all([first, second, third]);
  assert.equal(st.state.connection, 'online');
  assert.equal(st.state.version, 2);
  assert.deepEqual(st.state.items, [newCard]);
  assert.equal(st.state.byId.has(oldCard.id), false);
});

for (const pendingWrite of [false, true]) {
  const condition = pendingWrite ? 'with a pending write' : 'without pending writes';
  test(`a newer reconnect survives an older snapshot failure ${condition}`, async (t) => {
    const oldCard = { id: 'old' };
    const initialVersion = pendingWrite ? 1 : 12;
    await seed([oldCard], initialVersion);
    const calls = heldFetch(t);

    st.state.connection = 'offline';
    const first = st.checkServer();
    assert.equal(calls[0]?.path, '/api/version');
    calls[0].resolve(ok({ state_version: initialVersion }));
    await flush();
    const oldRead = calls[1];
    assert.equal(oldRead?.path, '/api/state');

    const saved = { id: 'saved', title: 'Capture' };
    if (pendingWrite) {
      const write = st.mutate({ method: 'POST', path: '/api/items', body: { fields: { title: saved.title } } });
      assert.equal(calls[2]?.path, '/api/items');
      calls[2].reject(new TypeError('connection reset'));
      await assert.rejects(write, NetworkError);
    } else {
      const lost = st.checkServer();
      assert.equal(calls[2]?.path, '/api/version');
      calls[2].reject(new TypeError('connection reset'));
      await lost;
    }
    assert.equal(st.state.connection, 'offline');

    const second = st.checkServer();
    assert.equal(calls[3]?.path, '/api/version');
    calls[3].resolve(ok({ state_version: 2 }));
    await flush();
    assert.equal(st.state.connection, 'online');
    assert.equal(calls.length, 4, 'the newer reconnect waits for the old snapshot');

    oldRead.reject(new TypeError('connection reset'));
    await flush();
    if (pendingWrite) {
      const replay = calls[4];
      assert.equal(replay?.path, '/api/requests/replay', 'the newer reconnect replays the pending write');
      assert.equal(replay.body.request_id, calls[2].init.headers['X-Request-Id']);
      replay.resolve(ok({ outcome: 'replayed', status: 201, response: { item: saved, state_version: 2 } }));
      await flush();
    }

    const latestCard = { id: 'latest' };
    const items = pendingWrite ? [oldCard, saved, latestCard] : [latestCard];
    const version = pendingWrite ? 3 : 2;
    const snapshotIndex = pendingWrite ? 5 : 4;
    const snapshot = calls[snapshotIndex];
    assert.equal(snapshot?.path, '/api/state', 'the newer reconnect reads a fresh snapshot');
    snapshot.resolve(ok({ items, settings: SETTINGS, state_version: version }));
    await Promise.all([first, second]);
    assert.equal(st.state.connection, 'online');
    assert.equal(st.state.version, version);
    assert.deepEqual(st.state.items, items);
    assert.equal(st.state.unconfirmed.length, 0);
    assert.equal(calls.length, snapshotIndex + 1);
  });
}

for (const reconnectDuringRead of [true, false]) {
  const timing = reconnectDuringRead ? 'during the held snapshot' : 'after the held snapshot';
  test(`a write with a lost reply is replayed when the next reconnect arrives ${timing}`, async (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const original = { id: 'item000001', title: 'Before', revision: 1 };
    const patch = { title: 'After' };
    const projected = { ...original, ...patch };
    const saved = { ...projected, revision: 2 };
    await seed([original], 12);
    const calls = heldFetch(t);

    st.state.connection = 'offline';
    const first = st.checkServer();
    assert.equal(calls[0]?.path, '/api/version');
    calls[0].resolve(ok({ state_version: 12 }));
    await flush();
    const oldRead = calls[1];
    assert.equal(oldRead?.path, '/api/state');
    const oldSnapshot = ok({ items: [original], settings: SETTINGS, state_version: 12 });

    const path = `/api/items/${original.id}`;
    const write = st.mutate({
      method: 'PATCH', path, body: { revision: original.revision, patch },
      project: () => st.projectPatch(original.id, patch),
    });
    const sent = calls[2];
    assert.equal(sent?.path, path);
    sent.reject(new TypeError('connection reset'));
    await assert.rejects(write, NetworkError);
    assert.equal(st.state.connection, 'offline');
    assert.equal(st.state.unconfirmed.length, 1);

    if (!reconnectDuringRead) {
      oldRead.resolve(oldSnapshot);
      await first;
      assert.equal(st.state.connection, 'offline', 'the held snapshot must preserve the offline state');
    }

    const second = st.checkServer();
    assert.equal(calls[3]?.path, '/api/version');
    calls[3].resolve(ok({ state_version: 13 }));
    await flush();
    if (reconnectDuringRead) {
      assert.equal(calls.length, 4, 'the second reconnect waits for the active snapshot');
      oldRead.resolve(oldSnapshot);
      await flush();
    }

    const replay = calls[4];
    assert.equal(replay?.path, '/api/requests/replay', 'the second reconnect replays the pending write');
    assert.equal(replay.body.request_id, sent.init.headers['X-Request-Id']);
    assert.deepEqual(st.getItem(original.id), projected, 'the stale snapshot preserves the pending projection');
    replay.resolve(ok({ outcome: 'replayed', status: 200, response: { item: saved, state_version: 13 } }));
    await flush();

    const items = [saved, { id: 'other' }];
    assert.equal(calls[5]?.path, '/api/state', 'replay is followed by a fresh snapshot');
    calls[5].resolve(ok({ items, settings: SETTINGS, state_version: 13 }));
    await Promise.all([first, second]);
    assert.equal(st.state.connection, 'online');
    assert.equal(st.state.version, 13);
    assert.deepEqual(st.state.items, items);
    assert.equal(st.state.unconfirmed.length, 0);
    assert.equal(st.isPending(original.id), false);
    assert.equal(calls.length, 6);
  });
}

test('overlapping retries re-send every unconfirmed change once, in order', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await seed([], 5);
    st.state.connection = 'offline';
    const entry = (requestId) => ({ requestId, method: 'POST', path: '/api/items', bodyText: '{}', sentAfterVersion: 4, label: requestId });
    st.state.unconfirmed = [entry('r1'), entry('r2')];
    const calls = heldFetch(t);
    const runs = [st.retryUnconfirmed(), st.retryUnconfirmed()];
    await answerAll(calls, { value: 5 });
    await Promise.all(runs);
    const sent = calls.filter((c) => c.path === '/api/requests/replay').map((c) => c.body.request_id);
    assert.deepEqual(sent, ['r1', 'r2']);
    assert.equal(st.state.unconfirmed.length, 0);
  } finally {
    mock.timers.reset();
  }
});

test('a lost write is re-sent only through replay, with its exact bytes and first-send version', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await seed([{ id: 'item000001', revision: 2, title: 'Trip “Ö”' }], 7);
    const calls = heldFetch(t);
    const write = st.mutate({ method: 'PATCH', path: '/api/items/item000001', body: { revision: 2, patch: { title: 'Trip “Ö”' } } });
    await flush();
    const first = calls[0];
    assert.equal(first.path, '/api/items/item000001');
    const requestId = first.init.headers['X-Request-Id'];
    first.reject(new TypeError('connection reset'));
    await assert.rejects(write, NetworkError);
    assert.ok(st.isPending('item000001'));
    assert.equal(st.isPending('item00000'), false, 'a prefix of the id is a different item');
    // Other writes landed meanwhile; the retry must still quote version 7.
    st.state.version = 9;
    const retry = st.retryUnconfirmed();
    await answerAll(calls, { value: 9 });
    await retry;
    const replay = calls.find((c) => c.path === '/api/requests/replay');
    assert.equal(replay.init.headers['X-Request-Id'], undefined, 'the id travels in the envelope');
    assert.deepEqual({ ...replay.body, body_b64: decode(replay.body.body_b64) }, {
      mode: 'resend', request_id: requestId, method: 'PATCH', path: '/api/items/item000001',
      body_b64: first.init.body, sent_after_version: 7,
    });
    assert.equal(calls.filter((c) => c.path === '/api/items/item000001').length, 1, 'never re-sent on the normal route');
  } finally {
    mock.timers.reset();
  }
});

test('routes without replay keep re-sending with the same request id', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await seed([], 3);
    const calls = heldFetch(t);
    const write = st.mutate({ method: 'POST', path: '/api/examples', body: {} });
    await flush();
    calls[0].reject(new TypeError('connection reset'));
    await assert.rejects(write, NetworkError);
    const retry = st.retryUnconfirmed();
    await answerAll(calls, { value: 3 });
    await retry;
    const sends = calls.filter((c) => c.path === '/api/examples');
    assert.equal(sends.length, 2);
    assert.equal(sends[1].init.headers['X-Request-Id'], sends[0].init.headers['X-Request-Id']);
    assert.equal(sends[1].init.body, sends[0].init.body);
  } finally {
    mock.timers.reset();
  }
});

test('an indeterminate replay rolls the projection back and is reported as unknown', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await seed([{ id: 'item000001', revision: 2, title: 'Trip', status: 'next' }], 7);
    const calls = heldFetch(t);
    const write = st.mutate({
      method: 'PATCH', path: '/api/items/item000001', body: { revision: 2, patch: { status: 'done' } },
      project: () => st.projectPatch('item000001', { status: 'done' }),
    });
    await flush();
    assert.equal(st.getItem('item000001').status, 'done');
    calls[0].reject(new TypeError('connection reset'));
    await assert.rejects(write, NetworkError);
    const retry = st.retryUnconfirmed();
    await answerAll(calls, { value: 7 }, (call) => (call.path === '/api/requests/replay'
      ? { ok: false, status: 409, json: async () => ({ error: 'replay_indeterminate', message: 'Read back before attempting another change.' }) }
      : null));
    const failures = await retry;
    assert.equal(failures.length, 1);
    assert.equal(failures[0].indeterminate, true);
    assert.equal(failures[0].message, st.INDETERMINATE_MESSAGE);
    assert.equal(st.isPending('item000001'), false);
  } finally {
    mock.timers.reset();
  }
});

test('a draft whose answer was lost is re-sent through replay, even after a reload', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await seed([], 4);
    st.state.drafts = [];
    st.addDraft({ title: 'Call the plumber' });
    const [draft] = st.state.drafts;
    const calls = heldFetch(t);
    const first = st.sendDraft(draft);
    await flush();
    calls[0].reject(new TypeError('connection reset'));
    await assert.rejects(first, NetworkError);
    // A reload loses the in-memory queue but keeps the stored draft and its send mark.
    st.state.unconfirmed = [];
    st.state.connection = 'online';
    const stored = JSON.parse(localStorage.getItem('planning.drafts.v1'));
    assert.deepEqual(stored[0].sent, { version: 4, body: calls[0].init.body });
    st.state.version = 6;
    const second = st.sendDraft(stored[0]);
    const replay = calls[1];
    assert.equal(replay.path, '/api/requests/replay');
    replay.resolve(ok({ outcome: 'applied_now', status: 201,
      response: { item: { id: 'item000001', title: 'Call the plumber' }, state_version: 7 } }));
    await second;
    assert.equal(replay.body.request_id, draft.requestId);
    assert.equal(replay.body.sent_after_version, 4);
    assert.equal(decode(replay.body.body_b64), calls[0].init.body);
    assert.equal(calls.filter((c) => c.path === '/api/items').length, 1);
    assert.equal(st.state.drafts.length, 0);
  } finally {
    mock.timers.reset();
  }
});

test('a draft the server refused is sent normally next time', async (t) => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    await seed([], 4);
    st.state.drafts = [];
    st.addDraft({ title: '' });
    const calls = heldFetch(t);
    const first = st.sendDraft(st.state.drafts[0]);
    await flush();
    calls[0].resolve({ ok: false, status: 400, json: async () => ({ error: 'invalid', message: 'Title required.' }) });
    await assert.rejects(first, ApiError);
    assert.equal(st.state.drafts[0].sent, null);
  } finally {
    mock.timers.reset();
  }
});

test('the request timeout also covers a response body that never arrives', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    globalThis.fetch = async (path, init) => ({
      ok: true,
      status: 200,
      json: () => new Promise((_, reject) => {
        init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      }),
    });
    let outcome = 'pending';
    api.state().then(() => { outcome = 'resolved'; }, (err) => { outcome = err; });
    await flush();
    mock.timers.tick(15000);
    await flush();
    assert.ok(outcome instanceof NetworkError, `expected a NetworkError, got ${outcome}`);
    assert.match(outcome.message, /did not answer in time/);
  } finally {
    mock.timers.reset();
  }
});

test('imports and restores get a longer timeout than ordinary writes', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    globalThis.fetch = (path, init) => new Promise((_, reject) => {
      init.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    });
    const outcomes = {};
    for (const path of ['/api/import', '/api/backups/restore', '/api/settings']) {
      outcomes[path] = 'pending';
      api.send('POST', path, {}, 'request-0001').catch((err) => { outcomes[path] = err; });
    }
    mock.timers.tick(15000);
    await flush();
    assert.ok(outcomes['/api/settings'] instanceof NetworkError);
    assert.equal(outcomes['/api/import'], 'pending');
    assert.equal(outcomes['/api/backups/restore'], 'pending');
    mock.timers.tick(105000);
    await flush();
    assert.ok(outcomes['/api/import'] instanceof NetworkError);
    assert.ok(outcomes['/api/backups/restore'] instanceof NetworkError);
  } finally {
    mock.timers.reset();
  }
});

test('undoing a change to an item that has since gone says so instead of failing silently', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { patchItem, undoLast } = await import('../public/js/actions.js');
  await seed([{ id: 'item000001', revision: 2, title: 'Trip' }], 5);
  const calls = heldFetch(t);
  const saving = patchItem(st.getItem('item000001'), { title: 'Holiday' }, { label: 'Rename' });
  await flush();
  calls[0].resolve(ok({ item: { id: 'item000001', revision: 3, title: 'Holiday' }, changed: ['title'], state_version: 6 }));
  await saving;
  await seed([], 7); // deleted elsewhere (for example by a replacing import)
  await undoLast();
  assert.equal(calls.length, 1, 'no request is sent');
  assert.match(toasts.lastElementChild.textContent, /no longer exists/);
});

// ------------------------------------------------------------- drag

const dropped = [];
registerDragType('test', { findTarget: () => null, indicate: () => null, drop: (...args) => dropped.push(args) });
initDrag(() => null);
const dragSource = h('div', { dataset: { dragType: 'test', id: 'a' } });
doc.body.append(dragSource);
const pointer = (props) => ({ button: 0, target: dragSource, pointerType: 'mouse', pointerId: 1, clientX: 0, clientY: 0, ...props });

test('another pointer lifting or cancelling does not strand an active drag', () => {
  doc.fire('pointerdown', pointer({}));
  doc.fire('pointermove', pointer({ clientX: 20 }));
  assert.ok(isDragging());
  doc.fire('pointerup', pointer({ pointerId: 2 }));
  doc.fire('pointercancel', pointer({ pointerId: 2 }));
  assert.ok(isDragging(), 'a second finger does not end or cancel the drag');
  doc.fire('pointerup', pointer({ clientX: 20 }));
  assert.equal(isDragging(), false, 'the dragging pointer still ends it');
  assert.equal(doc.querySelector('.drag-layer'), null);
});

test('a second finger during a touch hold cancels the hold instead of hijacking it', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    doc.fire('pointerdown', pointer({ pointerType: 'touch', pointerId: 5 }));
    doc.fire('pointerdown', pointer({ pointerType: 'touch', pointerId: 6 }));
    mock.timers.tick(400);
    assert.equal(isDragging(), false);
    // A single-finger hold still starts a drag.
    doc.fire('pointerdown', pointer({ pointerType: 'touch', pointerId: 7 }));
    mock.timers.tick(400);
    assert.ok(isDragging());
    doc.fire('pointerup', pointer({ pointerType: 'touch', pointerId: 7 }));
    assert.equal(isDragging(), false);
    // A press whose release was never delivered does not block the next one.
    doc.fire('pointerdown', pointer({ pointerId: 8 }));
    doc.fire('pointerdown', pointer({ pointerId: 8 }));
    doc.fire('pointermove', pointer({ pointerId: 8, clientX: 20 }));
    assert.ok(isDragging());
    doc.fire('pointerup', pointer({ pointerId: 8 }));
    assert.equal(isDragging(), false);
  } finally {
    mock.timers.reset();
  }
});

// ------------------------------------------------------------- date editor

test('a double-clicked Add date sends one change', async (t) => {
  const item = { id: 'item000001', revision: 2, title: 'Trip', dates: [] };
  await seed([item], 5);
  const calls = heldFetch(t);
  const closed = openDateEditor({ item, defaults: { kind: 'target', precision: 'day', value: '2026-11-14' } });
  const add = doc.querySelectorAll('button').find((b) => b.textContent === 'Add date');
  add.listeners.click.forEach((fn) => fn());
  add.listeners.click.forEach((fn) => fn());
  await flush();
  assert.equal(calls.length, 1);
  assert.equal(calls[0].body.revision, 2);
  calls[0].resolve(ok({ item: { ...item, revision: 3 }, changed: [], state_version: 6 }));
  assert.equal(await closed, true);
});

test('script-scheme links are never rendered as live hrefs', () => {
  assert.equal(h('a', { href: 'https://example.com/a' }).href, 'https://example.com/a');
  assert.equal(h('a', { href: '#/board' }).href, '#/board');
  for (const bad of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\tscript:alert(1)', 'data:text/html,x', 'vbscript:x']) {
    const a = h('a', { href: bad });
    assert.equal(a.href, '', bad);
    assert.equal(a.getAttribute('href'), null, bad);
  }
});
