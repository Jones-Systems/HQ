import assert from 'node:assert/strict';
import { drawRegion, playFromCard } from './board.mjs';
import { checkBox, checkUnsentDraft, pixels, readWork } from './checks.mjs';
import { projectName } from './fixture.mjs';
import { gallery, journey, leaveReview, playback, restartBoard, review, visibleMark } from './journey.mjs';

const first = 'Pier 4';
const updated = 'Pier 5';
const midday = { x: 146, y: 376, width: 164, height: 67 };
const heading = '.hqd-walkthrough .hqd-playback-review .hqa-heading';
const board = '.hqw-edit-board';
const replacement = '.hqw-edit textarea[placeholder="Leave blank for fill only"]';
const compare = '.hqw-edit [aria-label="Compare capture"] button';
const actions = '.hqw-edit .hq-dialog-actions button';
const summary = text => 'Visual edit · ' + text;

function checkComment(work, version, rect, text = updated) {
  const mark = checkBox(work, version);
  assert(rect.width > 0 && rect.height > 0);
  assert.deepEqual(mark.anchor.target.rect, rect);
  const area = `x ${rect.x}, y ${rect.y}, ${rect.width} × ${rect.height}`;
  assert.equal(mark.note, [
    'Visual edit · local mockup · document CSS px',
    'Source ' + area, 'Proposed ' + area,
    'Fill #25354A · radius 0px', 'Replacement ' + JSON.stringify(text),
    'Type system-ui · 18px / 1.2 · weight 600 · center · middle · #FFFFFF',
    'Version ' + version.id,
  ].join('\n'));
  return mark;
}

function checkDraft(work, project, mark) {
  const draft = checkUnsentDraft(work, project, mark);
  const { x, y, width, height } = mark.anchor.target.rect;
  assert.equal(draft.title, 'Crossings · v1 · A — ' + updated);
  assert.equal(draft.intent, [
    mark.note, '', 'Crossings · v1 · First sailing', `A · Region at (${x}, ${y}) · ${width} × ${height} px`,
  ].join('\n'));
  return draft;
}

async function openEditor(ui, version, prior = '') {
  await ui.click(heading + ' button', prior ? 'Edit mockup' : 'Visual edit');
  await ui.visible(board + '[aria-disabled="false"]');
  await ui.settle();
  await pixels(ui, board + ' img', version);
  const nested = await ui.probe(() => !!document.querySelector('.hqd-walkthrough[inert] .hqd-playback-review')
    && document.activeElement?.matches('.hqw-edit[aria-modal="true"] .hqw-edit-board'));
  assert(nested, 'The nested editor must take focus from the walkthrough');
  assert.equal(await ui.probe(sel => document.querySelector(sel).value, replacement), prior);
}

async function typeReplacement(ui, expected, { prior = '', keys = expected } = {}) {
  await ui.click(replacement);
  const field = () => ui.probe(sel => {
    const el = document.querySelector(sel);
    return { focused: el === document.activeElement, value: el.value };
  }, replacement);
  assert.deepEqual(await field(), { focused: true, value: prior }, 'Click must retain focus in Replacement text');
  for (const key of keys) {
    await ui.press(key);
    assert((await field()).focused, 'Replacement text lost focus after ' + key);
  }
  await ui.shot(prior ? 'update-typing' : 'first-typing');
  assert.deepEqual(await field(), { focused: true, value: expected });
  await ui.press('Tab');
  assert(await ui.probe(() => document.activeElement?.matches('.hqw-edit-type input[type="number"]')),
    'Tab must advance to Size inside Visual edit');
}

async function geometry(ui) {
  return ui.probe(() => {
    const box = selector => document.querySelector(selector)?.getBoundingClientRect().toJSON() ?? null;
    return { image: box('.hqw-edit-board img'), patch: box('.hqw-edit-patch') };
  });
}

async function compareOriginal(ui, version, text, report, phase) {
  const action = phase === 'first' ? 'Save visual edit' : 'Update visual edit';
  const snapshots = report.comparisons[phase] = {};
  await ui.visible('.hqw-edit-patch > span', text);
  await ui.click(compare + '[aria-checked="true"]', 'Mockup');
  await ui.shot(phase + '-mockup');
  snapshots.mockup = await geometry(ui);
  assert(snapshots.mockup.patch?.width > 0 && snapshots.mockup.patch.height > 0);
  // Compare capture is a radio group. Hold the key through the pixel and lock checks,
  // then explicitly select Mockup again after releasing it.
  await ui.press('ArrowLeft', async () => {
    await ui.visible(compare + '[aria-checked="true"]', 'Original');
    await ui.visible(board + '[aria-disabled="true"]');
    await ui.visible(board + ' img');
    await ui.visible('.hqw-edit fieldset:disabled');
    await ui.visible(actions + ':disabled', action);
    assert(await ui.probe(() => !document.querySelector('.hqw-edit-selection, .hqw-edit-source, .hqw-edit-cursor')));
    await pixels(ui, board + ' img', version);
    await ui.shot(phase + '-original');
    snapshots.original = await geometry(ui);
    assert.deepEqual(snapshots.original, { image: snapshots.mockup.image, patch: null });
  });
  await ui.press('ArrowRight');
  await ui.visible(compare + '[aria-checked="true"]', 'Mockup');
  await ui.visible(board + '[aria-disabled="false"]');
  await ui.visible('.hqw-edit fieldset:enabled');
  await ui.visible('.hqw-edit-patch > span', text);
  assert.equal(await ui.probe(sel => document.querySelector(sel).value, replacement), text);
  assert.deepEqual(await geometry(ui), snapshots.mockup);
}

async function save(ui, version, text) {
  await ui.click(actions, text === first ? 'Save visual edit' : 'Update visual edit');
  await ui.wait('focus returned to the walkthrough', () => !document.querySelector('.hqw-edit')
    && !!document.activeElement?.closest('.hqd-walkthrough:not([inert])'));
  await ui.visible(heading + ' button', 'Edit mockup');
  await ui.visible(heading + ' [role="status"]', 'Saved on this device');
  await visibleMark(ui, summary(text));
  await pixels(ui, '.hqd-playback-review .hqa-image img', version);
  await ui.shot(text === first ? 'visual-saved' : 'visual-updated', { reveal: '.hqa-image' });
  const work = await readWork(ui);
  assert.deepEqual(work.requests, []);
  assert.deepEqual(work.outbox, []);
  assert.deepEqual(work.receipts, []);
  return work;
}

async function annotate({ ui, report, step }, { project, items, playerId }) {
  const version = project.versions[1];
  report.comparisons = {};
  const { point, stored, original } = await step('Draw, type and save a mockup inside Player Comment', async () => {
    await review(ui, version);
    await openEditor(ui, version);
    const point = await drawRegion(ui, board, midday, 'visual-edit');
    await ui.visible('.hqw-edit-selection');
    await typeReplacement(ui, first);
    await compareOriginal(ui, version, first, report, 'first');
    const before = await readWork(ui);
    assert.deepEqual(before.marks, [], 'The mockup must stay local to the editor until Save');
    const stored = await save(ui, version, first);
    assert.deepEqual({ ...stored, marks: [] }, before);
    const original = checkComment(stored, version, point, first);
    report.initialMark = stored.marks[0];
    return { point, stored, original };
  });

  await step('Restart before drafting and reopen the same mockup from playback', async () => {
    await leaveReview(ui, project, playerId);
    await ui.click('button[aria-label="Change project (' + projectName + ')"]');
    await gallery(ui);
    assert.deepEqual(await readWork(ui), stored);
    await restartBoard(ui, project, items, report, stored, 'reopen-mockup-board');
    await playFromCard(ui, items[1]);
    await playback(ui, project, 2, playerId);
    await review(ui, version);
    await visibleMark(ui, summary(first));
    await ui.click('.hqd-playback-review .hqa-list button[aria-label="Select annotation A"]');
    await openEditor(ui, version, first);
    await compareOriginal(ui, version, first, report, 'reopened');
    assert.deepEqual(report.comparisons.reopened.mockup, report.comparisons.first.mockup);
    assert.deepEqual(await readWork(ui), stored);
  });

  return step('Update only the replacement on the original region', async () => {
    await typeReplacement(ui, updated, { prior: first, keys: ['End', 'Backspace', '5'] });
    await compareOriginal(ui, version, updated, report, 'updated');
    assert.deepEqual(await readWork(ui), stored, 'Typing must not update the mark until Save');
    const work = await save(ui, version, updated);
    const mark = checkComment(work, version, point);
    assert.deepEqual(mark, { ...original, note: mark.note });
    assert.equal(work.marks[0].revision, stored.marks[0].revision + 1);
    assert.deepEqual(work.marks[0].value, { ...stored.marks[0].value, annotations: [mark] });
    assert.deepEqual({ ...work, marks: stored.marks }, stored);
    report.comment = { point, mark };
    return mark;
  });
}

export function visualJourney(context) {
  return journey(context, { annotate, checkComment, checkDraft, summary: summary(updated) });
}
