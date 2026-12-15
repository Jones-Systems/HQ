// The CLI's write contract over a lossy transport, against an in-memory
// stand-in for the service. The properties and the driver are in
// exactly-once.mjs; test/e2e/exactly-once.test.mjs runs the same driver
// against the real Planner.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { PlannerSim } from './planner-sim.mjs';
import { drive, FAULTS } from './exactly-once.mjs';
import { Coverage, seedsUnderTest, PROPERTY_SEEDS } from './property-support.mjs';
import { scratch } from './write-fixtures.mjs';

const STEPS = 120;
export function simulated() {
  const sim = new PlannerSim();
  return {
    origin: 'http://127.0.0.1:3210',
    state: async () => sim.state(),
    deliver: async (url, init) => {
      const answer = sim.handle(init.method, new URL(url).pathname, init.headers, init.body);
      return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { 'content-type': 'application/json', ...(answer.replayed ? { 'x-replayed': '1' } : {}) } });
    },
  };
}
// Every operation, every transport fault and every way an outcome is settled must be reached by the fixed seeds.
export const REQUIRED = [
  ...['create', 'create_refused', 'update', 'update_stale', 'update_missing', 'move', 'move_wrong_anchor', 'archive', 'restore', 'reviewed', 'settings', 'batch_atomic', 'batch_sequential', 'read_status', 'read_list', 'read_get'].map(kind => `op:${kind}`),
  ...Object.keys(FAULTS).map(kind => `fault:${kind}`),
  ...[0, 3, 4, 5, 6, 7, 8].map(code => `exit:${code}`),
  ...['none', 'applied', 'unknown', 'partial'].map(effect => `effect:${effect}`),
  'intent:on_disk_before_send', 'check:not_applied', 'check:replayed', 'replay:replayed', 'replay:applied_now', 'replay:refused', 'replay:lost_again', 'replay:other_endpoint_refused',
  'resume:applied', 'resume:replayed', 'resume:after_partial', 'resume:after_unknown', 'batch_item:unknown', 'batch_item:failed', 'batch_item:not_attempted',
];

// Durability of atomicJSON's fsync sequence is verified directly in core.test.mjs and e2e/exactly-once.test.mjs.
// Here we exercise the in-memory PlannerSim write contract; intent files are still written and atomically renamed on disk.
async function withoutFsync(action) {
  const original = fs.fsyncSync;
  fs.fsyncSync = () => {};
  syncBuiltinESMExports();
  try { return await action(); }
  finally { fs.fsyncSync = original; syncBuiltinESMExports(); }
}

test('a seed always produces the same commands and faults', async t => {
  const files = await scratch(t);
  await withoutFsync(async () => {
    const runs = [];
    for (let round = 0; round < 2; round++) runs.push((await drive({ seed: PROPERTY_SEEDS.at(-1), steps: 40, backend: simulated(), scratch: files, coverage: new Coverage() })).trace.map(line => line.replace(/"[^"]*\.writes-[^"]*"/g, '"<file>"')));
    assert.deepEqual(runs[0], runs[1]);
  });
});

test('fixed seeds: the reported effect is what the service did, and unknown outcomes reconcile to exactly once', async t => {
  const files = await scratch(t);
  const coverage = new Coverage();
  await withoutFsync(async () => {
    for (const seed of PROPERTY_SEEDS) await drive({ seed, steps: STEPS, backend: simulated(), scratch: files, coverage });
    assert.deepEqual(coverage.missing(REQUIRED), [], JSON.stringify(coverage.counts));
    for (const seed of seedsUnderTest().slice(PROPERTY_SEEDS.length)) await drive({ seed, steps: STEPS, backend: simulated(), scratch: files, coverage });
  });
});
