import { expect, it } from 'vitest';
import { REPLAY_FEATURE } from '../../core';
import { createPlannerLive } from '../adapter';
import type { PlannerTransport } from '../transport';
import { failure } from './support';

it('a Check before this session has read the Planner says the Planner is unreachable, not that it cannot check', async () => {
  let down = false;
  const transport: PlannerTransport = {
    async call(route) {
      if (down) return { ok: false, kind: 'unavailable' };
      if (route === 'version') return { ok: true, status: 200, body: { state_version: 4, features: [REPLAY_FEATURE] }, replayed: false };
      return { ok: false, kind: 'unknown' };
    },
  };
  const before = createPlannerLive(transport);
  await failure(before.port.create({ title: 'Book the hall' }, 'req-00000001'));
  const kept = before.recovery.exportIntent('req-00000001')!;
  // HQ restarts while the Planner is down; the kept write is adopted and the user presses Check.
  down = true;
  const after = createPlannerLive(transport);
  expect(after.recovery.adoptIntent(kept)).toBe(true);
  expect(await failure(after.recovery.check('req-00000001'))).toEqual({ kind: 'unavailable', reason: 'unreachable' });
});
