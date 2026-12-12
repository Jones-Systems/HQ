import assert from 'node:assert/strict';
import { checkBoard, checkBox, checkProject, pixels, readSource, readWork } from '../studio-board/checks.mjs';
import { projectName, viewport } from '../studio-board/fixture.mjs';
import { detail, launchInDesign, setupBoard, visibleMark } from '../studio-board/journey.mjs';
import { connections } from '../studio-live/readback.mjs';
import { assertDisconnected, quitWhileDirty, requireVeto } from './journey.mjs';

const field = '.hqd-screen-review .hqa-inspector textarea[aria-label="Note for A"]';
const status = '.hqd-screen-review .hqa-heading > [role="status"]';
const original = 'Use pier A';
const note = original + '2';
const title = 'Screen comments saved';

export async function openReview(ui, project) {
  await detail(ui, project);
  const version = project.versions[1];
  const card = '.hqp-project button[data-version="' + version.id + '"]';
  await ui.click(card);
  await ui.click(card + '[aria-pressed="true"] + .hqp-version-actions button', 'Annotate');
  await ui.visible('.hqd-screen-review [data-tool="comment"][aria-pressed="true"]:not(:disabled)');
  await pixels(ui, '.hqd-screen-review .hqa-image img', version);
  assert.deepEqual(await ui.probe(() => [...document.querySelectorAll('.hqd-screen-review .hqa-source dd')]
    .map(el => el.textContent)), [version.title, version.id, version.route, version.sourceRevision, version.digest]);
}

async function checkEditor(ui, expected) {
  await visibleMark(ui, expected);
  await ui.visible('.hqa-list [data-letter="A"][aria-current="true"]');
  assert.equal(await ui.probe(sel => document.querySelector(sel)?.value, field), expected);
}

async function snapshot(ui, report, phase, version) {
  const work = await readWork(ui);
  report[phase] = { ...work, status: await ui.probe(connections) };
  assertDisconnected(report[phase].status);
  assert.deepEqual(work.requests, []);
  assert.deepEqual(work.outbox, []);
  assert.deepEqual(work.receipts, []);
  const mark = checkBox(work, version);
  assert.deepEqual(mark.anchor.target.rect, { x: viewport.w / 2, y: viewport.h / 2, width: 0, height: 0 });
  if (phase === 'before') {
    assert.equal(mark.note, original);
  } else {
    const [prior] = report.before.marks;
    const [doc] = work.marks;
    assert.equal(doc.revision, prior.revision + 1, 'Expected one write for the final keystroke');
    assert.deepEqual(doc.value, { ...prior.value, annotations: [{ ...prior.value.annotations[0], note }] },
      'Only the note of the original mark may change');
    assert.deepEqual({ ...report[phase], marks: report.before.marks }, report.before, 'Other work must stay unchanged');
  }
  return report[phase];
}

async function editAndQuit(ui, report, version) {
  await ui.visible(field + ':focus');
  await ui.press('End');
  await ui.probe(({ field, original, title }) => {
    const box = document.querySelector(field);
    if (box !== document.activeElement || box.readOnly || box.value !== original
      || box.selectionStart !== original.length || box.selectionEnd !== original.length) {
      throw Error('Expected the caret at the end of the saved note');
    }
    if (document.querySelector('.hq-toast[aria-label="' + title + '"]')) throw Error('Close confirmation already present');
    let key;
    box.addEventListener('keydown', event => {
      if (event.isTrusted) key = event.key;
    }, { once: true, passive: true });
    box.addEventListener('input', event => {
      if (box === document.activeElement) performance.mark('studio-close-input', {
        detail: { key, trusted: event.isTrusted, value: box.value },
      });
    }, { once: true, passive: true });
  }, { field, original, title });
  const close = report.close = { note, first: 'pending', retry: 'none' };
  await ui.press('2');
  // Blur saves immediately. Leave focus in the inspector and observe the
  // native event only after the product has seen the trusted edit.
  const edit = await ui.probe(({ field, status }) => {
    const [input] = performance.getEntriesByName('studio-close-input');
    const box = document.querySelector(field);
    if (!input || box !== document.activeElement) throw Error('Missing focused note input');
    window.addEventListener('beforeunload', event => {
      performance.mark('studio-close-attempt', { detail: {
        trusted: event.isTrusted, prevented: event.defaultPrevented, focused: box === document.activeElement,
        inputToCloseMs: performance.now() - input.startTime, origin: performance.timeOrigin,
      } });
    }, { once: true, passive: true });
    return { input: input.detail, dirty: document.querySelector(status).innerText };
  }, { field, status });
  Object.assign(close, edit);
  assert.deepEqual(close.input, { key: '2', trusted: true, value: note });
  assert.equal(close.dirty, 'Unsaved changes');
  await quitWhileDirty(ui, report, {
    title, subject: 'Annotation', debounceMs: 350,
    async onConfirmation() {
      // Read immediately. A premature success notice could otherwise pass
      // after the normal autosave timer fires during the native exit wait.
      close.confirmation = await ui.probe(async key => {
        const [attempt] = performance.getEntriesByName('studio-close-attempt');
        const elapsedMs = performance.now() - attempt.startTime;
        const result = await window.hqServices.design.call('doc.get', { key });
        if (!result.ok) throw Error('Cannot read the confirmed comment');
        return { elapsedMs, document: result.value };
      }, report.before.marks[0].key);
    },
    async verifySaved() {
      assert.equal(close.event.focused, true, 'The note editor lost focus before Quit');
      await ui.visible(status, 'Saved on this device');
      const saved = await snapshot(ui, report, 'afterVeto', version);
      assert.deepEqual(close.confirmation.document, saved.marks[0], 'The exact edit must be stored at confirmation');
      await checkEditor(ui, note);
    },
  });
}

export async function annotationJourney(context) {
  const { ui, report, step } = context;
  const { fixture, project, original: content, placed } = await setupBoard(context);
  const version = project.versions[1];
  await step('Save a point comment on the exact Crossings version', async () => {
    await ui.click('button[aria-label="Change project (' + projectName + ')"]');
    await openReview(ui, project);
    await ui.click('.hqd-screen-review [data-tool="move"]');
    await ui.visible('.hqa-scroller:focus');
    await ui.press('m');
    await ui.visible('.hqd-screen-review [data-tool="comment"][aria-pressed="true"]');
    await ui.press('Enter');
    await ui.visible(field + ':focus');
    await ui.visible(status, 'Saved on this device');
    await ui.type(field, original);
    await ui.visible(status, 'Saved on this device');
    await checkEditor(ui, original);
    const before = await snapshot(ui, report, 'before', version);
    assert.deepEqual(checkBoard(before, project), placed);
    await ui.shot('saved-comment');
  });
  await step('Type the final digit and quit before the note autosaves', () => editAndQuit(ui, report, version));
  await step('Restart and reopen the saved mark on the same pixels', async () => {
    await launchInDesign(ui);
    const reopened = await snapshot(ui, report, 'reopened', version);
    if (report.afterVeto) assert.deepEqual(reopened, report.afterVeto, 'Restart must preserve every document and revision');
    assert.deepEqual(await readSource(ui, fixture), project);
    assert.deepEqual(await checkProject(ui, reopened, project), content);
    await openReview(ui, project);
    await visibleMark(ui, note);
    await ui.click('.hqd-screen-review .hqa-list button[aria-label="Select annotation A"]');
    await ui.visible(field + ':focus');
    await checkEditor(ui, note);
    await ui.shot('reopened', { reveal: field });
    assert.deepEqual(await snapshot(ui, report, 'afterOpen', version), reopened, 'Opening the mark must not write');
    report.close.persisted = true;
    await ui.stop();
  });
  await step('Require the veto and a successful second Quit', () => requireVeto(report));
}
