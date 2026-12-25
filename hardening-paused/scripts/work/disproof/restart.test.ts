import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { createFixturePlanner, createWorkStore, REPLAY_FEATURE } from '../../core';
import { clock, counter, memoryPersistence, settled } from '../../core/test/queue-support';
import { recoveryText, syncIndicator } from '../../board/SyncStatus';
import { createPlannerLive } from '../adapter';
import type { PlannerTransport } from '../transport';
import { fixtureTransport } from './support';

const log: string[] = [];
/** Session 1 loses the answer to an edit; HQ restarts as session 2 with the Planner down. */
async function restart(features: string[]) {
  const now = clock();
  const fixture = createFixturePlanner({ now, newId: counter('item'), features });
  await fixture.port.create({ title: 'Book the hall', status: 'next' }, 'other-00000001');
  const wire = fixtureTransport(fixture); let disk = memoryPersistence();
  let down = false; const calls: string[] = [];
  const transport: PlannerTransport = { async call(route, params) { calls.push(route); return down ? { ok: false, kind: 'unavailable' } : wire.transport.call(route, params); } };
  const open = () => { const live = createPlannerLive(transport); return createWorkStore(live.port, { now, newRequestId: counter('req-' + calls.length + '-', 8), recovery: live.recovery, persistence: disk.persistence }); };
  const one = open(); await one.load();
  const id = one.getState().items[0]!.id;
  wire.next('patch', 'lose-response');
  await one.patch(id, { notes: 'Ask Ann' }); await settled();
  expect(one.getState().unconfirmed).toHaveLength(1);
  down = true; calls.length = 0;
  disk = memoryPersistence(disk.document()); // a new process reads the same document afresh
  const two = open(); await two.load(); await two.poll(); await settled();
  return { two, id, disk, calls, up: () => { down = false; } };
}
const see = (label: string, s: ReturnType<typeof createWorkStore>, calls: string[]) => { const st = s.getState(); log.push(`${label}: connection ${st.connection.status}, bar ${JSON.stringify(syncIndicator(st)?.label)}, row ${JSON.stringify(st.unconfirmed.map((u) => recoveryText(u).slice(0, 62)))}, queued ${st.queued.length}, sent ${JSON.stringify(calls.splice(0))}`); };

it('restart with the Planner down, then Check', async () => {
  const h = await restart([REPLAY_FEATURE]);
  see('before Check       ', h.two, h.calls);
  await h.two.reconcile(); await settled(); see('after Check        ', h.two, h.calls);
  const disk = JSON.stringify((h.disk.document() as { unconfirmed: { recovery?: unknown }[] }).unconfirmed.map((u) => u.recovery ?? null)); log.push('kept on disk        ' + disk);
  h.up(); await h.two.reconcile(); await settled(); see('Planner back, Check', h.two, h.calls);
  const old = await restart([]);
  await old.two.reconcile(); await settled(); see('OLD Planner, down   ', old.two, old.calls);
  old.up(); await old.two.reconcile(); await settled(); see('OLD Planner, back   ', old.two, old.calls);
  writeFileSync('/tmp/claude-0/s/438329747010/scratchpad/planner/workui/w4-' + (process.env.VARIANT ?? 'base') + '.txt', log.join('\n') + '\n');
});
