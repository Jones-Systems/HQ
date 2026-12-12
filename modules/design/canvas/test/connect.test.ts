import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addPlacement, emptyArrangement } from '../src/arrangement.ts';
import { canvasItemId, type NodeId, type Placement } from '../src/contract.ts';
import { edgeAnchor, itemAt, orderTargets, stepTarget } from '../src/connect.ts';
import { CANVAS, PROJECT, rect, ref } from './fixtures.ts';

function board(...frames: readonly [string, number, number][]): readonly Placement[] {
  let arrangement = emptyArrangement(CANVAS, PROJECT);
  for (const [name, x, y] of frames) arrangement = addPlacement(arrangement, { id: canvasItemId(name), ref: ref(`view-${name}`, `version-${name}`), frame: rect(x, y, 100, 100) });
  return arrangement.items;
}

test('targets are every other card, nearest first, and stable on a tie', () => {
  const items = board(['a', 0, 0], ['far', 1000, 0], ['near', 200, 0], ['below', 0, 300]);
  const [a] = items;
  assert.deepEqual(orderTargets(a!, items), ['near', 'below', 'far']);
  const tie = board(['a', 0, 0], ['right', 300, 0], ['left', -300, 0]);
  assert.deepEqual(orderTargets(tie[0]!, tie), ['left', 'right'], 'equal distance falls back to position, then id');
  assert.deepEqual(orderTargets(a!, [a!]), []);
});

test('the keyboard steps through the order and wraps round at both ends', () => {
  const order = ['one', 'two', 'three'] as NodeId[];
  assert.equal(stepTarget(order, null, 1), 'one');
  assert.equal(stepTarget(order, null, -1), 'three');
  assert.equal(stepTarget(order, 'two' as NodeId, 1), 'three');
  assert.equal(stepTarget(order, 'three' as NodeId, 1), 'one');
  assert.equal(stepTarget(order, 'one' as NodeId, -1), 'three');
  assert.equal(stepTarget(order, 'gone' as NodeId, 1), 'one', 'a target that has gone starts again');
  assert.equal(stepTarget([], null, 1), null);
});

test('the card under a point is the topmost one, and a hidden card is never hit', () => {
  const items = [...board(['under', 0, 0], ['over', 50, 50])];
  assert.equal(itemAt(items, { x: 75, y: 75 })?.id, 'over');
  assert.equal(itemAt(items, { x: 10, y: 10 })?.id, 'under');
  assert.equal(itemAt(items, { x: 500, y: 500 }), null);
  const hidden = items.map((item) => item.id === 'over' ? { ...item, hidden: true } : item);
  assert.equal(itemAt(hidden, { x: 75, y: 75 })?.id, 'under');
});

test('the rubber band leaves the middle of the side facing the pointer', () => {
  const frame = rect(100, 100, 200, 100);
  assert.deepEqual(edgeAnchor(frame, { x: 900, y: 150 }), { x: 300, y: 150 });
  assert.deepEqual(edgeAnchor(frame, { x: -500, y: 150 }), { x: 100, y: 150 });
  assert.deepEqual(edgeAnchor(frame, { x: 200, y: 900 }), { x: 200, y: 200 });
  assert.deepEqual(edgeAnchor(frame, { x: 200, y: -900 }), { x: 200, y: 100 });
});
