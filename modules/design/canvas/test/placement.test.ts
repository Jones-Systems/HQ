import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addArtboard, addPlacement, emptyArrangement } from '../src/arrangement.ts';
import { artboardId, canvasItemId, type CanvasArrangement, type Rect } from '../src/contract.ts';
import { intersects } from '../src/geometry.ts';
import { BOARD_INSET, OVERFLOW_OFFSET, PLACEMENT_GAP, SCAN_STEP, planPlacement, targetArtboard } from '../src/placement.ts';
import { A, BOARD, CANVAS, PROJECT, rect, ref, sampleArrangement } from './fixtures.ts';

const camera = { x: 0, y: 0, zoom: 1 };
const viewport = { width: 1200, height: 900 };
const size = (width: number, height: number) => ({ width, height });
const clear = (frames: readonly Rect[], others: readonly Rect[]) => frames.every((frame, at) => [...others, ...frames.filter((_, index) => index !== at)].every((other) => !intersects(frame, other)));

test('with an artboard selected, the first item goes to its top-left inside the inset, clear of what is there', () => {
  const plan = planPlacement(sampleArrangement(), [BOARD], camera, viewport, [size(240, 160)]);
  assert.equal(plan.where, 'inside');
  assert.equal(plan.artboard?.name, 'Desktop');
  // Item A sits at (40, 40, 320, 200) in the artboard, so the first clear spot with a 40 gap is to its right or below.
  const frame = plan.frames[0]!;
  assert.ok(frame.x >= BOARD_INSET && frame.y >= BOARD_INSET);
  assert.ok(frame.x + frame.width <= 1000 - BOARD_INSET && frame.y + frame.height <= 800 - BOARD_INSET);
  const arrangement = sampleArrangement();
  for (const item of arrangement.items) assert.ok(!intersects({ x: frame.x - PLACEMENT_GAP, y: frame.y - PLACEMENT_GAP, width: frame.width + PLACEMENT_GAP * 2, height: frame.height + PLACEMENT_GAP * 2 }, item.frame), 'a gap is kept around it');
  assert.equal(frame.x % SCAN_STEP, 0, 'lands on the grid');
});

test('several items fill slots in order and never overlap each other', () => {
  const plan = planPlacement(sampleArrangement(), [BOARD], camera, viewport, [size(240, 160), size(240, 160), size(240, 160)]);
  assert.equal(plan.where, 'inside');
  assert.equal(plan.frames.length, 3);
  assert.ok(clear(plan.frames, sampleArrangement().items.map((item) => item.frame)));
  // Reading order: each is later than the one before by row, then by column.
  const order = plan.frames.map((frame) => frame.y * 10000 + frame.x);
  assert.deepEqual([...order].sort((a, b) => a - b), order);
});

test('hidden items still count, so showing one later never collides', () => {
  let arrangement = emptyArrangement(CANVAS, PROJECT);
  arrangement = addArtboard(arrangement, { id: BOARD, name: 'Desktop', frame: rect(0, 0, 600, 400) });
  arrangement = addPlacement(arrangement, { id: A, ref: ref('view-home', 'version-1'), frame: rect(40, 40, 200, 120) });
  const hidden: CanvasArrangement = { ...arrangement, items: arrangement.items.map((item) => ({ ...item, hidden: true })) };
  const plan = planPlacement(hidden, [BOARD], camera, viewport, [size(200, 120)]);
  assert.ok(!intersects(plan.frames[0]!, rect(40, 40, 200, 120)));
});

test('when the artboard is full the items go in a column beside it, top-aligned, and the plan says so', () => {
  let arrangement = emptyArrangement(CANVAS, PROJECT);
  arrangement = addArtboard(arrangement, { id: BOARD, name: 'Checkout', frame: rect(0, 0, 300, 200) });
  arrangement = addPlacement(arrangement, { id: A, ref: ref('view-home', 'version-1'), frame: rect(40, 40, 220, 120) });
  const plan = planPlacement(arrangement, [BOARD], camera, viewport, [size(200, 120), size(200, 120)]);
  assert.equal(plan.where, 'beside');
  assert.equal(plan.artboard?.name, 'Checkout');
  assert.equal(plan.frames[0]!.x, 300 + OVERFLOW_OFFSET);
  assert.equal(plan.frames[0]!.y, 0);
  assert.equal(plan.frames[1]!.x, 300 + OVERFLOW_OFFSET);
  assert.ok(plan.frames[1]!.y >= plan.frames[0]!.y + 120 + PLACEMENT_GAP, 'the second sits below the first with the gap');
  assert.ok(clear(plan.frames, arrangement.items.map((item) => item.frame)));
});

test('the target is the selected artboard, else the one holding the selection, else the one mostly in view, else none', () => {
  let arrangement = sampleArrangement();
  const far = artboardId('board-far');
  arrangement = addArtboard(arrangement, { id: far, name: 'Far away', frame: rect(5000, 5000, 400, 400) });
  assert.equal(targetArtboard(arrangement, [far], camera, viewport)?.id, far);
  assert.equal(targetArtboard(arrangement, [A], camera, viewport)?.id, BOARD, 'item A is inside the first artboard');
  assert.equal(targetArtboard(arrangement, [], camera, viewport)?.id, BOARD, 'the first artboard is in view');
  assert.equal(targetArtboard(arrangement, [], { x: 3000, y: 3000, zoom: 1 }, { width: 100, height: 100 }), null, 'neither artboard is in view');
  // Only a sliver of an artboard in view is not "in view".
  assert.equal(targetArtboard(arrangement, [], { x: 900, y: 0, zoom: 1 }, { width: 200, height: 800 }), null, 'a tenth of it does not count');
});

test('with no artboard it scans the visible area, and beside all the content when nothing in view is free', () => {
  let arrangement = emptyArrangement(CANVAS, PROJECT);
  const open = planPlacement(arrangement, [], camera, viewport, [size(300, 200)]);
  assert.equal(open.where, 'viewport');
  assert.deepEqual(open.frames[0], { x: 0, y: 0, width: 300, height: 200 });
  arrangement = addPlacement(arrangement, { id: canvasItemId('wall'), ref: ref('view-home', 'version-1'), frame: rect(-100, -100, 2000, 1400) });
  const full = planPlacement(arrangement, [], camera, viewport, [size(300, 200)]);
  assert.equal(full.where, 'beside-content');
  assert.equal(full.frames[0]!.x, 1900 + OVERFLOW_OFFSET);
  assert.equal(full.frames[0]!.y, -100);
});
