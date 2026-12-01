import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Placement } from '../../../canvas/src/contract.ts';
import { createFakeFlowStorage } from '../../../flows/src/fakes.ts';
import { createFlowRepository, type FlowRepository } from '../../../flows/src/repository.ts';
import { checkout } from '../../../flows/test/fixtures.ts';
import type { ProjectContent } from '../../../projects/src/content.ts';
import { createBoardConnectPort, endFor } from '../board-connect-port.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from '../project-versions.ts';

const viewport = { w: 390, h: 844, dpr: 3 };
const version = (id: string, viewId: string, route: string) => ({ id, viewId, ordinal: 1, label: `${viewId} v1`, createdAt: '2026-01-01T00:00:00Z', origin: 'imported', capture: { route, viewport, captureDigest: `sha256:${id}` } });
const content = {
  schema: 'x', projectId: 'project-synthetic', links: [], updatedAt: '2026-01-01T00:00:00Z',
  views: [{ id: 'view-cart', title: 'Cart', kind: 'page' }, { id: 'view-checkout', title: 'Checkout', kind: 'page' }, { id: 'view-gift', title: 'Gift a tin', kind: 'page' }],
  versions: [version('v-cart-3', 'view-cart', '/cart'), version('v-checkout-2', 'view-checkout', '/checkout'), version('v-gift-1', 'view-gift', '/gift')],
} as unknown as ProjectContent;
const placement = (id: string, revision: string, providerId = PROJECT_VERSIONS_PROVIDER_ID): Placement =>
  ({ id, ref: { providerId, entityId: `view/${revision}`, revision }, frame: { x: 0, y: 0, width: 10, height: 10 }, artboardId: null, locked: false, hidden: false }) as unknown as Placement;

async function world(extra: { flows?: boolean; wrap?: (repo: FlowRepository) => FlowRepository } = {}) {
  const repository = createFlowRepository(createFakeFlowStorage());
  if (extra.flows !== false) await repository.save(checkout());
  const events = { changed: 0, opened: 0 };
  let n = 0;
  const port = createBoardConnectPort({
    isScreen: () => true, readContent: async () => content,
    flows: async () => ({ repository: extra.wrap?.(repository) ?? repository, list: () => repository.listForProject('project-synthetic' as never) }),
    changed: () => { events.changed += 1; }, open: () => { events.opened += 1; }, newId: (prefix) => `${prefix}-t${(n += 1)}`,
  });
  return { port, repository, events };
}

describe('the board link tool on this project', () => {
  it('only screens from the project-views provider can link', async () => {
    const { port } = await world();
    assert.equal(port.canConnect(placement('a', 'v-cart-3')), true);
    assert.equal(port.canConnect(placement('b', 'x', 'hq.design.components')), false);
  });

  it('reads the capture record a version came from, and the view’s name as the title', () => {
    assert.deepEqual(endFor(content, placement('a', 'v-cart-3')), { versionId: 'v-cart-3', title: 'Cart', route: '/cart', viewport, captureDigest: 'sha256:v-cart-3' });
    assert.equal(endFor(content, placement('a', 'v-missing')), null);
  });

  it('writes the link into the flow, says so, and tells the board to re-read', async () => {
    const { port, repository, events } = await world();
    const result = await port.link(placement('a', 'v-cart-3'), placement('b', 'v-gift-1'));
    assert.equal(result.status, 'linked');
    if (result.status !== 'linked') return;
    assert.equal(result.flowTitle, 'Checkout');
    assert.equal(result.summary, 'linked Cart to Gift a tin');
    assert.equal(result.spoken, 'Linked Cart to Gift a tin in Checkout. Push, 240 milliseconds.');
    assert.equal(events.changed, 1);
    const stored = await repository.load('flow-checkout' as never);
    assert.equal(stored.status === 'ok' && stored.flow.hotspots.length, checkout().hotspots.length + 1);
    assert.equal(stored.status === 'ok' && stored.flow.screens.some((screen) => screen.versionId === 'v-gift-1'), true, 'the target got a step');
  });

  it('undoes and redoes through the same store, telling the board each time', async () => {
    const { port, repository, events } = await world();
    const result = await port.link(placement('a', 'v-cart-3'), placement('b', 'v-gift-1'));
    assert.equal(result.status, 'linked');
    if (result.status !== 'linked') return;
    assert.deepEqual(await result.undo(), { ok: true });
    const undone = await repository.load('flow-checkout' as never);
    assert.equal(undone.status === 'ok' && undone.flow.hotspots.length, checkout().hotspots.length);
    assert.deepEqual(await result.redo(), { ok: true });
    assert.equal(events.changed, 3);
  });

  it('refuses an undo after someone else edited the flow, with a way to Flows', async () => {
    const { port, repository, events } = await world();
    const result = await port.link(placement('a', 'v-cart-3'), placement('b', 'v-gift-1'));
    assert.equal(result.status, 'linked');
    if (result.status !== 'linked') return;
    const current = await repository.load('flow-checkout' as never);
    assert.equal(current.status, 'ok');
    if (current.status === 'ok') await repository.save({ ...current.flow, title: 'Checkout, reworded' });
    const outcome = await result.undo();
    assert.equal(outcome.ok, false);
    if (outcome.ok) return;
    assert.equal(outcome.message, 'Checkout changed since this link was made. Nothing was undone.');
    outcome.open?.();
    assert.equal(events.opened, 1);
    assert.equal(events.changed, 1, 'a refused undo changes nothing');
  });

  it('says when the source is in no flow, when a screen is not in the project, and refuses a repeat', async () => {
    const { port } = await world();
    const empty = await world({ flows: false });
    assert.equal((await empty.port.link(placement('a', 'v-cart-3'), placement('b', 'v-gift-1'))).status, 'not-in-a-flow');
    assert.equal((await port.link(placement('a', 'v-nope'), placement('b', 'v-gift-1'))).status, 'refused');
    // Cart already links to Checkout (the Checkout hotspot), so the same link is not made twice.
    assert.equal((await port.link(placement('a', 'v-cart-3'), placement('b', 'v-checkout-2'))).status, 'refused');
  });
});

it('reconciles link and retarget replies lost after commit and retains their Undo entries', async () => {
  let loseReply = true;
  const { port, repository, events } = await world({ wrap: (stored) => ({
    ...stored,
    async save(...args) {
      await stored.save(...args);
      if (loseReply) throw new Error('Lost acknowledgement');
    },
  }) });
  const link = await port.link(placement('a', 'v-cart-3'), placement('b', 'v-gift-1'));
  assert.ok(link.status === 'linked');
  const saved = await repository.load(checkout().id);
  assert.ok(saved.status === 'ok');
  const hotspot = saved.flow.hotspots.at(-1)!;
  const retarget = await port.retarget!.apply(checkout().id, hotspot.id, { kind: 'back' });
  assert.ok(retarget.status === 'linked');
  loseReply = false;
  assert.deepEqual(await retarget.undo(), { ok: true });
  assert.deepEqual(await link.undo(), { ok: true });
  const restored = await repository.load(checkout().id);
  assert.ok(restored.status === 'ok');
  assert.deepEqual(restored.flow, checkout());
  assert.equal(events.changed, 4);
});

it('reports an unresolved save and refreshes the board without retrying the write', async () => {
  let attempted = 0;
  const { port, events } = await world({ wrap: (stored) => ({
    ...stored,
    async load(...args) {
      if (attempted > 0) throw new Error('Read-back unavailable');
      return stored.load(...args);
    },
    async save() { attempted += 1; throw new Error('Lost acknowledgement'); },
  }) });
  const result = await port.link(placement('a', 'v-cart-3'), placement('b', 'v-gift-1'));
  assert.ok(result.status === 'uncertain');
  assert.match(result.message, /couldn’t confirm/i);
  assert.equal(attempted, 1);
  assert.equal(events.changed, 1);
});
