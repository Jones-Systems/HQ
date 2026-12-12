import assert from 'node:assert/strict';
import { test } from 'node:test';
import { annotationId, versionId, type AnnotationRef, type SourceFrame } from '../../../annotations/src/contract.ts';
import { LIMITS, parseAnnotationRef } from '../../../annotations/src/validate.ts';
import { parseAnnotationRef as requestAnnotation } from '../../../requests/src/validate.ts';
import { adjustBox, editBounds, editPoint, editProblem, EMPTY_EDIT, readVisualEdit, selectArea, visualNote } from '../visual-edits.ts';

const frame: SourceFrame = {
  versionId: versionId('capture-example'), route: '/pricing', state: '#plans', captureDigest: 'sha256:' + 'c'.repeat(64),
  viewport: { w: 390, h: 844, dpr: 2 }, scroll: { x: 7.5, y: 151.25 },
};
const area = selectArea(frame, { x: 255.1, y: 410 }, { x: 51, y: 347.8 })!;
const draft = {
  ...EMPTY_EDIT, area: adjustBox(frame, area, 'move', { x: 15, y: -12 }),
  text: '  Start "now"\n£8 / month  ', size: 24, weight: 700, align: 'left' as const, fill: '#123ABC', color: '#FFFEEE',
  radius: 14, note: 'Tighten the gap.\nProposed x 5, y 6, 1 × 1',
};
const mark: AnnotationRef = {
  id: annotationId('example-mark'), kind: 'box', letter: 'A', note: visualNote(draft, frame.versionId),
  anchor: { ...frame, target: { kind: 'region', rect: area.source } },
};

test('reversed drags, all resize corners and move stay in the scrolled document, independent of DPR', () => {
  assert.deepEqual(editBounds(frame), { x: 8, y: 152, width: 389, height: 843 });
  assert.deepEqual(editPoint(frame, { x: 1, y: 5000 }), { x: 8, y: 995 });
  assert.deepEqual(area.source, { x: 51, y: 348, width: 204, height: 62 });
  assert.deepEqual(selectArea(frame, { x: 50, y: 300 }, { x: 50, y: 340 }), null);
  const move = adjustBox(frame, area, 'move', { x: -400, y: 900 });
  assert.deepEqual(move.box, { x: 8, y: 933, width: 204, height: 62 });
  assert.equal(move.source, area.source);
  for (const corner of ['nw', 'ne', 'sw', 'se'] as const) {
    const west = corner.endsWith('w'), north = corner.startsWith('n');
    const expanded = adjustBox(frame, area, corner, { x: west ? -900 : 900, y: north ? -900 : 900 });
    assert.deepEqual(expanded.box, { x: west ? 8 : 51, y: north ? 152 : 348, width: west ? 247 : 346, height: north ? 258 : 647 });
    const shrunk = adjustBox(frame, area, corner, { x: west ? 900 : -900, y: north ? 900 : -900 });
    assert.deepEqual(shrunk.box, { x: west ? 254 : 51, y: north ? 409 : 348, width: 1, height: 1 });
  }
});

test('the mark describes both boxes and literal replacement text, and stays valid for annotations and requests', () => {
  assert.equal(editProblem(frame, draft, frame.versionId), null);
  assert.ok(mark.note.includes('Source x 51, y 348, 204 × 62\nProposed x 66, y 336, 204 × 62'));
  assert.ok(mark.note.includes('Fill #123ABC · radius 14px'));
  assert.ok(mark.note.includes('Replacement ' + JSON.stringify(draft.text)));
  assert.ok(mark.note.includes('Type system-ui · 24px / 1.2 · weight 700 · left · middle · #FFFEEE'));
  assert.deepEqual(parseAnnotationRef(mark), mark);
  assert.deepEqual(requestAnnotation(mark), mark);
  assert.deepEqual(readVisualEdit(mark), draft);
  const plain = { ...EMPTY_EDIT, area };
  const fill = { ...mark, note: visualNote(plain, frame.versionId) };
  assert.match(fill.note, /Fill only/u);
  assert.deepEqual(readVisualEdit(fill), plain);
});

test('ordinary, edited, stale or malformed notes never become active mockups', () => {
  for (const note of ['Make it bigger', mark.note + '\nExtra text', mark.note.replace('123ABC', 'fff'),
    mark.note.replace('#FFFEEE', 'url(example)'), mark.note.replace('700', '660'), mark.note.replace('left', 'inherit'),
    mark.note.replace('24px', '0px'), mark.note.replace('x 66', 'x 0'), mark.note.replace('14px', '99999px'),
    mark.note.replace('Replacement "', 'Replacement [')]) {
    assert.equal(readVisualEdit({ ...mark, note }), null, note);
  }
  assert.equal(readVisualEdit({ ...mark, kind: 'label' }), null);
  assert.equal(readVisualEdit({ ...mark, anchor: { ...mark.anchor, versionId: versionId('other-version') } }), null);
  assert.equal(readVisualEdit({ ...mark, anchor: { ...mark.anchor, target: { kind: 'region', rect: draft.area.box } } }), null);
});

test('the limit includes escaped text and every instruction, with no truncation or unsupported characters', () => {
  const space = LIMITS.note - mark.note.length;
  const exact = { ...draft, text: draft.text + 'x'.repeat(space) };
  assert.equal(editProblem(frame, exact, frame.versionId), null);
  assert.equal(visualNote(exact, frame.versionId).length, LIMITS.note);
  assert.match(editProblem(frame, { ...exact, text: exact.text + '\n' }, frame.versionId)!, /by 2 characters/u);
  assert.ok(editProblem(frame, { ...draft, note: '\ud800' }, frame.versionId));
  assert.ok(editProblem(frame, { ...draft, text: 'bad\u0000value' }, frame.versionId));
  assert.ok(editProblem(frame, EMPTY_EDIT, frame.versionId));
});
