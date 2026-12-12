import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { checkout } from '../../../flows/test/fixtures.ts';
import { deriveBoardBeads, deriveBoardFlows, deriveBoardLinks, deriveBoardStubs } from '../board-links.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from '../project-versions.ts';

describe('links on the board', () => {
  const flow = checkout();
  const links = deriveBoardLinks([flow]);

  it('draws only transitions between two of the flow’s screens: not exits, back steps or broken links', () => {
    assert.deepEqual(links.map((link) => link.label), ['Checkout', 'Clear cart', 'Pay', 'Simulate decline', 'Retry']);
    for (const missing of ['Help', 'Back', 'View receipt', 'Promo']) assert.ok(!links.some((link) => link.label === missing), `${missing} has no second screen to draw to`);
  });

  it('pins both ends to the exact versions the screens use, never to the latest', () => {
    const pay = links.find((link) => link.label === 'Pay')!;
    assert.deepEqual(pay.from, { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: 'v-checkout-2' });
    assert.deepEqual(pay.to, { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: 'v-done-1' });
    assert.equal(pay.id, 'flow-checkout:h-pay');
    assert.equal(pay.group, 'Checkout');
  });

  it('labels forward links with the destination bead and marks a return to an earlier step as a loop', () => {
    assert.deepEqual(links.filter((link) => link.kind === 'forward').map((link) => [link.label, link.step]), [['Checkout', 2], ['Clear cart', 3], ['Pay', 4], ['Simulate decline', 5]]);
    const retry = links.find((link) => link.label === 'Retry')!;
    assert.equal(retry.kind, 'loop');
    assert.equal(retry.step, undefined);
  });

  it('opens the flow it came from, only when asked to', () => {
    assert.equal(links[0]!.open, undefined);
    const opened: string[] = [];
    const [first] = deriveBoardLinks([flow], (item) => opened.push(item.id));
    first!.open!();
    assert.deepEqual(opened, ['flow-checkout']);
  });

  it('numbers a second path to a sibling with the same destination step, even when both are one hop from Start', () => {
    const sibling = { ...flow.hotspots[1]!, id: 'also-clear' as never, screenId: flow.screens[2]!.id };
    const branches = { ...flow, hotspots: [...flow.hotspots, sibling] };
    const paths = deriveBoardLinks([branches]).filter((link) => link.to.revision === 'v-cart-empty-1');
    assert.deepEqual(paths.map(({ kind, step }) => [kind, step]), [['forward', 3], ['forward', 3]]);
    assert.equal(deriveBoardBeads([branches]).length, flow.screens.length);
  });

  it('has no links for no flows, and does not change the flow it reads', () => {
    assert.deepEqual(deriveBoardLinks([]), []);
    const before = JSON.stringify(flow);
    deriveBoardLinks([flow]);
    assert.equal(JSON.stringify(flow), before);
  });
});

describe('beads and stubs on the board', () => {
  const flow = checkout();

  it('numbers exact versions in discovery order, following screen and route branches from Start only once', () => {
    const beads = deriveBoardBeads([flow]);
    assert.deepEqual(beads.map((bead) => [bead.end.revision, bead.step, bead.total, bead.group]), [
      ['v-cart-3', 1, 5, 'Checkout'], ['v-cart-empty-1', 3, 5, 'Checkout'], ['v-checkout-2', 2, 5, 'Checkout'], ['v-checkout-error-1', 5, 5, 'Checkout'], ['v-done-1', 4, 5, 'Checkout'],
    ]);
    for (const bead of beads) assert.equal(bead.end.providerId, PROJECT_VERSIONS_PROVIDER_ID);
    assert.deepEqual(deriveBoardBeads([]), []);
  });

  it('follows a different start without renumbering unreachable screens or losing repeated flow memberships', () => {
    const other = { ...flow, id: 'flow-other' as never, start: flow.screens[2]!.id };
    const beads = deriveBoardBeads([other, flow]);
    assert.deepEqual(beads.filter((bead) => bead.flow === other.id).map(({ screen, visit, step, total }) => [screen, visit, step, total]), [
      ['cart', 'unvisited', 0, 3], ['cart-empty', 'unvisited', 0, 3], ['checkout', 'start', 1, 3],
      ['checkout-error', 'reached', 3, 3], ['done', 'reached', 2, 3],
    ]);
    assert.deepEqual(beads.filter((bead) => bead.end.revision === 'v-cart-3').map((bead) => [bead.flow, bead.visit]),
      [['flow-other', 'unvisited'], ['flow-checkout', 'start']]);
    assert.equal(beads[0]!.orderLabel, 'No hotspot path from Start · Saved order 1 of 5');
    assert.equal(deriveBoardLinks([other]).find((link) => link.label === 'Checkout')?.step, undefined);
    const missingStart = { ...other, start: 'missing' as never };
    assert.ok(deriveBoardBeads([missingStart]).every((bead) => bead.visit === 'unvisited' && bead.total === 0));
  });

  it('uses the saved Next sequence from a non-first start when no hotspots are authored', () => {
    const unlinked = { ...flow, hotspots: [], start: flow.screens[2]!.id };
    const beads = deriveBoardBeads([unlinked]);
    assert.deepEqual(beads.map(({ step, visit }) => [step, visit]),
      [[0, 'unvisited'], [0, 'unvisited'], [1, 'start'], [2, 'reached'], [3, 'reached']]);
    assert.equal(beads[3]!.orderLabel, 'Next from Start 2 of 3 · Saved order 4 of 5');
  });

  it('draws back, exit and broken links as stubs on the card they leave, and says which in words', () => {
    const stubs = deriveBoardStubs([flow]);
    assert.deepEqual(stubs.map((stub) => [stub.from.revision, stub.kind, stub.label]), [
      ['v-cart-3', 'exit', 'Leaves the flow · example.com'],
      ['v-checkout-2', 'back', '↶ Back'],
      ['v-done-1', 'broken', 'No screen'],
      ['v-done-1', 'broken', 'No screen'],
    ]);
    assert.deepEqual(stubs.map((stub) => stub.detail), ['Help', 'Back', 'View receipt', 'Promo'], 'the hotspot’s own label is kept for the tooltip');
    assert.ok(stubs.every((stub) => stub.group === 'Checkout' && stub.id.startsWith('flow-checkout:')));
  });

  it('opens the flow from a stub only when asked to, and reads without changing the flow', () => {
    assert.equal(deriveBoardStubs([flow])[0]!.open, undefined);
    const opened: string[] = [];
    deriveBoardStubs([flow], (item) => opened.push(item.id))[0]!.open!();
    assert.deepEqual(opened, ['flow-checkout']);
    const before = JSON.stringify(flow);
    deriveBoardBeads([flow]); deriveBoardStubs([flow]);
    assert.equal(JSON.stringify(flow), before);
  });
});

describe('flow chips and thread ownership', () => {
  const flow = checkout();

  it('marks each link with the flow it came from, so focusing one flow can tell its threads from the rest', () => {
    assert.ok(deriveBoardLinks([flow]).every((link) => link.flow === 'flow-checkout'));
  });

  it('describes each flow for the toolbar: its screens in saved order and how many links are broken', () => {
    const [chip] = deriveBoardFlows([flow]);
    assert.equal(chip!.id, 'flow-checkout');
    assert.equal(chip!.title, 'Checkout');
    assert.deepEqual(chip!.screens.map((end) => end.revision), ['v-cart-3', 'v-cart-empty-1', 'v-checkout-2', 'v-checkout-error-1', 'v-done-1']);
    assert.equal(chip!.issues, 2, 'View receipt and Promo lead nowhere');
    assert.equal(chip!.open, undefined);
    const opened: string[] = [];
    deriveBoardFlows([flow], (item) => opened.push(item.id))[0]!.open!();
    assert.deepEqual(opened, ['flow-checkout']);
    assert.deepEqual(deriveBoardFlows([]), []);
  });
});
