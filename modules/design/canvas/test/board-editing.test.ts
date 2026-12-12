import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addPlacements, alignNodes, distributeNodes, emptyArrangement, groupItems, moveNodes, nodeFrame, removeNodes, renameNode, setConnection, setHidden, setLocked } from '../src/arrangement.ts';
import { arrangementKey, decodeArrangement, encodeArrangement, loadArrangement, saveArrangement } from '../src/codec.ts';
import { artboardId, canvasItemId, projectId, type CanvasStoragePort } from '../src/contract.ts';
import { createCanvasState, reduceCanvas, visibleArrangement, type CanvasAction, type CanvasState } from '../src/controller.ts';
import { planCopies } from '../src/copies.ts';
import { createFakeStorage, createSequentialIds } from '../src/fakes.ts';
import { intersects } from '../src/geometry.ts';
import { HISTORY_LIMIT } from '../src/history.ts';
import { resolveLinks } from '../src/links.ts';
import { planVersionGrid, versionChoices } from '../src/placement.ts';
import { snapResize } from '../src/snap.ts';
import { A, B, BOARD, C, CANVAS, PROJECT, rect, sampleArrangement, sampleProvider } from './fixtures.ts';

const run = (state: CanvasState, ...actions: CanvasAction[]) => actions.reduce(reduceCanvas, state);
const start = () => createCanvasState(sampleArrangement());

test('latest and all pin distinct versions, skip existing exact pins, and place the whole grid in one undo', () => {
  const provider = sampleProvider();
  const empty = emptyArrangement(CANVAS, PROJECT);
  const catalog = provider.list!(PROJECT);
  const choices = versionChoices(empty, [...catalog, ...catalog]);
  assert.deepEqual(choices.latest.map((item) => item.ref.revision), ['version-2', 'version-7']);
  assert.equal(choices.all.length, 3);
  const state = createCanvasState(empty, { viewport: { width: 760, height: 560 } });
  const placements = planVersionGrid(empty, [], state.camera, state.viewport, choices.all, createSequentialIds());
  assert.equal(placements.length, 3);
  assert.deepEqual(placements.map((placement) => placement.ref), catalog.map((entry) => entry.ref));
  for (let i = 0; i < placements.length; i += 1) for (const other of placements.slice(i + 1)) {
    assert.equal(intersects(placements[i]!.frame, other.frame), false);
  }
  const added = run(state, { type: 'edit', edit: { kind: 'add-placements', placements } });
  assert.deepEqual(added.selection, placements.map((item) => item.id));
  assert.equal(added.history.past.length, 1);
  assert.equal(run(added, { type: 'undo' }).history.present, empty);
  const pinned = addPlacements(empty, [placements[1]!]);
  assert.deepEqual(versionChoices(pinned, catalog).latest.map((item) => item.ref.revision), ['version-7'], 'do not backfill the older version');
  assert.equal(addPlacements(pinned, placements), pinned, 'a collision refuses the full batch');
  assert.deepEqual(provider.calls.map((call) => call.method), ['list']);
});

test('marquee inside an artboard selects children, cancellation restores a previous selection, its title moves it once', () => {
  const selected = run(start(), { type: 'select', ids: [B] });
  const preview = run(selected,
    { type: 'pointer-down', target: BOARD, interior: true, toggle: false, pan: false, point: { x: 20, y: 20 } },
    { type: 'pointer-move', point: { x: 150, y: 150 } });
  assert.deepEqual(preview.selection, [A]);
  assert.deepEqual(run(preview, { type: 'pointer-cancel' }).selection, [B]);
  const moved = run(selected, { type: 'select', ids: [A, BOARD] },
    { type: 'pointer-down', target: BOARD, toggle: false, pan: false, point: { x: 10, y: 10 } },
    { type: 'pointer-move', point: { x: 27, y: 20 }, noSnap: true, proportional: true },
    { type: 'pointer-up' });
  assert.deepEqual(nodeFrame(moved.history.present, A), rect(57, 40, 320, 200));
  assert.equal(moved.history.past.length, 1);
});

test('live resize uses world units, preserves the opposite corner and commits once or cancels cleanly', () => {
  const selected = run(start(), { type: 'select', ids: [A] }, { type: 'camera', camera: { x: 10, y: -20, zoom: 2 } });
  const resizing = run(selected, { type: 'resize-start', id: A, handle: 'nw', point: { x: 60, y: 120 } },
    { type: 'pointer-move', point: { x: 44, y: 114 }, noSnap: true },
    { type: 'pointer-move', point: { x: 28, y: 110 }, noSnap: true });
  assert.deepEqual(nodeFrame(visibleArrangement(resizing), A), rect(24, 35, 336, 205));
  assert.equal(resizing.history, selected.history);
  assert.equal(visibleArrangement(run(resizing, { type: 'pointer-cancel' })), selected.history.present);
  const committed = run(resizing, { type: 'pointer-up' });
  assert.equal(committed.history.past.length, 1);
  assert.equal(run(committed, { type: 'undo' }).history.present, selected.history.present);
  const locked = run(selected, { type: 'edit', edit: { kind: 'lock', ids: [A], locked: true } });
  assert.equal(run(locked, { type: 'resize-start', id: A, handle: 'se', point: { x: 0, y: 0 } }), locked);
});

test('edges snap to neighbors, Shift constrains corners, and resizing an artboard leaves its children in place', () => {
  const arrangement = sampleArrangement();
  const frame = nodeFrame(arrangement, A)!;
  const edge = snapResize(arrangement, A, frame, 'e', { x: 637, y: 10 }, { zoom: 1, proportional: false });
  assert.equal(edge.frame.x + edge.frame.width, 1000);
  assert.equal(edge.guides[0]?.at, 1000);
  const corner = snapResize(arrangement, A, frame, 'se', { x: 160, y: 5 }, { zoom: 1, disabled: true, proportional: true });
  assert.deepEqual(corner.frame, rect(40, 40, 480, 300));
  const tiny = snapResize(arrangement, A, frame, 'nw', { x: 400, y: 400 }, { zoom: 1, disabled: true, proportional: false });
  assert.deepEqual(tiny.frame, rect(359, 239, 1, 1));
  const resized = run(start(), { type: 'select', ids: [BOARD] },
    { type: 'resize-start', id: BOARD, handle: 'nw', point: { x: 0, y: 0 } },
    { type: 'pointer-move', point: { x: -10, y: -20 }, noSnap: true }, { type: 'pointer-up' });
  assert.deepEqual(nodeFrame(resized.history.present, BOARD), rect(-10, -20, 1010, 820));
  assert.deepEqual(nodeFrame(resized.history.present, A), frame);
});

test('align and tidy operate on artboard roots once, including mixed-size frames and exact gaps', () => {
  const base = sampleArrangement();
  const row = distributeNodes(base, [A, BOARD, B, C], 'horizontal', 18);
  assert.deepEqual(nodeFrame(row, A), nodeFrame(base, A));
  assert.deepEqual(nodeFrame(row, B), rect(1018, 0, 320, 200));
  assert.deepEqual(nodeFrame(row, C), rect(1356, 0, 160, 120));
  const column = distributeNodes(base, [B, C], 'vertical', 0);
  assert.deepEqual(nodeFrame(column, C), rect(1200, 240, 160, 120));
  const aligned = alignNodes(base, [A, BOARD, B], 'right');
  assert.equal(nodeFrame(aligned, BOARD)!.x, 520);
  assert.equal(nodeFrame(aligned, A)!.x, 560);
  assert.equal(distributeNodes(base, [B, C], 'vertical', -4), base);
});

test('group, duplicate, ungroup and undo carry labels and internal placement links without rebinding sources', () => {
  const id = artboardId('new-group');
  const named = renameNode(sampleArrangement(), B, '  Start here  ');
  const linked = setConnection(setConnection(named, B, C, 'Next'), A, B, 'Outside');
  const grouped = run(createCanvasState(linked), { type: 'edit', edit: { kind: 'group', id, name: 'Purchase', ids: [B, C] } });
  assert.deepEqual(grouped.selection, [id]);
  assert.deepEqual(nodeFrame(grouped.history.present, id), rect(1160, 0, 400, 560));
  const plan = planCopies(grouped.history.present, [id, B], createSequentialIds())!;
  const copy = run(grouped, { type: 'edit', edit: { kind: 'duplicate', copies: plan } });
  const copied = copy.history.present;
  assert.equal(copied.items.length, 5, 'no double copy when a child is also selected');
  assert.deepEqual(copy.selection, [plan.boards.get(id)]);
  const first = copied.items.find((item) => item.id === plan.items.get(B))!;
  assert.equal(first.label, 'Start here');
  assert.equal(first.artboardId, plan.boards.get(id));
  assert.deepEqual(first.ref, named.items[1]!.ref);
  assert.equal(copied.connections?.length, 3, 'only the link inside the copied group is cloned');
  const internal = resolveLinks(copied, []).at(-1)!;
  assert.equal(internal.from.id, first.id);
  assert.equal(internal.to.id, plan.items.get(C));
  assert.equal(run(copy, { type: 'undo' }).history.present, grouped.history.present);
  const ungrouped = run(copy, { type: 'edit', edit: { kind: 'ungroup', id: plan.boards.get(id)! } });
  assert.deepEqual(ungrouped.selection, [plan.items.get(B), plan.items.get(C)]);
  assert.equal(ungrouped.history.present.items.length, 5);
  assert.equal(run(ungrouped, { type: 'undo' }).history.present, copied);
  assert.equal(groupItems(setLocked(linked, [B], true), [B, C], id, 'Purchase').artboards.length, 1);
  assert.equal(renameNode(named, B, '').items[1]!.label, undefined);
  assert.equal(moveNodes(copied, [id], 100, 200).items[1]!.label, 'Start here');
});

test('board links survive canonical round trips, hide with their endpoints and cannot dangle or self-link', () => {
  const base = sampleArrangement();
  const linked = setConnection(renameNode(base, A, 'Entry'), A, B, 'View');
  const text = encodeArrangement(linked);
  assert.deepEqual(decodeArrangement(text), { ok: true, arrangement: linked });
  assert.equal(setConnection(linked, A, A, 'Self'), linked);
  assert.equal(setConnection(linked, A, canvasItemId('unknown'), 'Invalid'), linked);
  assert.deepEqual(resolveLinks(setHidden(linked, [A], true), []), []);
  assert.equal(removeNodes(linked, [A]).connections, undefined);
  assert.equal(setConnection(linked, A, B, null).connections, undefined);
  assert.equal(renameNode(linked, A, 'x'.repeat(201)), linked);
  const original = linked.connections![0]!;
  for (const connections of [[original, original], [{ ...original, to: A }], [{ ...original, to: 'absent' }], [{ ...original, label: '' }]]) {
    assert.equal(decodeArrangement(JSON.stringify({ ...linked, connections })).ok, false);
  }
});

test('a copied artboard clears neighboring frames and keeps the child offset', () => {
  const base = sampleArrangement();
  const copies = planCopies(base, [BOARD], createSequentialIds())!;
  const copied = run(createCanvasState(base), { type: 'edit', edit: { kind: 'duplicate', copies } }).history.present;
  const frame = nodeFrame(copied, copies.boards.get(BOARD)!)!;
  for (const item of base.items) assert.equal(intersects(frame, item.frame), false);
  const child = nodeFrame(copied, copies.items.get(A)!)!;
  assert.equal(child.x - frame.x, 40);
  assert.equal(child.y - frame.y, 40);
});

test('wrong-project documents are held and a lost write acknowledgement is reconciled without a replay', async () => {
  const base = sampleArrangement();
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(base) });
  const result = await loadArrangement(storage, CANVAS, projectId('other'));
  assert.equal(result.status, 'read-only');
  const lostAck: CanvasStoragePort = {
    readDocument: storage.readDocument,
    async writeDocument(namespace, key, text) {
      await storage.writeDocument(namespace, key, text);
      throw new Error('lost acknowledgement');
    },
  };
  const saved = await saveArrangement(lostAck, renameNode(base, A, 'Opening'), encodeArrangement(base));
  assert.equal(saved.status, 'saved');
  assert.equal(storage.writes.length, 1);
});

test('logical history markers keep advancing past the undo snapshot limit, and a new edit ends redo', () => {
  let state = start();
  for (let i = 0; i < HISTORY_LIMIT + 2; i++) state = run(state, { type: 'edit', edit: { kind: 'move', ids: [B], dx: 1, dy: 0 } });
  assert.equal(state.history.past.length, HISTORY_LIMIT);
  assert.equal(state.editDepth, HISTORY_LIMIT + 2);
  const back = run(state, { type: 'undo' });
  assert.equal(back.editDepth, HISTORY_LIMIT + 1);
  const branch = run(back, { type: 'edit', edit: { kind: 'move', ids: [B], dx: -3, dy: 0 } });
  assert.equal(branch.editSequence, state.editSequence + 1);
  assert.equal(branch.history.future.length, 0);
});

test('fit selection can magnify a small frame and follows stage resizing until the next manual move', () => {
  const fitted = run(start(), { type: 'select', ids: [C] }, { type: 'fit', target: 'selection' });
  assert.ok(fitted.camera.zoom > 1);
  const narrow = run(fitted, { type: 'viewport', size: { width: 336, height: 240 } });
  assert.equal(narrow.camera.zoom, 1.2);
  const manual = run(narrow, { type: 'pan', dx: 10, dy: 20 });
  assert.deepEqual(run(manual, { type: 'viewport', size: { width: 1200, height: 800 } }).camera, manual.camera);
});
