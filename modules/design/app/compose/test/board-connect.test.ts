import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createFakeFlowStorage } from '../../../flows/src/fakes.ts';
import { createFlowRepository } from '../../../flows/src/repository.ts';
import { DesignBridgeError } from '../bridge-documents.ts';
import { jcsDigest } from '../../../flows/src/jcs.ts';
import { createPlayer } from '../../../flows/src/player.ts';
import { checkout } from '../../../flows/test/fixtures.ts';
import {
  CONNECT_ANIMATION, CONNECT_DURATION_MS, commitConnect, flowsHolding, linkLabel, planConnect, prepareConnect, reapplyEntry, reverseEntry,
  type ConnectEnd, type ConnectPlan,
} from '../board-connect.ts';

const viewport = { w: 390, h: 844, dpr: 3 };
const end = (versionId: string, title: string, route: string): ConnectEnd => ({ versionId, title, route, viewport, captureDigest: `sha256:${versionId}` });
const ids = () => { let n = 0; return (prefix: 'screen' | 'hotspot') => `${prefix}-new-${(n += 1)}`; };
const ready = (plan: ConnectPlan) => { assert.equal(plan.status, 'ready'); return plan as Extract<ConnectPlan, { status: 'ready' }>; };

// In the checkout flow: cart is v-cart-3, checkout is v-checkout-2, done is v-done-1.
const cart = { ...end('v-cart-3', 'Cart', '/cart'), captureDigest: 'sha256:aa' };
const checkoutEnd = end('v-checkout-2', 'Checkout', '/checkout');
// Checkout already links to Order placed (Pay), so new links from it go to the empty cart.
const emptyCart = end('v-cart-empty-1', 'Empty cart', '/cart');
const donePage = end('v-done-1', 'Order placed', '/done');

async function repository() {
  const store = createFakeFlowStorage();
  const repo = createFlowRepository(store);
  await repo.save(checkout());
  return repo;
}

describe('planConnect: which flow, and what is written', () => {
  it('preserves exact source pixels, gives the new link a 240 ms push and keeps every other branch playable', () => {
    const rect = { x: 15.25, y: 100.5, width: 50.75, height: 32.25 };
    const plan = ready(planConnect({ flows: [checkout()], from: checkoutEnd, to: emptyCart, rect, newId: ids() }));
    assert.equal(plan.addedScreen, false);
    assert.equal(plan.after.screens.length, plan.before.screens.length);
    const added = plan.after.hotspots.find((hotspot) => hotspot.id === plan.hotspotId)!;
    assert.equal(added.screenId, 'checkout');
    assert.equal(added.label, 'To Empty cart');
    assert.deepEqual(added.rect, rect);
    assert.deepEqual(added.transition, { target: { kind: 'screen', screenId: 'cart-empty' }, animation: CONNECT_ANIMATION, durationMs: CONNECT_DURATION_MS });
    assert.equal(plan.after.hotspots.length, plan.before.hotspots.length + 1);
    const player = createPlayer(plan.after);
    const click = (x: number, y: number) => player.reduce(player.initial(added.screenId), { type: 'click', point: { x, y } });
    assert.equal(click(15.25, 100.5).current, 'cart-empty');
    assert.equal(click(66, 100.5).notice?.kind, 'miss', 'right edge is excluded');
    assert.equal(click(20, 132.75).notice?.kind, 'miss', 'bottom edge is excluded');
    assert.equal(click(0, 0).notice?.kind, 'miss');
    assert.equal(click(120, 760).current, 'done');
    assert.equal(click(120, 680).current, 'checkout-error');
    assert.equal(click(10, 41).steps.at(-1)?.outcome.kind, 'back-unavailable');
  });

  it('suggests a small free area and rejects whole-screen, overlapping, empty and out-of-bounds writes', () => {
    const request = { flows: [checkout()], from: checkoutEnd, to: emptyCart, newId: ids() };
    const draft = prepareConnect(request);
    assert.ok(draft.status === 'ready');
    assert.ok(draft.initial.width < viewport.w && draft.initial.height < viewport.h);
    assert.equal(draft.problem(draft.initial), null);
    assert.match(draft.problem({ x: 0, y: 0, width: viewport.w, height: viewport.h })!, /whole screen/);
    assert.match(draft.problem({ x: 114.5, y: 759, width: 1, height: 2 })!, /Pay/);
    assert.equal(draft.problem({ x: 10, y: 760, width: 105, height: 30 }), null, 'touching edges do not overlap');
    for (const rect of [
      { x: 0, y: 0, width: viewport.w, height: viewport.h },
      { x: 0, y: 0, width: 0, height: 8 }, { x: -1, y: 30, width: 80, height: 44 },
      { x: 380, y: 25, width: 10.001, height: 12 }, { x: 30, y: NaN, width: 1, height: 1 },
      { x: 115, y: 680, width: 160, height: 48 },
    ]) assert.equal(planConnect({ ...request, rect }).status, 'refused');
  });

  it('does not bind a different route, digest, viewport, duplicate screen or vanished flow choice', () => {
    const flow = checkout();
    const request = { flows: [flow], from: cart, to: donePage, newId: ids() };
    for (const from of [
      { ...cart, captureDigest: 'sha256:cc' }, { ...cart, route: '/cart#new' },
      { ...cart, viewport: { ...viewport, dpr: 2 } }, { ...cart, viewport: { ...viewport, w: 400 } },
    ]) assert.equal(planConnect({ ...request, from }).status, 'refused');
    assert.equal(planConnect({ ...request, to: { ...donePage, route: '/wrong' } }).status, 'refused');
    const duplicate = { ...flow.screens[0]!, id: flow.screens[1]!.id };
    assert.equal(planConnect({ ...request, flows: [{ ...flow, screens: [flow.screens[0]!, duplicate] }] }).status, 'refused');
    assert.equal(planConnect({ ...request, flows: [], flowId: flow.id }).status, 'refused');
  });

  it('can repair a legacy whole-screen link and chooses an exact hotspot when several lead to the same destination', () => {
    const original = checkout();
    const first = original.hotspots[0]!;
    const legacy = { ...first, rect: { x: 0, y: 0, width: viewport.w, height: viewport.h } };
    const sibling = { ...first, id: 'other-route' as never, label: 'Alternative' };
    const flow = { ...original, hotspots: [legacy, ...original.hotspots.slice(1), sibling] };
    const request = { flows: [flow], from: cart, to: checkoutEnd, flowId: flow.id, newId: ids() };
    const blocked = prepareConnect({ ...request, to: donePage }, {});
    assert.ok(blocked.status === 'ready');
    assert.match(blocked.problem(blocked.initial)!, /Checkout.*covers this screen/);
    assert.equal(prepareConnect(request, {}).status, 'refused');
    assert.equal(prepareConnect(request, { linkId: 'flow-checkout:h-back' }).status, 'refused');
    const edit = prepareConnect(request, { linkId: 'flow-checkout:h-checkout' });
    assert.ok(edit.status === 'ready' && edit.editing);
    assert.deepEqual(edit.initial, legacy.rect);
    assert.equal(edit.apply(legacy.rect).status, 'refused');
    const rect = { x: 1, y: 300, width: 120, height: 42 };
    const plan = ready(edit.apply(rect));
    assert.deepEqual(plan.after, { ...flow, hotspots: [{ ...first, rect }, ...flow.hotspots.slice(1)] });
  });

  it('adds a step for a target the flow does not have yet, with the version’s own capture record', () => {
    const plan = ready(planConnect({ flows: [checkout()], from: cart, to: end('v-gift-1', 'Gift a tin', '/gift'), newId: ids() }));
    assert.equal(plan.addedScreen, true);
    const screen = plan.after.screens.at(-1)!;
    assert.deepEqual([screen.id, screen.title, screen.versionId, screen.route, screen.state, screen.captureDigest], ['screen-new-1', 'Gift a tin', 'v-gift-1', '/gift', 'default', 'sha256:v-gift-1']);
    assert.deepEqual(screen.viewport, viewport);
    assert.ok(plan.after.routes.some((route) => route.route === '/gift' && route.states.includes('default')), 'the route is declared so the screen validates');
    const link = plan.after.hotspots.find((hotspot) => hotspot.id === plan.hotspotId)!;
    assert.deepEqual(link.transition.target, { kind: 'screen', screenId: 'screen-new-1' });
  });

  it('gives a second version of an already declared route a state of its own', () => {
    // /cart already has a default screen, so another cart version needs another state to stay distinct.
    const plan = ready(planConnect({ flows: [checkout()], from: checkoutEnd, to: end('v-cart-4', 'Cart v4', '/cart'), newId: ids() }));
    const screen = plan.after.screens.at(-1)!;
    assert.equal(screen.state, 'v-cart-4');
    assert.ok(plan.after.routes.find((route) => route.route === '/cart')!.states.includes('v-cart-4'));
    assert.ok(plan.after.routes.find((route) => route.route === '/cart')!.states.includes('default'), 'the declared states are kept');
  });

  it('writes to the one flow that holds the source, asks when several do, and refuses a flow that does not', () => {
    const other = { ...checkout(), id: 'flow-other' as never, title: 'Other' };
    const several = planConnect({ flows: [checkout(), other], from: cart, to: checkoutEnd, newId: ids() });
    assert.equal(several.status, 'choose-flow');
    assert.deepEqual((several as { flows: unknown }).flows, [{ id: 'flow-checkout', title: 'Checkout' }, { id: 'flow-other', title: 'Other' }]);
    assert.equal(ready(planConnect({ flows: [checkout(), other], from: checkoutEnd, to: emptyCart, flowId: 'flow-other', newId: ids() })).flowTitle, 'Other');
    assert.equal(planConnect({ flows: [checkout()], from: cart, to: checkoutEnd, flowId: 'flow-nope', newId: ids() }).status, 'refused');
  });

  it('says so when the source is in no flow, and refuses a self link and a link that already exists', () => {
    assert.equal(planConnect({ flows: [checkout()], from: end('v-unlisted', 'Lonely', '/lonely'), to: cart, newId: ids() }).status, 'not-in-a-flow');
    assert.equal(planConnect({ flows: [], from: cart, to: checkoutEnd, newId: ids() }).status, 'not-in-a-flow');
    const self = planConnect({ flows: [checkout()], from: cart, to: cart, newId: ids() });
    assert.equal(self.status, 'refused');
    // Pay already links Checkout to Order placed.
    const again = planConnect({ flows: [checkout()], from: checkoutEnd, to: donePage, newId: ids() });
    assert.equal(again.status, 'refused');
    assert.match((again as { reason: string }).reason, /already links to Order placed/);
    // Cart reaches Checkout through a route target (the Checkout hotspot); that counts as already linked too.
    assert.equal(planConnect({ flows: [checkout()], from: cart, to: checkoutEnd, newId: ids() }).status, 'refused');
    const first = ready(planConnect({ flows: [checkout()], from: checkoutEnd, to: emptyCart, newId: ids() }));
    assert.equal(planConnect({ flows: [first.after], from: checkoutEnd, to: emptyCart, newId: ids() }).status, 'refused', 'a link just made is not made twice');
  });

  it('never changes the flow it reads, and finds the flows that hold a version', () => {
    const flow = checkout();
    const before = JSON.stringify(flow);
    planConnect({ flows: [flow], from: cart, to: end('v-gift-1', 'Gift a tin', '/gift'), newId: ids() });
    assert.equal(JSON.stringify(flow), before);
    assert.deepEqual(flowsHolding([flow], 'v-cart-3').map((item) => item.id), ['flow-checkout']);
    assert.deepEqual(flowsHolding([flow], 'v-nope'), []);
  });

  it('cuts a long title so the label stays within its limit', () => {
    assert.equal(linkLabel('  Payment '), 'To Payment');
    const long = linkLabel('x'.repeat(400));
    assert.ok(long.length <= 160 && long.endsWith('…'));
  });
});

describe('commit, undo and redo under the digest guard', () => {
  const link = async () => {
    const repo = await repository();
    const plan = ready(planConnect({ flows: [checkout()], from: cart, to: end('v-gift-1', 'Gift a tin', '/gift'), newId: ids() }));
    const done = await commitConnect(repo, plan, 'linked Cart to Gift a tin');
    assert.equal(done.status, 'done');
    return { repo, plan, entry: (done as Extract<typeof done, { status: 'done' }>).entry };
  };
  const current = async (repo: Awaited<ReturnType<typeof repository>>) => {
    const loaded = await repo.load('flow-checkout' as never);
    assert.equal(loaded.status, 'ok');
    return (loaded as { flow: ReturnType<typeof checkout> }).flow;
  };

  it('saves the revised flow and records both digests', async () => {
    const { repo, plan, entry } = await link();
    assert.equal((await current(repo)).hotspots.length, checkout().hotspots.length + 1);
    assert.equal(entry.beforeDigest, await jcsDigest(plan.before));
    assert.equal(entry.afterDigest, await jcsDigest(plan.after));
    assert.notEqual(entry.beforeDigest, entry.afterDigest);
  });

  it('undoes the link, and the screen added for it, then redoes it', async () => {
    const { repo, entry } = await link();
    assert.equal((await reverseEntry(repo, entry)).status, 'done');
    assert.equal(await jcsDigest(await current(repo)), entry.beforeDigest, 'the flow is back exactly as it was');
    assert.equal((await current(repo)).screens.length, checkout().screens.length);
    assert.equal((await reapplyEntry(repo, entry)).status, 'done');
    assert.equal(await jcsDigest(await current(repo)), entry.afterDigest);
  });

  it('refuses to undo when the flow was edited since, and leaves that edit alone', async () => {
    const { repo, entry } = await link();
    const edited = { ...(await current(repo)), title: 'Checkout, reworded' };
    await repo.save(edited);
    const outcome = await reverseEntry(repo, entry);
    assert.deepEqual(outcome, { status: 'changed', flowTitle: 'Checkout' });
    assert.equal((await current(repo)).title, 'Checkout, reworded');
    // And a redo is as careful: the flow is not as it was before the link, so it will not be re-applied over it.
    assert.equal((await reapplyEntry(repo, entry)).status, 'changed');
  });

  it('writes nothing over a flow that changed between planning and saving', async () => {
    const repo = await repository();
    const plan = ready(planConnect({ flows: [checkout()], from: cart, to: end('v-gift-1', 'Gift a tin', '/gift'), newId: ids() }));
    await repo.save({ ...checkout(), title: 'Someone else was here' });
    assert.deepEqual(await commitConnect(repo, plan, 'linked'), { status: 'changed', flowTitle: 'Checkout' });
    assert.equal((await current(repo)).title, 'Someone else was here');
  });

  it('reports a definite save refusal rather than throwing', async () => {
    const plan = ready(planConnect({ flows: [checkout()], from: cart, to: end('v-gift-1', 'Gift a tin', '/gift'), newId: ids() }));
    const broken = { load: async () => ({ status: 'ok' as const, flow: checkout(), revision: 1 }), save: async () => { throw new DesignBridgeError('read-only'); } };
    assert.deepEqual(await commitConnect(broken, plan, 'linked'), { status: 'failed', reason: 'Design storage bridge: read-only' });
  });
});

function gateCompetingWrites(store: Awaited<ReturnType<typeof repository>>) {
  const gate = Promise.withResolvers<void>();
  let arrived = 0;
  return {
    load: store.load,
    async save(...args: Parameters<typeof store.save>) {
      arrived += 1;
      if (arrived === 2) gate.resolve();
      await gate.promise;
      return store.save(...args);
    },
  };
}

it('allows exactly one competing link to write the observed flow revision', async () => {
  const repo = await repository();
  const first = ready(planConnect({ flows: [checkout()], from: cart, to: end('v-gift-1', 'Gift', '/gift'), newId: ids() }));
  const second = ready(planConnect({ flows: [checkout()], from: cart, to: end('v-tea-1', 'Tea', '/tea'), newId: ids() }));
  const gate = gateCompetingWrites(repo);
  const outcomes = await Promise.all([commitConnect(gate, first, 'first'), commitConnect(gate, second, 'second')]);
  assert.deepEqual(outcomes.map((result) => result.status).sort(), ['changed', 'done']);
  const winner = outcomes.find((outcome) => outcome.status === 'done')!;
  const stored = await repo.load(checkout().id);
  assert.ok(stored.status === 'ok');
  assert.deepEqual(stored.flow, winner.entry.after);
  assert.equal(stored.revision, 2);
});

it('allows exactly one board commit or Undo to write their shared observed revision', async () => {
  const repo = await repository();
  const first = ready(planConnect({ flows: [checkout()], from: cart, to: end('v-gift-1', 'Gift', '/gift'), newId: ids() }));
  const initial = await commitConnect(repo, first, 'first');
  assert.ok(initial.status === 'done');
  const second = ready(planConnect({ flows: [first.after], from: cart, to: donePage, newId: (prefix) => `${prefix}-second` }));
  const gate = gateCompetingWrites(repo);
  const [commit, undo] = await Promise.all([commitConnect(gate, second, 'next link'), reverseEntry(gate, initial.entry)]);
  assert.deepEqual([commit.status, undo.status].sort(), ['changed', 'done']);
  const stored = await repo.load(checkout().id);
  assert.ok(stored.status === 'ok');
  assert.deepEqual(stored.flow, commit.status === 'done' ? second.after : first.before);
  assert.equal(stored.revision, 3);
});
