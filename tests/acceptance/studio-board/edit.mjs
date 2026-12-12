import assert from 'node:assert/strict';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { card, center, fit, saved } from './board.mjs';
import { checkBoard, checkFlow, checkProject, flowName, pixels, readSource, readWork } from './checks.mjs';
import { projectName, viewport } from './fixture.mjs';
import { detail, gallery, launchInDesign, openSavedCanvas, playback, player, saveFlow, setupBoard } from './journey.mjs';

// Harbor artwork in original capture pixels. Moving off the sun lets the old
// target serve as a negative control for the new “See crossings” button.
const sun = { x: 216, y: 88, width: 104, height: 104 };
const crossings = { x: 22, y: 579, width: 346, height: 59 };
const dialog = '.hq-canvas-hotspot';
const frame = player + ' [data-stage] [data-screen="step-1"]';

async function groupAndUndo({ ui, report, step }, project, items) {
  const before = await step('Box-select both saved versions', async () => {
    const { cards } = await fit(ui, project, items, report, 'placed');
    const x = Math.min(...cards.map(c => c.x)) - 20;
    const y = Math.min(...cards.map(c => c.y)) - 20;
    const right = Math.max(...cards.map(c => c.x + c.width / 2));
    const bottom = Math.max(...cards.map(c => c.y + c.height / 2));
    await ui.drag({ x, y }, right - x, bottom - y, 'marquee');
    for (const item of items) await ui.visible(card(item.id) + '[data-selected="true"]');
    const work = await saved(ui, 2);
    assert.deepEqual(checkBoard(work, project), items);
    assert.deepEqual(JSON.parse(work.board[0].value.text).connections ?? [], []);
    assert.deepEqual(work.flows, []);
    await ui.shot('two-selected');
    return work;
  });
  report.grouped = await step('Group the pair in one saved artboard', async () => {
    const toolbar = '.hq-canvas-toolbar button';
    if ((await ui.probe(findInPage, { selector: toolbar, text: 'Align and distribute' })).count) {
      await ui.click(toolbar, 'Align and distribute');
    }
    await ui.click('.hq-inspector-actions button', 'Group in artboard');
    await ui.visible('.hq-canvas-artboard[data-selected="true"]');
    const work = await saved(ui, 2);
    assert.deepEqual({ ...work, board: before.board }, before);
    assert.equal(work.board.length, 1);
    const [doc] = work.board;
    assert.equal(doc.key, before.board[0].key);
    assert.equal(doc.revision, before.board[0].revision + 1);
    const grouped = JSON.parse(doc.value.text);
    const original = JSON.parse(before.board[0].value.text);
    assert.equal(grouped.artboards.length, 1);
    const [group] = grouped.artboards;
    assert(group.id && !group.locked);
    const { x, y, width, height } = group.frame;
    for (const { frame } of items) {
      assert(x <= frame.x && y <= frame.y && x + width >= frame.x + frame.width && y + height >= frame.y + frame.height,
        'The artboard must contain both selected frames');
    }
    await ui.visible('.hq-canvas-artboard[data-node-id="' + group.id + '"][data-selected="true"]');
    assert.deepEqual(grouped, { ...original, artboards: [group],
      items: original.items.map(item => ({ ...item, artboardId: group.id })) });
    await ui.shot('grouped');
    return doc;
  });
  return step('Undo restores the exact ungrouped board', async () => {
    await ui.click('.hq-canvas-toolbar button', 'Undo');
    await ui.wait('group removed', () => !document.querySelector('.hq-canvas-artboard'));
    const work = await saved(ui, 2);
    assert.deepEqual(checkBoard(work, project), items);
    assert.deepEqual(work.board[0].value, before.board[0].value);
    assert.equal(work.board[0].revision, report.grouped.revision + 1);
    assert.deepEqual({ ...work, board: before.board }, before);
    await fit(ui, project, items, report, 'undone');
    await ui.shot('undone');
    return work;
  });
}

async function selectSource(ui, source) {
  const selector = card(source.id);
  await ui.tap(await center(ui, selector));
  await ui.visible(selector + '[data-selected="true"]');
}

async function backToCanvas(ui) {
  await ui.click('.hqd-walkthrough button', 'Back to canvas');
  await ui.wait('walkthrough closed', () => !document.querySelector('.hqd-walkthrough'));
  await ui.visible('.hq-canvas-flow-chip[aria-label^="' + flowName + ', 2 of 2 screens placed."]');
  await ui.settle();
}

async function editorRect(ui) {
  return ui.probe(() => Object.fromEntries([...document.querySelectorAll('.hq-canvas-hotspot-controls fieldset label')]
    .map(label => [label.innerText.trim().toLowerCase(), label.control.valueAsNumber])));
}

async function draw(ui, surface, area) {
  await ui.probe(findInPage, { selector: surface, act: true });
  await ui.settle();
  const stroke = await ui.wait('both corners on the fitted capture', ({ surface, area, w, h }) => {
    const plane = document.querySelector(surface);
    const box = plane.getBoundingClientRect();
    const point = (u, v) => {
      const x = Math.round(box.left + u * box.width / w);
      const y = Math.round(box.top + v * box.height / h);
      return plane.contains(document.elementFromPoint(x, y)) && {
        x, y, px: Math.round((x - box.left) * w / box.width), py: Math.round((y - box.top) * h / box.height),
      };
    };
    const start = point(area.x, area.y);
    const end = point(area.x + area.width, area.y + area.height);
    return start && end && { start, end };
  }, { surface, area, ...viewport });
  const { start, end } = stroke;
  await ui.drag(start, end.x - start.x, end.y - start.y, 'hotspot');
  await ui.visible('.hq-canvas-hotspot-controls fieldset:enabled');
  const rect = { x: start.px, y: start.py, width: end.px - start.px, height: end.py - start.py };
  assert.deepEqual(await editorRect(ui), rect, 'Editor must map the stroke to source pixels');
  return rect;
}

async function visibleLink(ui, flow) {
  const [link] = flow.hotspots;
  const key = '[data-link-scope="flow"][data-link-id="' + flow.id + ':' + link.id + '"]';
  await ui.visible('.hq-canvas g' + key + ' .hq-canvas-link-line');
  await ui.settle();
  assert.equal(await ui.probe(sel => document.querySelector(sel)?.getAttribute('aria-label'), '.hq-canvas button' + key),
    flow.title + ' · ' + link.label);
  assert.equal(await ui.probe(() => document.querySelectorAll('.hq-canvas [data-link-scope="board"]').length), 0);
}

async function writeHotspot(ui, project, items, before, area) {
  const [doc] = before.flows;
  const [previous] = doc.value.hotspots;
  const [source, target] = project.versions;
  // Linking the same pair again opens the existing saved hotspot for editing.
  await selectSource(ui, items[0]);
  await ui.click('.hq-canvas-selection-actions button', 'Link from here');
  await ui.visible('.hq-canvas[data-connect="linking"]');
  await ui.tap(await center(ui, card(items[1].id)));
  await ui.visible(dialog + ' h2', previous ? 'Edit hotspot' : 'Set hotspot');
  await ui.visible(dialog + ' .hq-dialog-description', source.title + ' → ' + target.title + ' · ' + flowName);
  const surface = dialog + ' [data-hotspot-surface="' + source.id + '"]';
  await pixels(ui, surface + ' img', source);
  if (previous) assert.deepEqual(await editorRect(ui), previous.rect);
  const rect = await draw(ui, surface, area);
  await ui.shot(previous ? 'adjust-area' : 'draw-area');
  assert.deepEqual(await readWork(ui), before, 'Drawing must leave the saved flow untouched until Save');
  await ui.click(dialog + ' button', previous ? 'Save hotspot' : 'Save link');
  await ui.wait('hotspot saved and editor closed', () => !document.querySelector('.hq-canvas-hotspot'));
  const work = await readWork(ui);
  assert.deepEqual({ ...work, flows: before.flows }, before, 'Hotspots must change only the flow');
  checkFlow(work, project, doc.value.id);
  const [updated] = work.flows;
  assert.equal(updated.revision, doc.revision + 1);
  const id = previous?.id ?? updated.value.hotspots[0]?.id;
  assert(id);
  assert.deepEqual(updated.value, { ...doc.value, hotspots: [{
    id, screenId: 'step-1', label: 'To ' + target.title, rect,
    transition: { target: { kind: 'screen', screenId: 'step-2' }, animation: 'push', durationMs: 240 },
  }] });
  await visibleLink(ui, updated.value);
  return work;
}

async function playerPoint(ui, link, area, inside) {
  // Revealing links can resize the player. Measure the image anew for each tap.
  await ui.probe(findInPage, { selector: frame + ' img', act: true });
  await ui.settle();
  return ui.wait('uncovered ' + (inside ? 'button' : 'old target'), ({ frame, link, area, inside, w, h }) => {
    const screen = document.querySelector(frame);
    const image = screen.querySelector('img').getBoundingClientRect();
    const button = screen.querySelector('button[data-edge-id][data-from="step-1"][data-to="screen:step-2"][data-resolution="ok"]');
    if (button?.dataset.edgeId !== link.id) return false;
    const box = button.getBoundingClientRect();
    const sx = image.width / w, sy = image.height / h;
    const { rect } = link;
    if (Math.abs(box.left - image.left - rect.x * sx) > 1 || Math.abs(box.width - rect.width * sx) > 1
      || Math.abs(box.top - image.top - rect.y * sy) > 1 || Math.abs(box.height - rect.height * sy) > 1) return false;
    const x = Math.round(image.left + (area.x + area.width / 2) * sx);
    const y = Math.round(image.top + (area.y + area.height / 2) * sy);
    const hit = document.elementFromPoint(x, y);
    return (inside ? button.contains(hit) : hit === screen) && { x, y, width: image.width, height: image.height };
  }, { frame, link, area, inside, ...viewport });
}

async function playLink(ui, project, items, flow, phase) {
  await selectSource(ui, items[0]);
  await ui.click('.hq-canvas-screen-actions button', 'Play from here');
  await ui.visible('.hqd-walkthrough strong', flowName);
  await playback(ui, project, 1, flow.id);
  const [link] = flow.hotspots;
  const history = () => ui.probe(sel => [...document.querySelectorAll(sel + ' [data-step-outcome]')]
    .map(step => step.dataset.stepOutcome), player);
  await ui.visible(player + ' [data-stage][data-hotspots="off"]');
  const outside = await playerPoint(ui, link, sun, false);
  await ui.tap(outside);
  const miss = await ui.wait('recorded miss on Harbor', sel =>
    document.querySelector(sel + '[data-current="step-1"] [data-player-miss]')?.textContent, player);
  await ui.visible(player + ' [data-stage][data-hotspots="on"]');
  assert.deepEqual(await history(), ['entered']);
  await ui.shot(phase + '-miss', { reveal: frame + ' img' });
  const inside = await playerPoint(ui, link, crossings, true);
  await ui.tap(inside);
  await playback(ui, project, 2, flow.id);
  const outcomes = await history();
  assert.deepEqual(outcomes, ['entered', 'navigated']);
  await ui.shot(phase + '-crossings', { reveal: player + ' [data-stage]' });
  await backToCanvas(ui);
  return { outside, miss, inside, outcomes };
}

export async function editJourney(context) {
  const { ui, report, step } = context;
  const { fixture, project, original, placed } = await setupBoard(context);
  const undone = await groupAndUndo(context, project, placed);
  const named = await step('Save the two pinned screens as a flow', async () => {
    await selectSource(ui, placed[0]);
    await ui.click('.hq-canvas-screen-actions button', 'Play from here');
    await ui.visible('.hqd-walkthrough span', 'Quick play · 2 screens');
    const id = await playback(ui, project, 1);
    await saveFlow(ui, project, id);
    await backToCanvas(ui);
    await fit(ui, project, placed, report, 'named');
    const work = await readWork(ui);
    assert.deepEqual({ ...work, flows: [] }, undone);
    assert.deepEqual(work.flows[0].value.hotspots, []);
    return work;
  });
  const created = await step('Draw and save Harbor to Crossings', () => writeHotspot(ui, project, placed, named, sun));
  report.created = created.flows[0];
  const adjusted = await step('Move and resize the saved link onto See crossings',
    () => writeHotspot(ui, project, placed, created, crossings));
  report.saved = adjusted;
  const flow = adjusted.flows[0].value;
  report.play = await step('Miss the old area and follow the adjusted link', () => playLink(ui, project, placed, flow, 'saved'));
  await step('Quit and reopen the saved board and flow', async () => {
    await ui.click('button[aria-label="Change project (' + projectName + ')"]');
    await gallery(ui);
    assert.deepEqual(await readWork(ui), adjusted);
    await ui.stop();
    await launchInDesign(ui);
    await detail(ui, project);
    assert.deepEqual(await readSource(ui, fixture), project);
    const reopened = await readWork(ui);
    assert.deepEqual(reopened, adjusted, 'Every saved document and revision must survive restart');
    assert.deepEqual(await checkProject(ui, reopened, project), original);
    await openSavedCanvas(ui);
    await visibleLink(ui, flow);
    await fit(ui, project, placed, report, 'reopened');
    await ui.shot('reopened-board');
  });
  await step('Repeat both pointer checks after restart', async () => {
    report.replay = await playLink(ui, project, placed, flow, 'reopened');
    assert.deepEqual(await readWork(ui), adjusted, 'Replay must not rewrite saved work');
    await ui.stop();
  });
}
