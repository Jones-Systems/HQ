/**
 * Fixing a broken link from the board: where it can go, what is written, and the digest-guarded undo that shares the board's
 * one Undo. The fixture is the checkout flow, whose Done screen has two broken links (View receipt, Promo).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { deriveEdges, indexFlow } from '../../../flows/src/edges.ts';
import { createFakeFlowStorage } from '../../../flows/src/fakes.ts';
import { createFlowRepository } from '../../../flows/src/repository.ts';
import { checkout } from '../../../flows/test/fixtures.ts';
import type { FlowDocument } from '../../../flows/src/contract.ts';
import type { ConnectPort } from '../../../canvas/src/connect.ts';
import { commitConnect, hostOf, planRetarget, retargetChoices, reverseEntry, type RetargetPlan } from '../board-connect.ts';
import { createBoardConnectPort } from '../board-connect-port.ts';
import { deriveBoardStubs } from '../board-links.ts';
import type { ProjectContent } from '../../../projects/src/content.ts';

const ready = (plan: RetargetPlan) => { assert.equal(plan.status, 'ready'); return plan as Extract<RetargetPlan, { status: 'ready' }>; };
const hotspot = (flow: FlowDocument, id: string) => flow.hotspots.find((candidate) => candidate.id === id)!;
const statusOf = (flow: FlowDocument, id: string) => deriveEdges(flow, indexFlow(flow)).find((edge) => edge.hotspotId === id)!.resolution.status;

describe('stubs carry what a retarget needs', () => {
  it('a broken stub names its flow and hotspot', () => {
    const broken = deriveBoardStubs([checkout()]).filter((stub) => stub.kind === 'broken');
    assert.deepEqual(broken.map((stub) => stub.hotspot).sort(), ['h-promo', 'h-receipt']);
    assert.ok(broken.every((stub) => stub.flow === 'flow-checkout'));
  });
});

describe('retargetChoices', () => {
  it('lists the flow’s other screens with route and state, and none is checked for a broken link', () => {
    const choices = retargetChoices(checkout(), 'h-promo')!;
    assert.equal(choices.label, 'Promo');
    assert.deepEqual(choices.screens.map((screen) => screen.id), ['cart', 'cart-empty', 'checkout', 'checkout-error']);
    assert.ok(choices.screens.every((screen) => !screen.current));
    assert.equal(choices.screens.find((screen) => screen.id === 'cart')!.detail.startsWith('/cart'), true);
  });

  it('checks the screen a working link reaches now, and says nothing about a link that is not there', () => {
    const choices = retargetChoices(checkout(), 'h-pay')!;
    assert.deepEqual(choices.screens.filter((screen) => screen.current).map((screen) => screen.id), ['done']);
    assert.equal(retargetChoices(checkout(), 'h-nope'), null);
  });
});

describe('planRetarget', () => {
  it('points a broken link at a screen, keeping its animation and duration, and fixes it', () => {
    const before = checkout();
    const was = hotspot(before, 'h-promo').transition;
    const plan = ready(planRetarget(before, 'h-promo', { kind: 'screen', screenId: 'cart' }));
    assert.equal(statusOf(before, 'h-promo'), 'broken');
    assert.equal(statusOf(plan.after, 'h-promo'), 'ok');
    const now = hotspot(plan.after, 'h-promo').transition;
    assert.deepEqual(now.target, { kind: 'screen', screenId: 'cart' });
    assert.equal(now.animation, was.animation);
    assert.equal(now.durationMs, was.durationMs);
    assert.equal(plan.targetName, 'Cart');
    assert.equal(plan.label, 'Promo');
    assert.equal(plan.before, before, 'the document it was read from is untouched');
  });

  it('can point at Back, or out of the flow to an address that is only recorded', () => {
    const back = ready(planRetarget(checkout(), 'h-promo', { kind: 'back' }));
    assert.equal(statusOf(back.after, 'h-promo'), 'back');
    assert.equal(back.targetName, 'Back');
    const out = ready(planRetarget(checkout(), 'h-receipt', { kind: 'external', url: 'https://shop.example/receipts?id=1' }));
    assert.equal(statusOf(out.after, 'h-receipt'), 'exit');
    assert.equal(out.targetName, 'shop.example');
    assert.equal(hostOf('not a url'), 'not a url');
  });

  it('refuses an address that is not http(s), the screen the link is on, a screen outside the flow, and a missing link', () => {
    const bad = planRetarget(checkout(), 'h-promo', { kind: 'external', url: 'javascript:alert(1)' });
    assert.equal(bad.status, 'refused');
    assert.deepEqual(planRetarget(checkout(), 'h-promo', { kind: 'screen', screenId: 'done' }), { status: 'refused', reason: 'A link can’t go back to the screen it is on. Choose another.' });
    assert.deepEqual(planRetarget(checkout(), 'h-promo', { kind: 'screen', screenId: 'nowhere' }), { status: 'refused', reason: 'That screen isn’t in the flow.' });
    assert.deepEqual(planRetarget(checkout(), 'h-gone', { kind: 'back' }), { status: 'refused', reason: 'That link is no longer in the flow.' });
  });
});

describe('writing and undoing a retarget through the repository', () => {
  it('saves the new target, and undo restores the old one only while the flow is as the edit left it', async () => {
    const repository = createFlowRepository(createFakeFlowStorage());
    await repository.save(checkout());
    const plan = ready(planRetarget(checkout(), 'h-promo', { kind: 'screen', screenId: 'cart' }));
    const saved = await commitConnect(repository, plan, 'pointed Promo at Cart');
    assert.equal(saved.status, 'done');
    if (saved.status !== 'done') return;
    const stored = await repository.load('flow-checkout' as never);
    assert.equal(stored.status === 'ok' && statusOf(stored.flow, 'h-promo'), 'ok');
    const undone = await reverseEntry(repository, saved.entry);
    assert.equal(undone.status, 'done');
    const restored = await repository.load('flow-checkout' as never);
    assert.equal(restored.status === 'ok' && statusOf(restored.flow, 'h-promo'), 'broken');

    // Edited by someone else after the retarget: the undo refuses and writes nothing.
    await repository.save(plan.after);
    const current = await repository.load('flow-checkout' as never);
    if (current.status === 'ok') await repository.save({ ...current.flow, title: 'Checkout, reworded' });
    const refused = await reverseEntry(repository, saved.entry);
    assert.equal(refused.status, 'changed');
    const after = await repository.load('flow-checkout' as never);
    assert.equal(after.status === 'ok' && after.flow.title, 'Checkout, reworded');
  });
});

describe('the board port’s retarget', () => {
  const content = { schema: 'x', projectId: 'project-synthetic', links: [], updatedAt: '2026-01-01T00:00:00Z', views: [], versions: [] } as unknown as ProjectContent;
  async function world() {
    const repository = createFlowRepository(createFakeFlowStorage());
    await repository.save(checkout());
    const events = { changed: 0, opened: 0 };
    const port: ConnectPort = createBoardConnectPort({
      isScreen: () => true, readContent: async () => content,
      flows: async () => ({ repository, list: () => repository.listForProject('project-synthetic' as never) }),
      changed: () => { events.changed += 1; }, open: () => { events.opened += 1; }, newId: (prefix) => `${prefix}-t`,
    });
    return { port: port.retarget!, repository, events };
  }

  it('offers the flow’s screens for a link, and nothing for one that is gone', async () => {
    const { port } = await world();
    const options = await port.options('flow-checkout', 'h-promo');
    assert.equal(options?.label, 'Promo');
    assert.equal(options?.flowTitle, 'Checkout');
    assert.equal(options?.screens.length, 4);
    assert.equal(await port.options('flow-checkout', 'h-gone'), null);
    assert.equal(await port.options('flow-missing', 'h-promo'), null);
  });

  it('writes the change, says what the link does now, and tells the board to re-read', async () => {
    const { port, repository, events } = await world();
    const result = await port.apply('flow-checkout', 'h-promo', { kind: 'screen', screenId: 'cart' });
    assert.equal(result.status, 'linked');
    if (result.status !== 'linked') return;
    assert.equal(result.message, 'Promo now goes to Cart');
    assert.equal(result.spoken, 'Promo now goes to Cart.');
    assert.equal(result.summary, 'pointed Promo at Cart');
    assert.equal(events.changed, 1);
    const stored = await repository.load('flow-checkout' as never);
    assert.equal(stored.status === 'ok' && statusOf(stored.flow, 'h-promo'), 'ok');
    assert.deepEqual(await result.undo(), { ok: true });
    assert.deepEqual(await result.redo(), { ok: true });
    assert.equal(events.changed, 3);
  });

  it('refuses an undo after the flow was edited since, with a way to Flows, and changes nothing', async () => {
    const { port, repository, events } = await world();
    const result = await port.apply('flow-checkout', 'h-promo', { kind: 'back' });
    assert.equal(result.status, 'linked');
    if (result.status !== 'linked') return;
    const current = await repository.load('flow-checkout' as never);
    if (current.status === 'ok') await repository.save({ ...current.flow, title: 'Checkout, reworded' });
    const outcome = await result.undo();
    assert.equal(outcome.ok, false);
    if (outcome.ok) return;
    assert.equal(outcome.message, 'Checkout changed since this link was changed. Nothing was undone.');
    outcome.open?.();
    assert.equal(events.opened, 1);
    assert.equal(events.changed, 1);
  });

  it('refuses without writing when the choice is not valid', async () => {
    const { port, repository, events } = await world();
    const result = await port.apply('flow-checkout', 'h-promo', { kind: 'external', url: 'ftp://files.example' });
    assert.equal(result.status, 'refused');
    assert.equal(events.changed, 0);
    const stored = await repository.load('flow-checkout' as never);
    assert.equal(stored.status === 'ok' && statusOf(stored.flow, 'h-promo'), 'broken');
  });
});
