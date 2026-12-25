// A private proxy in front of the Planner answers 502/503/504 itself when it
// loses the Planner, before or after the Planner applied the write. That answer
// is not a refusal by the Planner, so the page must treat the outcome as unknown.

import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import { installFakeDom } from './fake_dom.mjs';

installFakeDom();
const { NetworkError } = await import('../public/js/api.js');
const st = await import('../public/js/state.js');

const json = (status, body) => ({ ok: status < 400, status, json: async () => structuredClone(body) });
const gateway = (status = 502) => ({ ok: false, status, json: async () => JSON.parse('<html>Bad Gateway</html>') });
const snapshot = (version, items = []) => ({ items, settings: st.state.settings, state_version: version });

beforeEach(() => {
  st.state.items = [];
  st.state.byId = new Map();
  st.state.phase = 'ready';
  st.state.connection = 'online';
  st.state.version = 5;
  st.state.unconfirmed = [];
  st.state.lastError = null;
});

for (const status of [502, 503, 504]) {
  test(`a create answered ${status} by a proxy stays unconfirmed and is settled through replay`, async () => {
    const calls = [];
    globalThis.fetch = async (path, init) => { calls.push({ path, init }); return gateway(status); };
    await assert.rejects(st.mutate({ method: 'POST', path: '/api/items', body: { fields: { title: 'Trip' } } }), NetworkError);
    assert.equal(st.state.unconfirmed.length, 1, 'kept for replay instead of reported as refused');
    const item = { id: 'item000001', revision: 1, title: 'Trip', status: 'inbox', position: 1024, dates: [] };
    globalThis.fetch = async (path, init) => {
      calls.push({ path, init });
      if (path === '/api/version') return json(200, { state_version: 6 });
      if (path === '/api/requests/replay') return json(200, { outcome: 'replayed', status: 201, response: { item, state_version: 6 } });
      return json(200, snapshot(6, [item]));
    };
    await st.checkServer();
    assert.equal(calls.filter((c) => c.path === '/api/items').length, 1, 'never sent again as a new write');
    assert.equal(st.state.unconfirmed.length, 0);
    assert.equal(st.state.connection, 'online');
  });
}

test('a sync check answered by a proxy instead of the Planner shows offline', async () => {
  globalThis.fetch = async () => gateway();
  await st.checkServer();
  assert.equal(st.state.connection, 'offline');
});
