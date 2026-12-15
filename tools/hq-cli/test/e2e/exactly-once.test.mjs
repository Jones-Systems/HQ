// The lossy-transport properties of ../exactly-once.mjs against the real
// in-tree Planner: every request the driver lets through is a real HTTP request
// to a real service process, and the oracle is that service's own state version.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Agent, request } from 'node:http';
import { withService } from './service.mjs';
import { drive } from '../exactly-once.mjs';
import { Coverage, PROPERTY_SEEDS } from '../property-support.mjs';
import { scratch } from '../write-fixtures.mjs';

const optIn = process.env.HQ_CLI_E2E === '1' ? false : 'Set HQ_CLI_E2E=1 to run the in-tree synthetic Planner E2E';

test('in-tree Planner: the reported effect is what the service did, and unknown outcomes reconcile to exactly once', { skip: optIn }, async t => {
  const files = await scratch(t);
  const coverage = new Coverage();
  const agent = new Agent({ keepAlive: true, maxSockets: 4 });
  const exchange = (url, { method = 'GET', headers = {}, body } = {}) => new Promise((resolve, reject) => {
    const outgoing = request(url, { method, headers, agent }, incoming => {
      const chunks = [];
      incoming.on('data', chunk => chunks.push(chunk));
      incoming.on('error', reject);
      incoming.on('end', () => resolve(new Response(Buffer.concat(chunks), { status: incoming.statusCode, headers: incoming.headers })));
    });
    outgoing.on('error', reject);
    outgoing.end(body);
  });
  try {
    const outcomes = await Promise.allSettled(PROPERTY_SEEDS.slice(0, 2).map(seed => withService(async ({ origin }) => {
      const backend = {
        origin,
        state: async () => (await exchange(`${origin}/api/state`)).json(),
        deliver: exchange,
      };
      // A timeout fault waits out the real timeout, so that is set far above what a loopback request takes.
      await drive({ seed, steps: 70, backend, scratch: files, coverage, timeoutMs: 250 });
    })));
    const errors = outcomes.filter(o => o.status === 'rejected').map(o => o.reason);
    if (errors.length === 1) throw errors[0];
    if (errors.length > 1) throw new AggregateError(errors, errors.map(e => e?.message ?? String(e)).join('; '));
  } finally {
    agent.destroy();
  }
  const required = ['op:create', 'op:update', 'op:update_stale', 'op:move', 'op:move_wrong_anchor', 'op:archive', 'op:settings', 'op:batch_atomic', 'op:batch_sequential',
    'fault:lost_request', 'fault:lost_response', 'exit:0', 'exit:4', 'exit:6', 'exit:7', 'effect:applied', 'effect:unknown', 'intent:on_disk_before_send',
    'check:not_applied', 'check:replayed', 'replay:replayed', 'replay:applied_now', 'resume:applied'];
  assert.deepEqual(coverage.missing(required), [], JSON.stringify(coverage.counts));
});
