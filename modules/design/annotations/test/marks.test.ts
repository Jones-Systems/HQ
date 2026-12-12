import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { AnnotationRef, Point } from '../src/contract.ts';
import { reduce, type DrawKind } from '../src/editor.ts';
import { changeMark, handlesFor, isMark, isPin, sameCapture, type MarkTarget } from '../src/marks.ts';
import { resolveForCapture } from '../src/resolution.ts';
import { parseAnnotationDocument } from '../src/validate.ts';
import { V2, citeEvent, frame, freshEditor, nextId, pickEvent, withTool } from './fixtures.ts';

const bounds = { x: 0, y: 0, width: 1280, height: 800 };
const a = { x: 123.5, y: 240.25 };
const b = { x: 41, y: 180 };

function draw(kind: DrawKind, points: readonly Point[]) {
  const { state, outcome } = reduce(withTool(freshEditor(), kind), { type: 'draw', kind, id: nextId(), points, frame: frame(), note: 'Move it' });
  assert.equal(outcome.status, 'applied');
  const original = state.document.annotations[0]!;
  const target = original.anchor.target;
  assert.ok(isMark(target));
  return { state, original, target };
}

describe('saved screen geometry', () => {
  test('a point and a reverse drag round-trip as v1 regions, distinct from a text label', () => {
    const pin = draw('comment', [a]);
    assert.equal(isPin(pin.original), true);
    assert.equal(pin.original.kind, 'box');
    assert.deepEqual(pin.target, { kind: 'region', rect: { ...a, width: 0, height: 0 } });
    assert.deepEqual(handlesFor(pin.original), []);
    const area = draw('comment', [a, b]);
    assert.deepEqual(area.target, { kind: 'region', rect: { ...b, width: 82.5, height: 60.25 } });
    assert.equal(isPin(area.original), false);
    assert.deepEqual(handlesFor(area.original).map((entry) => entry.handle), ['nw', 'ne', 'sw', 'se']);
    const label = draw('label', [b]);
    assert.equal(isPin(label.original), false);
    for (const { state } of [pin, area, label]) {
      assert.deepEqual(parseAnnotationDocument(JSON.parse(JSON.stringify(state.document))), { ok: true, document: state.document });
    }
  });

  test('moving a box preserves size, resizing clamps to edges and commits one reversible edit', () => {
    const { state, original, target } = draw('box', [a, b]);
    assert.deepEqual(changeMark(target, 'move', { x: -9999, y: 9999 }, bounds),
      { kind: 'region', rect: { x: 0, y: 739.75, width: 82.5, height: 60.25 } });
    const resized = changeMark(target, 'ne', { x: 3000, y: -2000 }, bounds);
    assert.deepEqual(resized, { kind: 'region', rect: { x: 41, y: 0, width: 1239, height: 240.25 } });
    const done = reduce(state, { type: 'reshape', original, target: resized, frame: frame() });
    assert.equal(done.state.past.length, 2);
    assert.deepEqual(done.state.document.annotations, [{ ...original, anchor: { ...original.anchor, target: resized } }]);
    const undone = reduce(done.state, { type: 'undo' });
    assert.deepEqual(undone.state.document, state.document);
    assert.deepEqual(reduce(undone.state, { type: 'redo' }).state.document, done.state.document);
    assert.deepEqual(reduce(done.state, { type: 'reshape', original, target, frame: frame() }).outcome, { status: 'rejected', reason: 'stale-mark' });
  });

  test('changing arrow ends preserves direction and resizing ink scales all samples around the opposite corner', () => {
    const arrow = draw('arrow', [a, b]);
    assert.deepEqual(handlesFor(arrow.original), [{ handle: 'tail', point: a }, { handle: 'head', point: b }]);
    assert.deepEqual(changeMark(arrow.target, 'head', { x: 800, y: 900 }, bounds), { kind: 'ink', points: [a, { x: 841, y: 800 }] });
    assert.deepEqual(changeMark(arrow.target, 'tail', { x: -500, y: 0 }, bounds), { kind: 'ink', points: [{ x: 0, y: a.y }, b] });
    const ink = draw('ink', [{ x: 10, y: 10 }, { x: 15, y: 20 }, { x: 20, y: 30 }]);
    assert.deepEqual(changeMark(ink.target, 'se', { x: 10, y: 20 }, bounds),
      { kind: 'ink', points: [{ x: 10, y: 10 }, { x: 20, y: 30 }, { x: 30, y: 50 }] });
  });

  test('stale geometry and a changed digest, route, state or version cannot edit or erase the original', () => {
    const { state, original, target } = draw('comment', [a]);
    const moved = changeMark(target, 'move', b, bounds);
    for (const other of [frame({ captureDigest: 'sha256:changed' }), frame({ route: '/elsewhere' }), frame({ state: '#else' }), frame({ versionId: V2 })]) {
      assert.equal(sameCapture(original.anchor, other), false);
      assert.equal(resolveForCapture(original, other).status, 'other-version');
      assert.equal(reduce(state, { type: 'reshape', original, target: moved, frame: other }).state, state);
      const erase = withTool(state, 'eraser');
      assert.equal(reduce(erase, { type: 'erase', frame: other, point: a, radius: 1 }).state, erase);
    }
    const bad: MarkTarget = { kind: 'region', rect: { ...a, width: Number.NaN, height: 1 } };
    assert.equal(reduce(state, { type: 'reshape', original, target: bad, frame: frame() }).state, state);
  });

  test('live picks and cites project document-space anchors to a stored viewport and cannot be reshaped', () => {
    for (const event of [pickEvent, citeEvent]) {
      const tool = event.type === 'text-cited' ? 'cite' : 'pick';
      const { state } = reduce(withTool(freshEditor(), tool), { type: 'agent-event', event, frame: frame(), id: nextId() });
      const original: AnnotationRef = state.document.annotations[0]!;
      const shown = resolveForCapture(original, frame());
      assert.equal(shown.rects[0]?.y, tool === 'pick' ? 200 : 100);
      assert.equal(original.anchor.scroll.y, 300);
      const restored = resolveForCapture(original, { ...frame(), scroll: original.anchor.scroll });
      assert.equal(restored.rects[0]?.y, shown.rects[0]!.y + 300);
      const panel = resolveForCapture(original, { ...frame(), scroll: { x: 0, y: 60 } }, { x: 0, y: 0 });
      assert.deepEqual(panel.rects, shown.rects);
      assert.equal(reduce(state, { type: 'reshape', original, target: { kind: 'region', rect: bounds }, frame: frame() }).state, state);
    }
  });
});
