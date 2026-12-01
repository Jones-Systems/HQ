import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlacement } from '../src/arrangement.ts';
import { canvasItemId } from '../src/contract.ts';
import { LANE_GAP, MAX_BEADS, STUB_INSET, STUB_LENGTH, STUB_SPACING, connect, linksAt, resolveBeads, resolveLinks, resolveStubs, flowChipStates, type CanvasBead, type CanvasFlowChip, type CanvasLink, type CanvasStub } from '../src/links.ts';
import { A, B, C, VIEWS, rect, ref, sampleArrangement } from './fixtures.ts';

const end = (revision: string) => ({ providerId: String(VIEWS), revision });
const link = (id: string, from: string, to: string, extra: Partial<CanvasLink> = {}): CanvasLink =>
  ({ id, from: end(from), to: end(to), label: id, kind: 'forward', ...extra });

test('a link leaves the facing side of one frame and arrives at the facing side of the other', () => {
  const right = connect(rect(0, 0, 100, 100), rect(300, 0, 100, 100));
  assert.deepEqual(right.start, { x: 100, y: 50 });
  assert.deepEqual(right.end, { x: 300, y: 50 });
  const left = connect(rect(300, 0, 100, 100), rect(0, 0, 100, 100));
  assert.deepEqual(left.start, { x: 300, y: 50 });
  assert.deepEqual(left.end, { x: 100, y: 50 });
  const down = connect(rect(0, 0, 100, 100), rect(0, 300, 100, 100));
  assert.deepEqual(down.start, { x: 50, y: 100 });
  assert.deepEqual(down.end, { x: 50, y: 300 });
  const up = connect(rect(0, 300, 100, 100), rect(0, 0, 100, 100));
  assert.deepEqual(up.end, { x: 50, y: 100 });
});

test('the label sits on the curve between the two sides and the arrowhead points the way it travels', () => {
  const across = connect(rect(0, 0, 100, 100), rect(300, 0, 100, 100));
  assert.equal(across.mid.x, 200);
  assert.equal(across.mid.y, 50);
  assert.equal(across.angle, 0);
  assert.equal(connect(rect(300, 0, 100, 100), rect(0, 0, 100, 100)).angle, 180);
  assert.equal(connect(rect(0, 0, 100, 100), rect(0, 300, 100, 100)).angle, 90);
  assert.match(across.path, /^M 100 50 C [\d. -]+ 300 50$/u);
});

test('links join the exact pinned revisions that are placed, and follow their frames', () => {
  const arrangement = sampleArrangement();
  const [home] = resolveLinks(arrangement, [link('home-flow', 'version-1', 'version-2', { label: 'Continue' })]);
  assert.ok(home);
  assert.equal(home.from.id, A);
  assert.equal(home.to.id, B);
  assert.equal(home.link.label, 'Continue');
  // Move the target and the same link is drawn to its new place.
  const moved = { ...arrangement, items: arrangement.items.map((item) => item.id === B ? { ...item, frame: rect(40, 600, 320, 200) } : item) };
  const [after] = resolveLinks(moved, [link('home-flow', 'version-1', 'version-2')]);
  assert.deepEqual(after!.end, { x: 200, y: 600 });
});

test('a link is left out when an end is not on the board, is hidden, or would join an item to itself', () => {
  const arrangement = sampleArrangement();
  assert.equal(resolveLinks(arrangement, [link('x', 'version-1', 'version-99')]).length, 0);
  assert.equal(resolveLinks(arrangement, [link('x', 'version-99', 'version-1')]).length, 0);
  assert.equal(resolveLinks(arrangement, [link('x', 'version-1', 'version-1')]).length, 0);
  const hidden = { ...arrangement, items: arrangement.items.map((item) => item.id === B ? { ...item, hidden: true } : item) };
  assert.equal(resolveLinks(hidden, [link('x', 'version-1', 'version-2')]).length, 0);
  // Another provider's item with the same revision is not the same thing.
  assert.equal(resolveLinks(arrangement, [{ ...link('x', 'version-1', 'version-2'), to: { providerId: 'other', revision: 'version-2' } }]).length, 0);
});

test('a version placed twice is linked from its first placement, and nothing is added to the arrangement', () => {
  const arrangement = addPlacement(sampleArrangement(), { id: canvasItemId('copy'), ref: ref('view-home', 'version-1'), frame: rect(40, 900, 320, 200) });
  const before = JSON.stringify(arrangement);
  const [resolved] = resolveLinks(arrangement, [link('x', 'version-1', 'version-7')]);
  assert.equal(resolved!.from.id, A);
  assert.equal(resolved!.to.id, C);
  assert.equal(JSON.stringify(arrangement), before);
});

test('links at a placement are split into those leaving and those arriving', () => {
  const resolved = resolveLinks(sampleArrangement(), [link('a-b', 'version-1', 'version-2'), link('b-c', 'version-2', 'version-7'), link('c-a', 'version-7', 'version-1', { kind: 'loop' })]);
  const at = linksAt(resolved, B);
  assert.deepEqual(at.out.map((item) => item.link.id), ['b-c']);
  assert.deepEqual(at.in.map((item) => item.link.id), ['a-b']);
});

test('a link and its return between the same two frames run in separate lanes, so their labels do not stack', () => {
  const resolved = resolveLinks(sampleArrangement(), [link('there', 'version-1', 'version-2'), link('back', 'version-2', 'version-1', { kind: 'loop' })]);
  assert.equal(resolved.length, 2);
  const [there, back] = resolved;
  assert.notEqual(there!.start.y, back!.start.y);
  assert.equal(Math.abs(there!.start.y - back!.start.y), LANE_GAP);
  assert.notEqual(there!.mid.y, back!.mid.y);
  // A single link stays on the middle of the facing sides.
  const [alone] = resolveLinks(sampleArrangement(), [link('only', 'version-1', 'version-2')]);
  assert.equal(alone!.start.y, 140);
});

test('a label gets the space between the frames it joins, and no more', () => {
  const across = connect(rect(0, 0, 100, 100), rect(300, 0, 100, 100));
  assert.equal(across.room, 188);
  const down = connect(rect(0, 0, 100, 100), rect(0, 300, 160, 100));
  assert.equal(down.room, 160);
  assert.equal(connect(rect(0, 0, 100, 100), rect(105, 0, 100, 100)).room, 0);
});

const bead = (revision: string, group: string, step: number, total = 6): CanvasBead => ({ end: end(revision), group, step, total });
const stub = (id: string, from: string, kind: CanvasStub['kind'], label = id): CanvasStub => ({ id, from: end(from), kind, label });

test('a card gets a bead for every flow that has a step for the version it pins, and at most three are drawn', () => {
  const arrangement = sampleArrangement();
  assert.deepEqual(resolveBeads(arrangement, []), []);
  const [only] = resolveBeads(arrangement, [bead('version-1', 'Checkout', 6)]);
  assert.equal(only!.placement.id, A);
  assert.equal(only!.shown.length, 1);
  assert.equal(only!.more, 0);
  const many = resolveBeads(arrangement, ['Checkout', 'Gift a tin', 'Welcome', 'Returns', 'Help'].map((group, at) => bead('version-1', group, at + 1)));
  assert.equal(many[0]!.beads.length, 5);
  assert.equal(many[0]!.shown.length, MAX_BEADS);
  assert.deepEqual(many[0]!.shown.map((item) => item.group), ['Checkout', 'Gift a tin', 'Welcome'], 'in flow order');
  assert.equal(many[0]!.more, 2);
});

test('beads follow the placements: a version that is not placed, or is hidden, draws none', () => {
  let arrangement = sampleArrangement();
  assert.deepEqual(resolveBeads(arrangement, [bead('version-99', 'Checkout', 1)]), []);
  arrangement = { ...arrangement, items: arrangement.items.map((item) => item.id === A ? { ...item, hidden: true } : item) };
  assert.deepEqual(resolveBeads(arrangement, [bead('version-1', 'Checkout', 1)]), []);
});

test('stubs leave the right edge of the card they come from, 40 long, stacked down the edge in order', () => {
  const arrangement = sampleArrangement();
  const card = arrangement.items.find((item) => item.id === A)!.frame;
  const stubs = resolveStubs(arrangement, [stub('s1', 'version-1', 'back'), stub('s2', 'version-1', 'exit'), stub('s3', 'version-1', 'broken')], []);
  assert.deepEqual(stubs.map((item) => item.kind), ['back', 'exit', 'broken']);
  stubs.forEach((item, at) => {
    assert.deepEqual(item.start, { x: card.x + card.width, y: card.y + STUB_INSET + at * STUB_SPACING });
    assert.deepEqual(item.end, { x: card.x + card.width + STUB_LENGTH, y: item.start.y });
  });
});

test('a stub stays on its card however many there are, and one whose card is not placed draws nothing', () => {
  const arrangement = sampleArrangement();
  const card = arrangement.items.find((item) => item.id === A)!.frame;
  const crowd = resolveStubs(arrangement, Array.from({ length: 20 }, (_, at) => stub(`s${at}`, 'version-1', 'back')), []);
  assert.ok(crowd.every((item) => item.start.y <= card.y + card.height));
  assert.deepEqual(resolveStubs(arrangement, [stub('lost', 'version-99', 'exit')], []), []);
});

test('a forward link whose target is not on the board becomes a "not on board" stub, and a placed target does not', () => {
  const arrangement = sampleArrangement();
  const open = () => undefined;
  const placed = link('to-placed', 'version-1', 'version-2');
  const missing = link('to-missing', 'version-1', 'version-99', { label: 'Confirmation', group: 'Checkout', open });
  const stubs = resolveStubs(arrangement, [], [placed, missing]);
  assert.equal(stubs.length, 1);
  assert.equal(stubs[0]!.kind, 'unplaced');
  assert.equal(stubs[0]!.label, 'Confirmation · not on board');
  assert.equal(stubs[0]!.id, 'to-missing:unplaced');
  assert.equal(stubs[0]!.open, open);
  assert.deepEqual(resolveStubs(arrangement, [], [link('from-nowhere', 'version-99', 'version-98')]), [], 'no placed source, nothing to hang a stub on');
});

test('a flow chip counts the screens of the flow that have a visible card, and lists those cards', () => {
  const arrangement = sampleArrangement();
  const chip: CanvasFlowChip = { id: 'f1', title: 'Checkout', screens: ['version-1', 'version-2', 'version-404'].map(end), issues: 1 };
  const [state] = flowChipStates(arrangement, [chip]);
  assert.equal(state!.placed, 2);
  assert.equal(state!.total, 3);
  assert.deepEqual([...state!.cards].sort(), [A, B].sort());
  const hidden = { ...arrangement, items: arrangement.items.map((item) => item.id === B ? { ...item, hidden: true } : item) };
  assert.equal(flowChipStates(hidden, [chip])[0]!.placed, 1, 'a hidden card is not on the board');
  assert.deepEqual(flowChipStates(arrangement, []), []);
});

test('a version placed twice counts once for the flow and both cards are in it', () => {
  let arrangement = sampleArrangement();
  arrangement = addPlacement(arrangement, { id: canvasItemId('item-dup'), ref: ref('view-home', 'version-1'), frame: rect(2000, 40, 320, 200) });
  const [state] = flowChipStates(arrangement, [{ id: 'f', title: 'F', screens: [end('version-1')], issues: 0 }]);
  assert.equal(state!.placed, 1);
  assert.equal(state!.total, 1);
  assert.equal(state!.cards.length, 2);
});
