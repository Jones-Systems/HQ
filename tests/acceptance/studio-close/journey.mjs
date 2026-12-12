import assert from 'node:assert/strict';
import { readWork } from '../studio-board/checks.mjs';
import { detail, launchInDesign, prepareDraft, unsentEditor } from '../studio-board/journey.mjs';
import { connections } from '../studio-live/readback.mjs';

const field = '.hqr-panel[aria-labelledby="hqr-draft-title"] .hqr-field textarea';
const saved = '.hqr-privacy[data-privacy="local-unsent"] [role="status"][data-tone="success"]';
const intent = 'Keep the midday sailing visible when the pier changes.';

export function assertDisconnected(status) {
  const absent = { configured: false, policy: 'ok', transport: null };
  assert.deepEqual(status, { work: absent, social: absent, jones: 'not-configured', profiles: 0,
    destinations: 0, liveSend: 'held', networkResources: 0 });
}

async function snapshot(ui, report, phase, original) {
  const { requests, outbox, receipts } = await readWork(ui);
  const status = await ui.probe(connections);
  const review = await ui.probe(async stream => {
    const result = await window.hqServices.design.call('event.read', { stream });
    if (!result.ok) throw Error('Cannot read request review events');
    return { state: result.value.status.state, count: result.value.events.length };
  }, 'design/requests/' + original.requestId + '/review');
  report[phase] = { requests, outbox, receipts, review, status };
  assertDisconnected(status);
  assert.deepEqual(review, { state: 'ok', count: 0 });
  assert.deepEqual(outbox, []);
  assert.deepEqual(receipts, []);
  assert.equal(requests.length, 1, 'Only the local draft may exist');
  const [doc] = requests;
  assert.equal(doc.key, 'design/requests/' + original.requestId + '/draft');
  if (phase === 'before') {
    assert.deepEqual(doc.value, original);
    assert.notEqual(original.intent, intent);
  } else {
    assert.deepEqual(doc.value, { ...original, intent, revision: original.revision + 1, updatedAt: doc.value.updatedAt },
      'Expected exactly the final edit on the same private draft and source');
    assert.equal(doc.revision, report.before.requests[0].revision + 1, 'Expected one draft write');
  }
  return doc;
}

async function editor(ui, draft) {
  await unsentEditor(ui, draft);
  await ui.visible(saved);
  assert.equal(await ui.probe(() => document.querySelector('.hqr-request-row[aria-current="true"]')
    ?.closest('li')?.dataset.hqMotionKey), draft.requestId);
}

async function observeVeto(ui, close, title, onConfirmation) {
  close.event = await ui.wait('native beforeunload', () => performance.getEntriesByName('studio-close-attempt')[0]?.detail);
  const toast = '.hq-toast[aria-label="' + title + '"] .hq-toast-description';
  await ui.visible(toast, 'Close HQ again when all drafts are ready.');
  close.confirmed = true;
  if (onConfirmation) await onConfirmation();
  await ui.shot('close-again');
}

async function editAndQuit(ui, report, draft) {
  await ui.click(field);
  await ui.probe(selector => {
    const box = document.querySelector(selector);
    if (box !== document.activeElement || box.labels[0].innerText !== 'What should change') throw Error('Wrong draft field');
    box.select();
    box.addEventListener('input', event => {
      if (event.isTrusted) performance.mark('studio-close-input');
    }, { once: true, passive: true });
  }, field);
  const close = report.close = { intent, first: 'pending', retry: 'none' };
  await ui.type(field, intent);
  // Observe after the product has installed its guard. Never cancel, synthesize
  // or dismiss an unload event, blur the editor or ask storage to flush.
  close.dirty = await ui.probe(selector => {
    const [input] = performance.getEntriesByName('studio-close-input');
    const box = document.querySelector(selector);
    if (!input || box !== document.activeElement) throw Error('Missing focused renderer input');
    window.addEventListener('beforeunload', event => {
      performance.mark('studio-close-attempt', { detail: {
        trusted: event.isTrusted, prevented: event.defaultPrevented,
        inputToCloseMs: performance.now() - input.startTime, origin: performance.timeOrigin,
      } });
    }, { once: true, passive: true });
    return box.closest('.hqr-panel').querySelector('.hqr-privacy .hq-status-label').innerText;
  }, field);
  assert.equal(close.dirty, 'Unsaved changes');
  await quitWhileDirty(ui, report, {
    title: 'This request has no unsaved edits', subject: 'Request', debounceMs: 400,
    async verifySaved() {
      const flushed = await snapshot(ui, report, 'afterVeto', draft);
      await editor(ui, flushed.value);
    },
  });
}

export async function quitWhileDirty(ui, report, { title, subject, debounceMs, onConfirmation, verifySaved }) {
  const { close } = report;
  // The board driver waits for exit. Capture the transient notice during that
  // wait, and finish both observations before considering a second Quit.
  const [quit, notice] = await Promise.allSettled([ui.stop(), observeVeto(ui, close, title, onConfirmation)]);
  if (quit.status === 'fulfilled') {
    close.first = 'exited';
    return;
  }
  close.first = quit.reason.message;
  // Electron may keep Browser.close itself pending when the renderer cancels
  // a quit. Either timeout requires independent proof of the same veto below.
  if (!['Timed out: graceful Electron exit', 'CDP timeout: Browser.close'].includes(close.first)) throw quit.reason;
  close.wait = close.first;
  if (notice.status === 'rejected') throw notice.reason;
  const { trusted, prevented, inputToCloseMs, origin } = close.event;
  assert.ok(trusted && prevented, 'A timeout alone cannot establish a renderer veto');
  assert.ok(inputToCloseMs >= 0 && inputToCloseMs < debounceMs, 'Missed the ' + subject + ' autosave debounce');
  assert.equal(origin, report.launches.at(-1).origin);
  assert.equal(await ui.probe(() => performance.timeOrigin), origin, 'Expected the original renderer to remain open');
  close.first = 'vetoed';
  await verifySaved();
  close.retry = 'requested';
  await ui.stop();
  close.retry = 'exited';
}

export function requireVeto(report) {
  assert.equal(report.close.first, 'vetoed', 'Direct exit measured persistence but did not prove the dirty-close guard');
  assert.equal(report.close.retry, 'exited');
}

export async function journey(context) {
  const { ui, report, step } = context;
  const { project, draft } = await prepareDraft(context);
  await step('Verify the saved, disconnected Request', async () => {
    await snapshot(ui, report, 'before', draft);
    await editor(ui, draft);
  });
  await step('Edit, quit immediately and follow a confirmed close-again instruction', () => editAndQuit(ui, report, draft));
  await step('Restart and verify the exact unsent edit on disk and in Requests', async () => {
    await launchInDesign(ui);
    const reopened = await snapshot(ui, report, 'reopened', draft);
    if (report.afterVeto) assert.deepEqual(reopened, report.afterVeto.requests[0]);
    const destination = await ui.wait('restored Design workspace', () => {
      if (document.querySelector('.hqd-request-page[data-mode="requests"]')) return 'requests';
      if (document.querySelector('.hqp-gallery, .hqp-project')) return 'projects';
    });
    if (destination === 'projects') {
      await detail(ui, project);
      const tools = '[data-hq-nav-id="group:tools"]';
      await ui.visible(tools);
      if (await ui.probe(sel => document.querySelector(sel).getAttribute('aria-expanded') === 'false', tools)) await ui.click(tools);
      await ui.click('.hq-nav-destination[data-hq-nav-id="section:requests"]');
    }
    await editor(ui, reopened.value);
    await ui.shot('reopened', { reveal: field });
    assert.deepEqual(await snapshot(ui, report, 'afterOpen', draft), reopened, 'Opening Requests must not rewrite the draft');
    report.close.persisted = true;
    await ui.stop();
  });
  await step('Require the veto and a successful second Quit', () => requireVeto(report));
}
