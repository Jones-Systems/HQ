import assert from 'node:assert/strict';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { card, fit, saved } from '../studio-board/board.mjs';
import { checkBoard, flowName, pixels, readWork } from '../studio-board/checks.mjs';
import { viewport } from '../studio-board/fixture.mjs';
import { artwork, defaultArea } from './artwork.mjs';

const editor = '.hqd-flow-editor';
const nameInput = editor + ' input[placeholder="Name this flow"]';
const links = editor + ' .hqd-flow-links[aria-label="Screen links"]';
const bounds = links + ' .hqd-flow-links__bounds input[type="number"]';
const footer = editor + ' .hq-dialog-actions button';
const steps = editor + ' .hqd-flow-steps';
const stepActions = steps + ' .hqd-flow-steps__actions button';
const drawing = step => editor + ' [data-flow-drawing="' + step + '"] img';
const screen = (id, version) => ({
  id, versionId: version.id, title: version.title, route: version.route,
  state: 'default', viewport, captureDigest: version.digest,
});

async function order(ui, screens, start) {
  const rows = await ui.probe(sel => [...document.querySelectorAll(sel)].map(row => ({
    id: row.dataset.flowStep, title: row.querySelector('span:nth-child(2)').firstChild.textContent,
    pin: row.title.split(' · ').slice(-2), start: row.querySelector('b')?.textContent ?? null,
  })), steps + ' [data-flow-step]');
  assert.deepEqual(rows, screens.map(s => ({
    id: s.id, title: s.title, pin: [s.versionId, s.route], start: s.id === start ? 'Start' : null,
  })));
}

export async function selectPair(ui, project, items, report) {
  const { cards } = await fit(ui, project, items, report, 'placed');
  const x = Math.min(...cards.map(c => c.x)) - 20;
  const y = Math.min(...cards.map(c => c.y)) - 20;
  const right = Math.max(...cards.map(c => c.x + c.width / 2));
  const bottom = Math.max(...cards.map(c => c.y + c.height / 2));
  await ui.drag({ x, y }, right - x, bottom - y, 'marquee');
  for (const item of items) await ui.visible(card(item.id) + '[data-selected="true"]');
  const before = await saved(ui, 2);
  assert.deepEqual(checkBoard(before, project), items);
  for (const group of ['flows', 'marks', 'requests', 'outbox', 'receipts']) assert.deepEqual(before[group], [], group);
  assert.deepEqual(JSON.parse(before.board[0].value.text).connections ?? [], []);
  await ui.shot('selected-pair');
  return before;
}

// The fixture's action nearly fills its button. Even a single overlapping
// letter can hide the start of “Review sailing” at 760 px.
async function checkLinkLetter(ui) {
  const badge = await ui.probe(sel => {
    const source = document.querySelector(sel);
    const link = source.querySelector('.hqd-flow-drawing__link[data-selected="true"]');
    const letter = link.querySelector('b');
    return { source: source.getBoundingClientRect().toJSON(), link: link.getBoundingClientRect().toJSON(),
      letter: letter.getBoundingClientRect().toJSON(), text: letter.innerText };
  }, editor + ' [data-flow-drawing]');
  const { source, link, letter, text } = badge;
  assert.equal(text, 'A');
  assert(letter.width > 0 && letter.height > 0 && link.width > 0 && link.height > 0);
  assert(letter.left >= source.left - 0.5 && letter.right <= source.right + 0.5
    && letter.top >= source.top - 0.5 && letter.bottom <= source.bottom + 0.5,
    'The link letter must fit inside the capture');
  assert(letter.bottom <= link.top + 0.5 || letter.top >= link.bottom - 0.5,
    'The link letter must leave the illustrated button readable');
}

async function readLink(ui) {
  return ui.probe(({ links, bounds }) => {
    const panel = document.querySelector(links);
    const controls = Object.fromEntries([...panel.querySelectorAll('select')].map(s => [s.labels[0].textContent, s.value]));
    const rect = Object.fromEntries([...document.querySelectorAll(bounds)]
      .map(input => [input.labels[0].textContent.toLowerCase(), input.valueAsNumber]));
    return { id: controls['Selected link'], destination: controls.Destination, rect,
      label: panel.querySelector('input:not([type="number"])').value };
  }, { links, bounds });
}

async function addLink(ui, from, to, label) {
  await ui.click(links + ' button', 'Add link');
  const selector = links + ' input:not([type="number"])';
  await ui.visible(selector);
  await ui.settle();
  const initial = await readLink(ui);
  const { id, rect } = initial;
  assert(id && initial.destination === 'screen:' + to.id, 'Link must point to the other step');
  assert(rect.width > 0 && rect.height > 0 && rect.x >= 0 && rect.y >= 0
    && rect.x + rect.width <= viewport.w && rect.y + rect.height <= viewport.h);
  assert.deepEqual(rect, defaultArea, 'Add link must create the first default area on ' + from.title);
  assert.equal(initial.label, 'Link A');
  const field = await ui.probe(findInPage, { selector, act: true });
  assert(field.count === 1 && field.hit && !field.disabled, 'Expected an editable link name');
  await ui.tap(field, 3);
  await ui.type(selector, label);
  for (const [key, value] of Object.entries(artwork)) {
    const input = await ui.probe(({ bounds, key }) => {
      const matches = [...document.querySelectorAll(bounds)].filter(el => el.labels[0].textContent.toLowerCase() === key);
      if (matches.length !== 1 || !matches[0].id) throw Error('Expected one link field for ' + key);
      return bounds + '#' + CSS.escape(matches[0].id);
    }, { bounds, key });
    await ui.click(input);
    // Number inputs support select() but do not expose selectionStart to ui.type.
    await ui.probe(sel => {
      const el = document.querySelector(sel);
      if (el !== document.activeElement || el.readOnly) throw Error('Expected editable link bounds');
      el.select();
    }, input);
    for (const digit of String(value)) await ui.press(digit);
  }
  await ui.press('Tab');
  assert.deepEqual(await readLink(ui), { ...initial, label, rect: artwork });
  await checkLinkLetter(ui);
  return { id, label, screenId: from.id, rect: artwork,
    transition: { target: { kind: 'screen', screenId: to.id }, animation: 'instant', durationMs: 0 } };
}

async function save(ui, label, before) {
  assert.deepEqual(await readWork(ui), before, 'A draft must not write any document');
  await ui.click(footer, label);
  await ui.wait(label + ' completed', selector => !document.querySelector(selector), editor);
  const work = await readWork(ui);
  assert.deepEqual({ ...work, flows: before.flows }, before, 'Only the flow should change');
  assert.equal(work.flows.length, 1);
  return work;
}

export async function createFlow(ui, project, before) {
  const [harbor, crossings] = project.versions;
  const a = screen('step-1', harbor), b = screen('step-2', crossings);
  await ui.click('.hq-canvas-selection-actions button[aria-keyshortcuts="Shift+F"]');
  await ui.visible(editor + ' h2', 'New flow');
  await order(ui, [a, b], a.id);
  await pixels(ui, drawing(a.id), harbor);
  await ui.click(nameInput);
  await ui.type(nameInput, flowName);

  // Add link targets the following screen. Reordering must keep the first
  // destination by identity, even when it now precedes its source.
  const outward = await addLink(ui, a, b, 'See crossings');
  await ui.click(editor + ' [data-flow-step="step-2"]');
  await pixels(ui, drawing(b.id), crossings);
  await ui.click(stepActions, 'Earlier');
  await order(ui, [b, a], a.id);
  const controls = await ui.probe(sel => {
    const pane = document.querySelector(sel);
    const actions = [...pane.querySelectorAll('.hqd-flow-steps__actions button')];
    return actions.map(button => {
      const { left, top, width, height } = button.getBoundingClientRect();
      const label = button.textContent.trim();
      const fits = button.scrollWidth <= button.clientWidth + 1 && pane.scrollWidth <= pane.clientWidth + 1;
      const clear = [0.2, 0.5, 0.8].every(p => button.contains(document.elementFromPoint(left + p * width, top + height / 2)));
      return { label, fits, clear };
    });
  }, steps);
  assert.deepEqual(controls, ['Earlier', 'Later', 'Set as start', 'Remove screen'].map(label => ({ label, fits: true, clear: true })));
  await ui.shot('step-actions');
  await ui.click(stepActions, 'Set as start');
  await order(ui, [b, a], b.id);
  const back = await addLink(ui, b, a, 'Visit Harbor');
  assert.notEqual(outward.id, back.id);
  await ui.shot('named-and-linked');

  const work = await save(ui, 'Create flow', before);
  const [doc] = work.flows;
  const { id } = doc.value;
  assert.match(id, /^flow-[a-f0-9-]{36}$/);
  assert.equal(doc.key, 'design/flows/design/flows/' + id);
  assert.equal(doc.revision, 1);
  assert.deepEqual(doc.value, {
    schema: 'hq.design.flow/v1', id, projectId: project.projectId, title: flowName, platform: 'web',
    start: b.id, screens: [b, a], routes: [a, b].map(s => ({ route: s.route, states: ['default'] })),
    hotspots: [outward, back],
  });
  await ui.visible('.hq-canvas-flow-chip[aria-label^="' + flowName + ', 2 of 2 screens placed."]');
  for (const link of doc.value.hotspots) {
    await ui.visible('.hq-canvas g[data-link-scope="flow"][data-link-id="' + id + ':' + link.id + '"] .hq-canvas-link-line');
  }
  return work;
}

async function openEditor(ui, flow) {
  await ui.visible('.hqd-flow-library__bar .hqd-flows__title', flow.title);
  await ui.click('.hqd-flow-library__authoring button', 'Edit flow');
  await ui.visible(editor + ' h2', 'Edit flow');
  await order(ui, flow.screens, flow.start);
}

// Measure both actions and the active notification in one frame. Polling for
// an uncovered button could falsely pass once the confirmation expires.
async function checkFooter(ui, report, phase) {
  const title = 'Saved “' + flowName + '” in Flows';
  const result = await ui.probe(({ footer, title }) => {
    const visible = el => el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    const notices = [...document.querySelectorAll('.hq-toast-viewport .hq-toast-slot:not([aria-hidden="true"]) .hq-toast')]
      .filter(visible).map(el => ({
        title: el.getAttribute('aria-label'), tone: el.dataset.tone, box: el.getBoundingClientRect().toJSON(),
      }));
    const confirmation = notices.find(n => n.tone === 'success' && n.title === title);
    const actions = [...document.querySelectorAll(footer)].filter(visible);
    const targets = ['Save changes', 'Cancel'].map(name => {
      const matches = actions.filter(el => el.textContent.trim() === name);
      if (matches.length !== 1) return { name, count: matches.length };
      const [el] = matches;
      const box = el.getBoundingClientRect();
      const points = [5, box.width / 2, box.width - 5].flatMap(dx =>
        [5, box.height / 2, box.height - 5].map(dy => {
          const x = box.left + dx, y = box.top + dy;
          return { x, y, hit: el.contains(document.elementFromPoint(x, y)) };
        }));
      const covered = notices.some(({ box: n }) => n.left < box.right && n.right > box.left
        && n.top < box.bottom && n.bottom > box.top);
      return { name, box: box.toJSON(), disabled: el.matches(':disabled, [aria-disabled="true"]'), covered, points };
    });
    return { confirmation: confirmation ?? null, targets };
  }, { footer, title });
  report.footer[phase] = result;
  if (phase === 'afterCreate') {
    const box = result.confirmation?.box;
    assert(box && box.width > 0 && box.height > 0 && box.left >= 0 && box.top >= 0
      && box.right <= report.size.width && box.bottom <= report.size.height, 'Expected the live ' + title + ' confirmation');
  }
  for (const target of result.targets) {
    assert(target.box && target.box.width >= 24 && target.box.height >= 24 && !target.disabled && !target.covered
      && target.points.every(point => point.hit), 'Missing, disabled, clipped or covered ' + target.name);
  }
  return result.targets.find(target => target.name === 'Cancel').box;
}

export async function cancelReorder({ ui, report }, before) {
  const flow = before.flows[0].value;
  await openEditor(ui, flow);
  await ui.click(stepActions, 'Later');
  await order(ui, [flow.screens[1], flow.screens[0]], flow.start);
  await ui.shot('edit-with-confirmation');
  const cancel = await checkFooter(ui, report, 'afterCreate');
  await ui.tap({ x: cancel.left + cancel.width / 2, y: cancel.top + cancel.height / 2 });
  await ui.visible(editor + ' .hq-dialog-actions [role="alert"]', 'Discard your changes?');
  await ui.click(footer, 'Discard changes');
  await ui.wait('discarded temporary edit', sel => !document.querySelector(sel), editor);
  assert.deepEqual(await readWork(ui), before, 'Cancelling the reorder must preserve all documents and revisions');
}

export async function replaceVersion({ ui, report }, project, before) {
  const [doc] = before.flows;
  const flow = doc.value;
  const [, old, next] = project.versions;
  const screens = [{ ...flow.screens[0], versionId: next.id, captureDigest: next.digest }, flow.screens[1]];
  await openEditor(ui, flow);
  await pixels(ui, drawing(flow.start), old);
  const replace = steps + ' .hqd-flow-steps__replace';
  await ui.click(replace + ' button', 'Replace version');
  const selector = replace + ' select';
  await ui.visible(selector + ':focus');
  const picker = await ui.probe(findInPage, { selector, act: true });
  assert(picker.count === 1 && picker.hit && !picker.disabled, 'Expected an accessible replacement picker');
  // Use the rendered native select's input/change contract, as in studio-media.
  await ui.probe(({ selector, old, next }) => {
    const select = document.querySelector(selector);
    const option = [...select.options].find(item => item.value === next);
    if (select !== document.activeElement || select.value !== old || select.matches(':disabled')
      || !option || option.matches(':disabled') || option.hidden || !option.label.startsWith('v2 · Revised timetable · ')) {
      throw Error('Expected the original pin and its enabled revised timetable');
    }
    select.value = option.value;
    select.dispatchEvent(new Event('input', { bubbles: true }));
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, { selector, old: old.id, next: next.id });
  await ui.visible(replace + ' [role=status]', 'Step 1 · v2 · Revised timetable');
  await ui.press('Tab');
  await ui.visible(replace + ' details:not([open]) summary:focus', 'Version ID');
  await ui.press('Enter');
  await ui.visible(replace + ' details[open] code', next.id);
  // Read wrapped lines without a click or a screenshot helper centering the element.
  await ui.wait('Focused disclosure and every version ID line visible together', selector => {
    const details = document.querySelector(selector);
    const summary = details?.querySelector('summary:focus');
    const code = details?.querySelector('code');
    if (!summary || !code) return false;
    const range = document.createRange();
    range.selectNodeContents(code);
    const lines = [...range.getClientRects()];
    const clear = (el, box) => box.width > 0 && box.height > 0 &&
      [box.left + 1, box.right - 1].every(x => [box.top + 1, box.bottom - 1].every(y =>
        el.contains(document.elementFromPoint(x, y))));
    return clear(summary, summary.getBoundingClientRect()) && lines.length > 0 && lines.every(box => clear(code, box));
  }, replace + ' details[open]');
  await ui.shot('replacement-version-id');
  await ui.press('Enter');
  await ui.visible(replace + ' details:not([open]) summary:focus', 'Version ID');
  await order(ui, screens, flow.start);
  await pixels(ui, drawing(flow.start), next);
  await checkLinkLetter(ui);
  await ui.shot('replacement-draft', { reveal: selector });
  await checkFooter(ui, report, 'replacement');
  const work = await save(ui, 'Save changes', before);
  const [changed] = work.flows;
  assert.equal(changed.key, doc.key);
  assert.equal(changed.revision, doc.revision + 1);
  assert.deepEqual(changed.value, { ...flow, screens }, 'Only the Crossings version and capture digest may change');
  return work;
}
