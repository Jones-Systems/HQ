import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { canvasItemId, providerId, type Placement } from '../../../canvas/src/contract.ts';
import { createFakeFlowStorage } from '../../../flows/src/fakes.ts';
import { createFlowRepository, type FlowRepository } from '../../../flows/src/repository.ts';
import { checkout } from '../../../flows/test/fixtures.ts';
import type { ProjectContent } from '../../../projects/src/content.ts';
import { createBoardConnectPort, endFor } from '../board-connect-port.ts';
import { PROJECT_VERSIONS_PROVIDER_ID, projectVersionEntity } from '../project-versions.ts';

const viewport = { w: 390, h: 844, dpr: 3 };
const version = (id: string, viewId: string, route: string) => ({ id, viewId, ordinal: 1, label: `${viewId} v1`, createdAt: '2026-01-01T00:00:00Z', origin: 'imported', capture: { route, viewport, captureDigest: id === 'v-cart-3' ? 'sha256:aa' : `sha256:${id}` } });
const content = {
  schema: 'x', projectId: 'project-synthetic', links: [], updatedAt: '2026-01-01T00:00:00Z',
  views: [{ id: 'view-cart', title: 'Cart', kind: 'page' }, { id: 'view-checkout', title: 'Checkout', kind: 'page' }, { id: 'view-gift', title: 'Gift a tin', kind: 'page' }],
  versions: [version('v-cart-3', 'view-cart', '/cart'), version('v-checkout-2', 'view-checkout', '/checkout'), version('v-gift-1', 'view-gift', '/gift')],
} as unknown as ProjectContent;
const placement = (id: string, revision: string, provider = PROJECT_VERSIONS_PROVIDER_ID): Placement => {
  const entityId = projectVersionEntity(content.projectId, content.versions.find((item) => item.id === revision)?.viewId ?? 'missing');
  return { id: canvasItemId(id), ref: { providerId: providerId(provider), entityId, revision }, frame: { x: 0, y: 0, width: 10, height: 10 }, artboardId: null, locked: false, hidden: false };
};

async function world(extra: { flows?: boolean; wrap?: (repo: FlowRepository) => FlowRepository; readContent?: () => Promise<ProjectContent> } = {}) {
  const repository = createFlowRepository(createFakeFlowStorage());
  if (extra.flows !== false) await repository.save(checkout());
  const events = { changed: 0, opened: 0 };
  let n = 0;
  const port = createBoardConnectPort({
    isScreen: () => true, readContent: extra.readContent ?? (async () => content),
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
    assert.deepEqual(endFor(content, placement('a', 'v-cart-3')), { versionId: 'v-cart-3', title: 'Cart', route: '/cart', viewport, captureDigest: 'sha256:aa' });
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

describe('staging and saving an exact hotspot', () => {
  const from = placement('a', 'v-cart-3'), to = placement('b', 'v-gift-1');
  const area = { x: 15.25, y: 300.125, width: 26, height: 33.875 };

  it('draws in source CSS pixels in either direction without writing the preview or an invalid rectangle', async () => {
    const { port, repository, events } = await world();
    const stage = await port.prepare!(from, to);
    assert.ok(stage.status === 'place-hotspot');
    const { draft } = stage;
    assert.equal(draft.editing, false);
    assert.equal(draft.sourceVersion, 'v-cart-3');
    assert.deepEqual(draft.viewport, viewport);
    assert.deepEqual(draft.areas.map((item) => item.label), ['Checkout', 'Clear cart', 'Help']);
    assert.deepEqual(draft.draw({ x: 0.5, y: 0.75 }, { x: -0.25, y: 0.25 }), { x: 0, y: 211, width: 195, height: 422 });
    assert.deepEqual(draft.draw({ x: 0.5, y: 0.25 }, { x: 1.2, y: 0.75 }), { x: 195, y: 211, width: 195, height: 422 });
    assert.equal(draft.draw({ x: 0, y: 0 }, { x: 0, y: 1 }), null);
    assert.equal(draft.draw({ x: NaN, y: 1 }, { x: 0, y: 0 }), null);
    assert.equal((await draft.save(draft.areas[0]!.rect)).status, 'refused');
    assert.equal(events.changed, 0);
    const before = await repository.load(checkout().id);
    assert.ok(before.status === 'ok' && before.revision === 1);
    assert.deepEqual(before.flow, checkout());
    const saved = await draft.save(area);
    assert.ok(saved.status === 'linked');
    const after = await repository.load(checkout().id);
    assert.ok(after.status === 'ok' && after.revision === 2);
    assert.deepEqual(after.flow.hotspots.at(-1)?.rect, area);
    assert.equal(after.flow.hotspots.at(-1)?.screenId, 'cart');
    assert.deepEqual(after.flow.screens.at(-1)?.versionId, 'v-gift-1');
    assert.equal(events.changed, 1);
    assert.equal((await draft.save(area)).status, 'changed', 'the original draft cannot be committed twice');
  });

  it('reopens the existing route hotspot, preserves its transition, and undoes and redoes only its area', async () => {
    const { port, repository } = await world();
    const stage = await port.prepare!(from, placement('b', 'v-checkout-2'));
    assert.ok(stage.status === 'place-hotspot' && stage.draft.editing);
    const before = checkout();
    const original = before.hotspots[0]!;
    assert.deepEqual(stage.draft.initial, original.rect);
    assert.equal(stage.draft.label, original.label);
    assert.equal(stage.draft.problem(original.rect), null, 'editing does not collide with the original area');
    const result = await stage.draft.save(area);
    assert.ok(result.status === 'linked');
    const read = async () => {
      const current = await repository.load(before.id);
      assert.ok(current.status === 'ok');
      return current.flow;
    };
    const updated = { ...before, hotspots: [{ ...original, rect: area }, ...before.hotspots.slice(1)] };
    assert.deepEqual(await read(), updated);
    assert.deepEqual(await result.undo(), { ok: true });
    assert.deepEqual(await read(), before);
    assert.deepEqual(await result.redo(), { ok: true });
    assert.deepEqual(await read(), updated);
  });

  it('blocks a save after another editor restores identical content at a later revision, including retarget offers', async () => {
    const { port, repository } = await world();
    const stage = await port.prepare!(from, to);
    assert.ok(stage.status === 'place-hotspot');
    const choices = await port.retarget!.options(checkout().id, 'h-promo');
    assert.equal(choices?.revision, 1);
    await repository.save({ ...checkout(), title: 'Someone else’s draft' });
    await repository.save(checkout());
    assert.equal((await stage.draft.save(area)).status, 'changed');
    assert.equal((await port.retarget!.apply(checkout().id, 'h-promo', { kind: 'back' }, choices?.revision)).status, 'changed');
    const unchanged = await repository.load(checkout().id);
    assert.ok(unchanged.status === 'ok' && unchanged.revision === 3);
    assert.deepEqual(unchanged.flow, checkout());
  });

  it('rejects a mismatched project or view, a hidden source and a changed version on either end', async () => {
    for (const endpoint of [from, to]) {
      let latest = content;
      const { port, repository } = await world({ readContent: async () => latest });
      const foreign = { ...from, ref: { ...from.ref, entityId: projectVersionEntity('another-project', 'view-cart') } };
      assert.equal((await port.prepare!(foreign, to)).status, 'refused');
      assert.equal((await port.prepare!({ ...from, hidden: true }, to)).status, 'refused');
      const stage = await port.prepare!(from, to);
      assert.ok(stage.status === 'place-hotspot');
      latest = { ...content, versions: content.versions.filter((version) => version.id !== endpoint.ref.revision) };
      assert.equal((await stage.draft.save(area)).status, 'changed');
      const unchanged = await repository.load(checkout().id);
      assert.ok(unchanged.status === 'ok' && unchanged.revision === 1);
    }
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
