import assert from 'node:assert/strict';
import test from 'node:test';
import { digestOf } from '../../../connector/src/canonical.ts';
import { intakeEvidence, type ExecutionStatus } from '../../../connector/src/evidence.ts';
import { syntheticEvidence } from '../../../connector/src/fakes.ts';
import { brandId } from '../../../connector/src/ids.ts';
import { doubles, compareSlot, frozen, sent, source } from '../test/doubles.ts';
import { createRunsEnvironment } from './env.ts';
import { SIMULATED_DESTINATION } from './pipeline.ts';

for (const which of ['get', 'list'] as const) test('one failed ' + which + ' after a send', async () => {
  const { runs, session, d } = await frozen();
  const store = d.outboxStore as unknown as Record<string, (...a: unknown[]) => Promise<unknown>>;
  const real = store[which]!.bind(d.outboxStore);
  let armed = false, failed = 0;
  store[which] = async (...a) => { if (armed) { armed = false; failed++; throw new Error('storage is busy'); } return real(...a); };
  // refreshHandoff is the last step of the pipeline's own submit here, so the next read is the panel's re-read.
  const orig = session.refreshHandoff.bind(session);
  session.refreshHandoff = async (port) => { const r = await orig(port); armed = true; return r; };
  runs.controller.subscribe(() => { runs.controller.view(); }); // as useSyncExternalStore does
  runs.controller.requestSend();
  const result = await runs.controller.confirm().catch((e: Error) => e);
  armed = false; session.refreshHandoff = orig;
  const v = runs.controller.view();
  console.log(which, 'failed reads', failed, '| confirm ->', result instanceof Error ? 'REJECTED ' + result.message : result?.outcome, '| busy', v.busy, '| reason', v.sendDisabledReason, '| sends', session.state.sends.length);
  runs.controller.cancel(); // stands in for "always emit": it only drops the cached view (and the acknowledgement)
  const after = runs.controller.view();
  console.log(which, 'after emit | busy', after.busy, '| sendEnabled', after.sendEnabled, '| reason', after.sendDisabledReason, '| status', after.status?.state ?? null);
  if (after.sendEnabled) { runs.controller.requestSend(); const again = await runs.controller.confirm().catch((e: Error) => e); console.log(which, 'second send ->', again instanceof Error ? again.message : JSON.stringify(again), '| sends', session.state.sends.length, '| attempts', [...d.outbox.backing.values()].map(x => x.record.attempts.length)); }
  await runs.pipeline.refresh(session);
  console.log(which, 'after Refresh | sendEnabled', runs.controller.view().sendEnabled, '| status', runs.controller.view().status?.state ?? null);
});
