import assert from 'node:assert/strict';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { card, fit, saved } from '../studio-board/board.mjs';
import { checkBoard, flowName, pixels, readWork } from '../studio-board/checks.mjs';
import { viewport } from '../studio-board/fixture.mjs';

const editor = '.hqd-flow-editor';
const nameInput = editor + ' input[placeholder="Name this flow"]';
const drawing = step => editor + ' [data-flow-drawing="' + step + '"] img';
const screen = (id, version) => ({
  id, versionId: version.id, title: version.title, route: version.route,
  state: 'default', viewport, captureDigest: version.digest,
});

async function order(ui, screens, start) {
  const rows = await ui.probe(() => [...document.querySelectorAll('.hqd-flow-steps [data-flow-step]')].map(row => ({
    id: row.dataset.flowStep, title: row.querySelector('span:nth-child(2)').firstChild.textContent,
    pin: row.title.split(' · ').slice(-2), start: row.querySelector('b')?.textContent ?? null,
  })));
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

async function addLink(ui, from, to, label) {
  await ui.click('.hqd-flow-links button', 'Add link');
  const selector = '.hqd-flow-links input:not([type="number"])';
  await ui.visible(selector);
  await ui.settle();
  const field = await ui.probe(findInPage, { selector, act: true });
  assert(field.count === 1 && field.hit && !field.disabled, 'Expected an editable link name');
  await ui.tap(field, 3);
  await ui.type(selector, label);
  const { id, destination, rect } = await ui.probe(() => {
    const panel = document.querySelector('.hqd-flow-links');
    const controls = Object.fromEntries([...panel.querySelectorAll('select')].map(s => [s.labels[0].textContent, s.value]));
    const rect = Object.fromEntries([...panel.querySelectorAll('input[type=number]')]
      .map(input => [input.labels[0].textContent.toLowerCase(), input.valueAsNumber]));
    return { id: controls['Selected link'], destination: controls.Destination, rect };
  });
  assert(id && destination === 'screen:' + to.id, 'Link must point to the other step');
  assert(rect.width > 0 && rect.height > 0 && rect.x >= 0 && rect.y >= 0
    && rect.x + rect.width <= viewport.w && rect.y + rect.height <= viewport.h);
  return { id, label, screenId: from.id, rect,
    transition: { target: { kind: 'screen', screenId: to.id }, animation: 'instant', durationMs: 0 } };
}

async function save(ui, label, before) {
  assert.deepEqual(await readWork(ui), before, 'A draft must not write any document');
  await ui.click(editor + ' .hq-dialog-actions button', label);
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
  await ui.click('.hqd-flow-steps__actions button', 'Earlier');
  await order(ui, [b, a], a.id);
  const controls = await ui.probe(() => {
    const pane = document.querySelector('.hqd-flow-steps');
    const actions = [...pane.querySelectorAll('.hqd-flow-steps__actions button')];
    return actions.map(button => {
      const { left, top, width, height } = button.getBoundingClientRect();
      const label = button.textContent.trim();
      const fits = button.scrollWidth <= button.clientWidth + 1 && pane.scrollWidth <= pane.clientWidth + 1;
      const clear = [0.2, 0.5, 0.8].every(p => button.contains(document.elementFromPoint(left + p * width, top + height / 2)));
      return { label, fits, clear };
    });
  });
  assert.deepEqual(controls, ['Earlier', 'Later', 'Set as start', 'Remove screen'].map(label => ({ label, fits: true, clear: true })));
  await ui.shot('step-actions');
  await ui.click('.hqd-flow-steps__actions button', 'Set as start');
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

export async function replaceVersion(ui, project, before) {
  const [doc] = before.flows;
  const flow = doc.value;
  const [, old, next] = project.versions;
  const screens = [{ ...flow.screens[0], versionId: next.id, captureDigest: next.digest }, flow.screens[1]];
  await ui.click('.hqd-flow-library__authoring button', 'Edit flow');
  await ui.visible(editor + ' h2', 'Edit flow');
  await order(ui, flow.screens, flow.start);
  await pixels(ui, drawing(flow.start), old);
  await ui.click('.hqd-flow-steps__replace button', 'Replace version');
  const selector = '.hqd-flow-steps__replace select';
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
  await ui.visible('.hqd-flow-steps__replace [role=status]', 'Step 1 · v2 · Revised timetable · ' + next.id);
  await order(ui, screens, flow.start);
  await pixels(ui, drawing(flow.start), next);
  await ui.shot('replacement-draft', { reveal: selector });
  const work = await save(ui, 'Save changes', before);
  const [changed] = work.flows;
  assert.equal(changed.key, doc.key);
  assert.equal(changed.revision, doc.revision + 1);
  assert.deepEqual(changed.value, { ...flow, screens }, 'Only the Crossings version and capture digest may change');
  return work;
}
