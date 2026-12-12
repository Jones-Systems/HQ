import assert from 'node:assert/strict';
import { card, center, drawRegion, fit, saved } from './board.mjs';
import { checkBoard, checkBox, checkProject, frameName, pixels, readSource, readWork } from './checks.mjs';
import { projectName } from './fixture.mjs';
import { detail, launchInDesign, setupBoard, visibleMark } from './journey.mjs';

const rename = '.hq-canvas-rename[data-rename-at] input[aria-label="Rename frame"]';
const strip = '.hq-canvas-selection-actions';
const visual = strip + ' .hq-canvas-screen-actions button[aria-haspopup="dialog"]';
const review = '.hqd-screen-review:not(.hqd-walkthrough)';
const editor = '.hqw-edit[aria-modal="true"] .hqw-edit-board';
const replacement = '.hqw-edit textarea[placeholder="Leave blank for fill only"]';
const midday = { x: 146, y: 376, width: 164, height: 67 };
const text = 'Pier 4';

// Check the edges as well as the center before the driver scrolls or clicks.
// A sibling underneath the target can still lose part of its own hit area.
async function hit({ ui, report }, selector, name) {
  await ui.settle();
  const result = await ui.probe(({ selector, name }) => {
    const label = el => el.getAttribute('aria-label') || el.innerText.replace(/\s+/gu, ' ').trim();
    const controls = [...document.querySelectorAll(selector)].filter(el => el.getClientRects().length
      && getComputedStyle(el).visibility === 'visible');
    const matches = controls.filter(el => label(el) === name);
    if (matches.length !== 1) return { name, count: matches.length };
    const [target] = matches;
    const box = target.getBoundingClientRect();
    const overlaps = controls.filter(el => {
      const other = el.getBoundingClientRect();
      return el !== target && other.left < box.right && other.right > box.left
        && other.top < box.bottom && other.bottom > box.top;
    }).map(label);
    const points = [5, box.width / 2, box.width - 5].flatMap(dx =>
      [5, box.height / 2, box.height - 5].map(dy => {
        const x = box.left + dx, y = box.top + dy;
        return { x, y, hit: target.contains(document.elementFromPoint(x, y)) };
      }));
    return { name, box: box.toJSON(), points, overlaps, disabled: target.matches(':disabled, [aria-disabled="true"]') };
  }, { selector, name });
  report.hits.push(result);
  assert(result.box && !result.disabled, 'Expected one enabled ' + name);
  assert.deepEqual(result.overlaps, [], 'Overlapping controls at ' + name);
  assert(result.box.width >= 24 && result.box.height >= 24 && result.points.every(p => p.hit),
    'Clipped or covered target ' + name);
  return result.box;
}

async function selection(ui, items) {
  const ids = await ui.probe(() => [...document.querySelectorAll('.hq-canvas [data-node-id][data-selected="true"]')]
    .map(el => el.dataset.nodeId));
  assert.deepEqual(ids.sort(), items.map(item => item.id).sort());
  for (const item of items) {
    if (item.ref) await ui.visible(card(item.id) + '[aria-pressed="true"]');
  }
}

async function clickFrame(ui, target) {
  const selector = card(target.id);
  await ui.tap(await center(ui, selector));
  await ui.visible(selector + '[aria-pressed="true"]');
  await selection(ui, [target]);
  // Pointer capture can leave focus on the application surface. Use the
  // board's reading order to reach the selected frame in that case.
  if (await ui.probe(() => document.activeElement?.matches('.hq-canvas'))) await tabTo(ui, selector);
  await ui.visible(selector + ':focus');
}

const arrangement = work => JSON.parse(work.board[0].value.text);

async function boardWrite(ui, before) {
  const work = await saved(ui, 2);
  assert.deepEqual({ ...work, board: before.board }, before, 'Only the arrangement may change');
  assert.equal(work.board.length, 1);
  const [doc] = work.board;
  assert.equal(doc.key, before.board[0].key);
  assert.equal(doc.value.format, before.board[0].value.format);
  assert.equal(doc.revision, before.board[0].revision + 1);
  return work;
}

async function caption(context, project, placed) {
  const { ui, report } = context;
  const [other, target] = placed;
  const version = project.versions[1];
  const selector = card(target.id);
  const before = await saved(ui, 2);
  assert.deepEqual(checkBoard(before, project), placed);
  report.placed = before.board[0];
  for (const key of ['flows', 'marks', 'requests', 'outbox', 'receipts']) assert.deepEqual(before[key], []);
  const { stage } = await fit(ui, project, placed, report, 'placed');
  await selection(ui, [target]);
  await clickFrame(ui, target);

  // Pan the selected card partly off the left edge. A centered Fit alone
  // would also pass if the editor followed its caption out of bounds.
  const start = await center(ui, selector);
  const dx = stage.x - (start.x - start.width / 2) - start.width / 4;
  await ui.press('Space', () => ui.drag(start, dx, 0, 'pan'));
  await ui.visible('.hq-canvas:not([data-gesture])');
  await ui.press('F2');
  await ui.visible(rename + ':focus');
  await ui.visible(selector + '[data-renaming="true"]');
  const input = await hit(context, rename, 'Rename frame');
  const bounds = await ui.probe(sel => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
    return { stage: rect('.hq-canvas'), frame: rect(sel), value: document.activeElement.value };
  }, selector);
  report.caption = { ...bounds, input, versionId: version.id };
  assert.equal(bounds.value, version.title + ' · ' + version.build);
  assert(bounds.frame.left < bounds.stage.left && bounds.frame.right > bounds.stage.left);
  assert(input.width >= 112 && input.height >= 28 && input.left >= bounds.stage.left
    && input.right <= bounds.stage.right && input.top >= bounds.stage.top && input.bottom <= bounds.stage.bottom);
  assert(Math.abs(input.left - bounds.stage.left - 4) <= 1, 'Caption must clamp to the left inset');
  await ui.shot('clamped-caption');
  await ui.type(rename, frameName, 'Enter');
  const renamed = selector + '[aria-label="' + frameName + '"]';
  await ui.visible(renamed + ':focus');
  const named = await boardWrite(ui, before);
  assert.deepEqual(checkBoard(named, project), [other, { ...target, label: frameName }]);
  const original = arrangement(before);
  assert.deepEqual(arrangement(named), { ...original,
    items: original.items.map(item => item.id === target.id ? { ...item, label: frameName } : item) });
  report.renamed = named.board[0];

  await ui.press('F2');
  await ui.visible(rename + ':focus');
  assert.equal(await ui.probe(() => document.activeElement.value), frameName);
  await ui.type(rename, 'Discard this title', 'Escape');
  await ui.visible(renamed + ':focus');
  await selection(ui, [target]);
  assert.deepEqual(await saved(ui, 2), named, 'Cancel must preserve every document and revision');
  return named;
}

async function groupPair(context, project, items, named) {
  const { ui, report, step } = context;
  const grouped = await step('Marquee both placements and click Group in the selection strip', async () => {
    const { cards } = await fit(ui, project, items, report, 'renamed');
    await ui.shot('renamed');
    const x = Math.min(...cards.map(c => c.x)) - 20;
    const y = Math.min(...cards.map(c => c.y)) - 20;
    const right = Math.max(...cards.map(c => c.x + c.width / 2));
    const bottom = Math.max(...cards.map(c => c.y + c.height / 2));
    assert(await ui.probe(({ x, y }) => document.elementFromPoint(x, y)?.matches('.hq-canvas'), { x, y }));
    await ui.drag({ x, y }, right - x, bottom - y, 'marquee');
    assert.deepEqual(await saved(ui, 2), named);
    await selection(ui, items);
    assert.equal(await ui.probe(sel => document.querySelectorAll(sel).length, visual), 0);
    await hit(context, strip + ' button', 'Group');
    await ui.shot('selection-group');
    await ui.click(strip + ' button', 'Group');
    await ui.visible('.hq-canvas-artboard[data-selected="true"]');
    const work = await boardWrite(ui, named);
    const board = arrangement(work);
    const [group] = board.artboards;
    assert(group?.id && group.locked === false);
    const original = arrangement(named);
    assert.deepEqual(board, { ...original, artboards: [group],
      items: original.items.map(item => ({ ...item, artboardId: group.id })) });
    const { x: left, y: top, width, height } = group.frame;
    for (const { frame } of items) {
      assert(left <= frame.x && top <= frame.y && left + width >= frame.x + frame.width
        && top + height >= frame.y + frame.height, 'Group must enclose both saved screens');
    }
    await selection(ui, [group]);
    report.grouped = work.board[0];
    return work;
  });

  const ungrouped = await step('Click Ungroup and check both original placements', async () => {
    await hit(context, strip + ' button', 'Ungroup');
    await ui.shot('selection-ungroup');
    await ui.click(strip + ' button', 'Ungroup');
    await ui.wait('artboard removed', () => !document.querySelector('.hq-canvas-artboard'));
    const work = await boardWrite(ui, grouped);
    await selection(ui, items);
    assert.deepEqual(work.board[0].value, named.board[0].value);
    report.ungrouped = work.board[0];
    return work;
  });

  return step('Undo Ungroup and Group one revision at a time', async () => {
    await ui.click('.hq-canvas-toolbar button', 'Undo');
    await ui.visible('.hq-canvas-artboard');
    const restored = await boardWrite(ui, ungrouped);
    assert.deepEqual(restored.board[0].value, grouped.board[0].value);
    await ui.click('.hq-canvas-toolbar button', 'Undo');
    await ui.wait('original pair restored', () => !document.querySelector('.hq-canvas-artboard'));
    const undone = await boardWrite(ui, restored);
    assert.deepEqual(undone.board[0].value, named.board[0].value);
    assert.deepEqual(checkBoard(undone, project), items);
    report.undos = [restored.board[0], undone.board[0]];
    await fit(ui, project, items, report, 'undone');
    await selection(ui, items);
    await ui.shot('undone');
    return undone;
  });
}

async function tabTo(ui, selector) {
  for (let tabs = 0; tabs <= 24; tabs++) {
    if (tabs) await ui.press('Tab');
    if (await ui.probe(sel => document.activeElement?.matches(sel), selector)) return tabs;
  }
  assert.fail('Could not reach ' + selector + ' by Tab');
}

async function checkEditor(ui, version, prior) {
  await ui.visible(editor + '[aria-disabled="false"]:focus');
  await ui.visible(review + '[inert] .hqa-review');
  await pixels(ui, editor + ' img', version);
  await pixels(ui, review + ' .hqa-image img', version);
  assert.deepEqual(await ui.probe(sel => [...document.querySelectorAll(sel + ' .hqa-source dd')]
    .map(el => el.textContent), review), [version.title, version.id, version.route, version.sourceRevision, version.digest]);
  assert.equal(await ui.probe(sel => document.querySelector(sel).value, replacement), prior);
  if (prior) await ui.visible('.hqw-edit-patch > span', prior);
  else await ui.visible(editor + '[data-selecting="true"]');
}

async function enterDirect(context, target, version, before, phase) {
  const { ui, report } = context;
  const selector = card(target.id) + '[aria-label="' + frameName + '"]';
  await clickFrame(ui, target);
  await ui.visible(visual, 'Visual edit');
  await hit(context, strip + ' button', 'Visual edit');
  await pixels(ui, selector + ' .hq-canvas-capture img', version);
  assert.deepEqual(await saved(ui, 2), before, 'Selecting one card must not edit the arrangement');
  report.tabs[phase] = await tabTo(ui, visual);
  await ui.visible(visual + ':focus', 'Visual edit');
  await selection(ui, [target]);
  assert.equal(await ui.probe(() => document.querySelectorAll('.hqd-screen-review, .hqw-edit').length), 0);
  await ui.shot(phase + '-visual-action');
  await ui.press('Enter');
  await checkEditor(ui, version, '');
  await ui.shot(phase + '-direct-editor');
}

async function backToCanvas(ui, target, work) {
  // The annotations panel handles Escape itself. Reach the outer dialog's
  // return control by keyboard before asking it to close.
  await ui.wait('keyboard focus in saved screen review', () => !document.querySelector('.hqw-edit')
    && !!document.activeElement?.closest('.hqd-screen-review:not([inert])'));
  await tabTo(ui, review + ' .hqd-review-return');
  await ui.visible(review + ' .hqd-review-return:focus', 'Back to canvas');
  await ui.press('Escape');
  await ui.wait('review closed', () => !document.querySelector('.hqd-screen-review, .hqw-edit'));
  await ui.visible(visual + ':focus', 'Visual edit');
  await selection(ui, [target]);
  await ui.visible(card(target.id) + '[aria-label="' + frameName + '"]');
  assert.deepEqual(await saved(ui, 2), work);
}

async function saveMockup(context, version, before) {
  const { ui, report } = context;
  const rect = await drawRegion(ui, editor, midday, 'visual-edit');
  assert(rect.width > 0 && rect.height > 0);
  await ui.visible('.hqw-edit-selection');
  await ui.press('Enter');
  await ui.type(replacement, text);
  await ui.visible('.hqw-edit-patch > span', text);
  await hit(context, '.hqw-edit .hq-dialog-actions button, .hqw-edit-toolbar button, .hq-toast-viewport button',
    'Save visual edit');
  await ui.shot('direct-mockup');
  assert.deepEqual(await readWork(ui), before, 'An unsaved mockup must stay in the editor');
  await ui.click('.hqw-edit .hq-dialog-actions button', 'Save visual edit');
  await ui.visible(review + ':not([inert]) .hqa-heading button', 'Edit mockup');
  await ui.visible(review + ' .hqa-heading [role="status"]', 'Saved on this device');
  await visibleMark(ui, 'Visual edit · ' + text);
  const work = await readWork(ui);
  assert.deepEqual({ ...work, marks: [] }, before, 'Save must change only the annotation document');
  const mark = checkBox(work, version);
  assert.equal(work.marks[0].revision, 1);
  assert.deepEqual(mark.anchor.target.rect, rect);
  const area = `x ${rect.x}, y ${rect.y}, ${rect.width} × ${rect.height}`;
  assert.deepEqual(mark.note.split('\n'), [
    'Visual edit · local mockup · document CSS px',
    'Source ' + area, 'Proposed ' + area,
    'Fill #25354A · radius 0px', 'Replacement ' + JSON.stringify(text),
    'Type system-ui · 18px / 1.2 · weight 600 · center · middle · #FFFFFF',
    'Version ' + version.id,
  ]);
  report.comment = { rect, mark };
  report.saved = work;
  await ui.shot('direct-saved', { reveal: '.hqa-image' });
  return work;
}

export async function directJourney(context) {
  const { ui, report, step } = context;
  const { fixture, project, original, placed } = await setupBoard(context);
  const version = project.versions[1];
  report.hits = [];
  report.tabs = {};
  const named = await step('Pan past the board edge, rename with F2 once and cancel a second edit',
    () => caption(context, project, placed));
  const items = checkBoard(named, project);
  const target = items[1];
  const undone = await groupPair(context, project, items, named);
  await step('Plain click Crossings and open Visual edit with Tab and Enter',
    () => enterDirect(context, target, version, undone, 'first'));
  const work = await step('Save one mockup on the exact capture and Escape back to Canvas', async () => {
    const work = await saveMockup(context, version, undone);
    await backToCanvas(ui, target, work);
    await ui.shot('direct-return');
    return work;
  });

  await step('Restart and verify the saved version, selection, caption and unchanged pixels', async () => {
    await ui.click('button[aria-label="Change project (' + projectName + ')"]');
    await detail(ui, project);
    assert.deepEqual(await readWork(ui), work);
    await ui.stop();
    await launchInDesign(ui);
    await detail(ui, project);
    await ui.visible('.hqp-project [data-view="' + version.viewId + '"] button[data-version="' + version.id
      + '"][aria-pressed="true"]');
    assert.deepEqual(await readSource(ui, fixture), project);
    const reopened = await readWork(ui);
    assert.deepEqual(reopened, work, 'Every document and revision must survive restart');
    assert.deepEqual(await checkProject(ui, reopened, project), original);
    assert.deepEqual(checkBoard(reopened, project), items);
    assert.deepEqual(checkBox(reopened, version), report.comment.mark);
    await ui.click('.hqp-head-actions button', 'Open canvas');
    await ui.visible('.hq-canvas-status[data-status="saved"]');
    await ui.visible(card(target.id) + '[aria-label="' + frameName + '"][data-selected="true"]');
    await selection(ui, [target]);
    await fit(ui, project, items, report, 'reopened');
    await ui.shot('direct-reopened-board');
  });

  await step('Dismiss a fresh mockup and reopen saved mark A without writing', async () => {
    await enterDirect(context, target, version, work, 'reopened');
    await ui.press('Escape');
    await ui.visible(review + ':not([inert]) .hqd-review-return:focus', 'Back to canvas');
    await visibleMark(ui, 'Visual edit · ' + text);
    await ui.click(review + ' .hqa-list button[aria-label="Select annotation A"]');
    await ui.click(review + ' .hqa-heading button', 'Edit mockup');
    await checkEditor(ui, version, text);
    await ui.shot('direct-reopened-mark');
    await ui.press('Escape');
    await backToCanvas(ui, target, work);
    await ui.stop();
  });
}
