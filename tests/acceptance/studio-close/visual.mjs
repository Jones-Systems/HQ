import assert from 'node:assert/strict';
import { drawRegion } from '../studio-board/board.mjs';
import { checkBoard, checkBox, checkProject, pixels, readSource, readWork } from '../studio-board/checks.mjs';
import { projectName } from '../studio-board/fixture.mjs';
import { launchInDesign, setupBoard, visibleMark } from '../studio-board/journey.mjs';
import { connections } from '../studio-live/readback.mjs';
import { openReview } from './annotation.mjs';
import { assertDisconnected, requireVeto } from './journey.mjs';

const heading = '.hqd-screen-review:not([inert]) .hqa-heading';
const dialog = '.hqw-edit[aria-modal="true"]';
const board = dialog + ' .hqw-edit-board';
const field = dialog + ' textarea[placeholder="What should change and why?"]';
const replacement = dialog + ' textarea[placeholder="Leave blank for fill only"]';
const save = dialog + ' .hq-dialog-actions button:enabled';
const text = 'Pier 4';
const prefix = 'Board at gate B';
const comment = prefix + '2';
const summary = 'Visual edit · ' + text + ' · ' + comment;

async function snapshot(ui, report, phase) {
  const work = report[phase] = { ...await readWork(ui), status: await ui.probe(connections) };
  assertDisconnected(work.status);
  assert.deepEqual(work.requests, []);
  assert.deepEqual(work.outbox, []);
  assert.deepEqual(work.receipts, []);
  return work;
}

async function openEditor(ui, version, action) {
  await ui.click(heading + ' button', action);
  await ui.visible(board + '[aria-disabled="false"]:focus');
  await ui.visible('.hqd-screen-review[inert] .hqa-review');
  await pixels(ui, board + ' img', version);
}

async function checkDraft(ui) {
  await ui.visible(field);
  await ui.visible(dialog + ' .hqw-edit-patch > span', text);
  const draft = await ui.probe(({ field, replacement }) => ({
    comment: document.querySelector(field).value, text: document.querySelector(replacement).value,
  }), { field, replacement });
  assert.deepEqual(draft, { comment, text });
  return draft;
}

async function editAndQuit(ui, report) {
  const close = report.close = { comment, first: 'pending', retry: 'none' };
  await ui.probe(({ field, prefix, dialog }) => {
    const box = document.querySelector(field);
    if (box !== document.activeElement || box.labels[0].innerText !== 'Comment (optional)' || box.value !== prefix
      || box.selectionStart !== prefix.length || box.selectionEnd !== prefix.length) {
      throw Error('Expected the caret at the end of the visual comment');
    }
    let key;
    box.addEventListener('keydown', event => {
      if (event.isTrusted) key = event.key;
    }, { once: true, passive: true });
    box.addEventListener('input', event => {
      if (box === document.activeElement) performance.mark('studio-close-input', {
        detail: { key, trusted: event.isTrusted, value: box.value },
      });
    }, { once: true, passive: true });
    box.closest(dialog).addEventListener('click', event => {
      if (event.target.closest('.hq-dialog-actions button')?.innerText === 'Save visual edit') {
        performance.mark('studio-visual-save', { detail: { trusted: event.isTrusted } });
      }
    }, { capture: true, passive: true });
  }, { field, prefix, dialog });
  await ui.press('2');
  // Register after the product has handled the edit. Never blur, flush or cancel the unload here.
  close.input = await ui.probe(selector => {
    const [input] = performance.getEntriesByName('studio-close-input');
    const box = document.querySelector(selector);
    if (!input || box !== document.activeElement) throw Error('Missing focused visual comment input');
    window.addEventListener('beforeunload', event => {
      performance.mark('studio-close-attempt', { detail: {
        trusted: event.isTrusted, prevented: event.defaultPrevented, focused: box === document.activeElement,
        value: box.value, inputToCloseMs: performance.now() - input.startTime, origin: performance.timeOrigin,
      } });
    }, { once: true, passive: true });
    return input.detail;
  }, field);
  assert.deepEqual(close.input, { key: '2', trusted: true, value: comment });
  try {
    await ui.stop();
    close.first = 'exited';
  } catch (error) {
    if (!['Timed out: graceful Electron exit', 'CDP timeout: Browser.close'].includes(error.message)) throw error;
    close.wait = error.message;
  }
  assert.notEqual(close.first, 'exited', 'HQ exited before Save visual edit');
  const event = close.event = await ui.probe(() => performance.getEntriesByName('studio-close-attempt')[0]?.detail);
  assert.ok(event?.trusted && event.prevented && event.focused, 'Expected a trusted veto with the comment focused');
  assert.ok(event.inputToCloseMs >= 0 && event.inputToCloseMs < 350, 'Quit must immediately follow the final digit');
  assert.equal(event.value, comment);
  assert.equal(event.origin, report.launches.at(-1).origin);
  assert.equal(await ui.probe(() => performance.timeOrigin), event.origin, 'Expected the original renderer');
  close.first = 'vetoed';
  close.retained = await checkDraft(ui);
  await ui.visible(save, 'Save visual edit');
  await ui.shot('vetoed', { reveal: field });
  assert.deepEqual(await snapshot(ui, report, 'afterVeto'), report.before, 'Quit must leave the mockup local');
}

function checkSaved(work, version, rect) {
  const mark = checkBox(work, version);
  assert.equal(work.marks[0].revision, 1, 'Expected one annotation write');
  assert.deepEqual(mark.anchor.target.rect, rect);
  const area = `x ${rect.x}, y ${rect.y}, ${rect.width} × ${rect.height}`;
  assert.equal(mark.note, [
    'Visual edit · local mockup · document CSS px',
    'Source ' + area, 'Proposed ' + area,
    'Fill #25354A · radius 0px', 'Replacement ' + JSON.stringify(text),
    'Type system-ui · 18px / 1.2 · weight 600 · center · middle · #FFFFFF',
    'Comment ' + JSON.stringify(comment), 'Version ' + version.id,
  ].join('\n'));
}

export async function visualJourney(context) {
  const { ui, report, step } = context;
  const { fixture, project, original, placed } = await setupBoard(context);
  const version = project.versions[1];
  await step('Draw a local mockup on the saved Crossings capture', async () => {
    await ui.click('button[aria-label="Change project (' + projectName + ')"]');
    await openReview(ui, project);
    await ui.visible(heading + ' > [role="status"]', 'Saves on this device');
    const before = await snapshot(ui, report, 'before');
    assert.deepEqual(checkBoard(before, project), placed);
    assert.deepEqual(before.marks, []);
    await openEditor(ui, version, 'Visual edit');
    report.rect = await drawRegion(ui, board, { x: 146, y: 376, width: 164, height: 67 }, 'visual-edit');
    assert.ok(report.rect.width > 0 && report.rect.height > 0);
    await ui.visible('.hqw-edit-selection');
    await ui.press('Enter');
    await ui.type(replacement, text);
    await ui.click(field);
    await ui.type(field, prefix);
    await ui.visible(save, 'Save visual edit');
    assert.deepEqual((await readWork(ui)).marks, [], 'Typing must not create an annotation');
  });
  await step('Type the final digit and require a native veto with the mockup intact', () => editAndQuit(ui, report));
  await step('Save the visual edit once and quit after confirmation', async () => {
    await ui.click(save, 'Save visual edit');
    await ui.visible(heading + ' > [role="status"]', 'Saved on this device');
    report.close.confirmed = true;
    report.close.saveClicks = await ui.probe(() => performance.getEntriesByName('studio-visual-save').map(e => e.detail));
    assert.deepEqual(report.close.saveClicks, [{ trusted: true }], 'Expected one explicit Save visual edit click');
    const saved = await snapshot(ui, report, 'saved');
    assert.deepEqual({ ...saved, marks: [] }, report.before, 'Only the annotation may change');
    checkSaved(saved, version, report.rect);
    await ui.visible(heading + ' button', 'Edit mockup');
    await visibleMark(ui, summary);
    await pixels(ui, '.hqd-screen-review .hqa-image img', version);
    await ui.shot('saved', { reveal: '.hqa-image' });
    report.close.retry = 'requested';
    await ui.stop();
    report.close.retry = 'exited';
    requireVeto(report);
  });
  await step('Restart and reopen the exact saved visual comment without writing', async () => {
    await launchInDesign(ui);
    const reopened = await snapshot(ui, report, 'reopened');
    assert.deepEqual(reopened, report.saved, 'Restart must preserve every document and revision');
    assert.deepEqual(await readSource(ui, fixture), project);
    assert.deepEqual(await checkProject(ui, reopened, project), original);
    await openReview(ui, project);
    await visibleMark(ui, summary);
    await ui.click('.hqd-screen-review .hqa-list button[aria-label="Select annotation A"]');
    await openEditor(ui, version, 'Edit mockup');
    await checkDraft(ui);
    await ui.shot('reopened', { reveal: field });
    await ui.press('Escape');
    await ui.visible(heading + ' button', 'Edit mockup');
    assert.deepEqual(await snapshot(ui, report, 'afterOpen'), reopened, 'Opening the mockup must not write');
    report.close.persisted = true;
    await ui.stop();
  });
}
