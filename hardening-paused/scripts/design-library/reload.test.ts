/** Reading saved state back after an action can fail. */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { DestinationId } from '../src/ids.ts';
import { createConnectorController } from '../src/controller.ts';
import { createMemoryEvidenceStore, syntheticCatalog } from '../src/fakes.ts';
import { createHarness } from './harness.ts';

const FAKE = 'dest.fake-existing' as DestinationId;

async function setup() {
  const h = await createHarness();
  const evidence = createMemoryEvidenceStore();
  let failList = false;
  // Every saved-state read takes one storage round trip, answered in order.
  const trip = async <T>(read: () => Promise<T>): Promise<T> => { await new Promise(resolve => setTimeout(resolve, 2)); return read(); };
  const outbox: typeof h.outbox = { ...h.outbox, get: (id) => trip(() => h.outbox.get(id)), list: () => trip(async () => {
    if (failList) { failList = false; throw new Error('storage is busy'); }
    return h.outbox.list();
  }) };
  const controller = createConnectorController({ outbox, transports: h.transports, clock: h.clock, getCatalog: syntheticCatalog,
    evidence: { ...evidence, listByDispatch: (id) => trip(() => evidence.listByDispatch(id)) } });
  // The panel reads the view on every change, as useSyncExternalStore does.
  controller.subscribe(() => { controller.view(); });
  return { h, controller, evidence, failNextList: () => { failList = true; } };
}

describe('connector controller readback', () => {
  it('reports a send and stops showing it as busy when the read after it fails', async () => {
    const { h, controller, failNextList } = await setup();
    await controller.setPacket(h.packet);
    await controller.select(FAKE);
    controller.requestSend();
    failNextList();
    const result = await controller.confirm().catch((error: Error) => error);
    assert.equal(h.receiver.calls.send, 1);
    assert.equal(controller.view().busy, false, 'the panel stays disabled');
    assert.ok(!(result instanceof Error), `the send result was replaced by "${String(result)}"`);
    assert.equal(result?.outcome, 'attempted');
  });
});
