import assert from 'node:assert/strict';
import { card, center, fit } from '../studio-board/board.mjs';
import { checkBoard, checkProject, checkRefresh, flowName, pixels, readSource, readWork } from '../studio-board/checks.mjs';
import { projectName } from '../studio-board/fixture.mjs';
import { detail, gallery, launchInDesign, player as canvasPlayer, setupBoard } from '../studio-board/journey.mjs';
import { artworkPoint, missDefault } from './artwork.mjs';
import { cancelReorder, createFlow, replaceVersion, selectPair } from './editor.mjs';

const changeProject = 'button[aria-label="Change project (' + projectName + ')"]';
const libraryPlayer = '.hqd-flow-library [data-flows-workspace][data-flow-mode="player"] [data-player]';

async function navigate({ ui, report }, section) {
  const compact = report.size.width < 1000;
  if (compact) {
    await ui.click('.shell-rail-toggle[aria-label="Open navigation"]');
    await ui.visible('.shell-tree-sheet .hq-nav-destination');
    await ui.settle();
  }
  const nav = compact ? '.shell-tree-sheet ' : 'aside.shell-rail ';
  await ui.click(nav + '.hq-nav-destination[data-hq-nav-id="section:' + section + '"]');
}

async function current(ui, player, id, position, version) {
  const selected = player + '[data-current="' + id + '"]';
  await ui.visible(selected + ' [data-player-position="' + position + '"] strong', version.title);
  await ui.visible(selected + ' [data-player-source="capture"]');
  const facts = await ui.probe(sel => {
    const details = document.querySelector(sel + ' [data-capture-details]');
    return Object.fromEntries([...details.querySelectorAll('dt')].map(term => [term.textContent, term.nextElementSibling.textContent]));
  }, selected);
  assert.equal(facts.Route, version.route);
  assert.equal(facts.Version, version.id);
  assert.equal(facts.Capture, version.digest);
  await pixels(ui, selected + ' [data-stage] [data-screen="' + id + '"] img', version);
}

async function play({ ui, report }, scope, flow, harbor, crossings, phase) {
  const player = scope + '[data-player="' + flow.id + '"]';
  const observation = { phase, flowId: flow.id, clicks: [] };
  report.plays.push(observation);
  const historyOf = () => ui.probe(sel => [...document.querySelectorAll(sel + ' [data-step-outcome]')]
    .map(step => step.dataset.stepOutcome), player);
  const expected = ['entered'];
  if (scope === canvasPlayer) {
    // Play from here enters Harbor, independently of the authored start.
    await current(ui, player, 'step-1', 2, harbor);
    await ui.click(player + ' [data-player-restart]');
    expected.push('entered');
  }
  await current(ui, player, 'step-2', 1, crossings);
  if (phase === 'pinned') {
    observation.source = await ui.probe(sel => {
      const note = document.querySelector(sel + ' [data-player-source] .hqd-flows__evidence');
      const rect = note?.getBoundingClientRect();
      if (!rect || !rect.width || !rect.height || rect.top < 0 || rect.left < 0
        || rect.bottom > innerHeight || rect.right > innerWidth) throw Error('Capture explanation outside the player');
      const notices = [...document.querySelectorAll('.hq-toast-viewport .hq-toast-slot:not([inert]) .hq-toast')]
        .map(toast => toast.getBoundingClientRect().toJSON());
      const overlap = notices.some(box => box.top < rect.bottom && rect.top < box.bottom
        && box.left < rect.right && rect.left < box.right);
      return { explanation: rect.toJSON(), notices, overlap };
    }, player);
    assert.equal(observation.source.overlap, false, 'A save notification covers the capture explanation');
  }
  await ui.shot(phase === 'pinned' ? 'pinned-after-refresh' : phase + '-start', { reveal: player + ' [data-stage]' });
  for (const [link, position, version] of [[flow.hotspots[1], 2, harbor], [flow.hotspots[0], 1, crossings]]) {
    const from = link.screenId, to = link.transition.target.screenId;
    const { outside, miss } = await missDefault(ui, player, link);
    const afterMiss = await historyOf();
    assert.deepEqual(afterMiss, expected, 'A miss must leave playback history unchanged');
    await ui.click(player + ' [data-hotspot-toggle][aria-pressed="true"]');
    await ui.visible(player + ' [data-stage][data-hotspots="off"]');
    const inside = await artworkPoint(ui, player, link, true);
    const start = performance.now();
    await ui.tap(inside);
    await current(ui, player, to, position, version);
    const ms = Math.round(performance.now() - start);
    expected.push('navigated');
    const history = await historyOf();
    observation.clicks.push({ from, to, link: link.id, version: version.id, outside, miss, afterMiss, inside, history, ms });
    assert.deepEqual(history, expected, 'Both destinations must be reached through the saved hotspots');
    await ui.shot(phase + '-' + version.title.toLowerCase(), { reveal: player + ' [data-stage]' });
  }
}

async function fromCanvas(context, project, items, work, crossings, phase) {
  const { ui, report } = context;
  await fit(ui, project, items, report, phase);
  const harbor = card(items[0].id);
  await ui.tap(await center(ui, harbor));
  await ui.visible(harbor + '[data-selected="true"]');
  await ui.click('.hq-canvas-screen-actions button', 'Play from here');
  await ui.visible('.hqd-walkthrough .hqd-playback-bar strong', flowName);
  await play(context, canvasPlayer, work.flows[0].value, project.versions[0], crossings, phase);
  await ui.click('.hqd-walkthrough .hqd-review-return', 'Back to canvas');
  await ui.wait('closed playback', () => !document.querySelector('.hqd-walkthrough'));
  assert.deepEqual(await readWork(ui), work, 'Playback must preserve all documents and revisions');
}

async function refresh(ui, fixture, project, original, created) {
  await ui.click(changeProject);
  await gallery(ui);
  await ui.visible('.hqs-disclose');
  if (await ui.probe(() => !!document.querySelector('.hqs-disclose[aria-expanded="false"]'))) {
    await ui.click('.hqs-disclose');
  }
  await ui.visible('.hqs-row button', 'Open project');
  await fixture.revise();
  await ui.click('.hqs-library button', 'Refresh screens');
  await ui.visible('.hqs-library [role="status"]', 'Saved 1 new version.');
  const revised = await readSource(ui, fixture);
  const [harbor, old, next] = revised.versions;
  assert.deepEqual([harbor, old], project.versions);
  assert.equal(next.title, 'Crossings');
  assert.notEqual(next.rgba, old.rgba);
  await pixels(ui, '.hqs-cover img', next);
  const work = await readWork(ui);
  const content = await checkProject(ui, work, revised);
  assert.deepEqual(content.versions.slice(0, 2), original.versions);
  checkRefresh(created, work, revised);
  await ui.shot('one-new-version', { reveal: '.hqs-library [role="status"]' });
  await ui.click('.hqs-row button', 'Open project');
  await detail(ui, revised);
  return { revised, work };
}

export async function journey(context) {
  const { ui, report, step } = context;
  const { project, fixture, original, placed } = await setupBoard(context);
  assert.deepEqual(project.versions.map(v => v.title), ['Harbor', 'Crossings']);
  const before = await step('Select both pinned screens on Canvas', () => selectPair(ui, project, placed, report));
  const created = await step('Name, reorder, set the start and save two directed links',
    () => createFlow(ui, project, before));
  report.created = created.flows[0];
  await step('Check Save changes and Cancel while the creation confirmation is visible', async () => {
    await navigate(context, 'flows');
    await cancelReorder(context, created);
    await navigate(context, 'canvas');
    await ui.visible('.hq-canvas-status[data-status="saved"]');
    await ui.visible('.hq-canvas-flow-chip[aria-label^="' + flowName + ', 2 of 2 screens placed."]');
  });
  await step('Play from Harbor, restart at Crossings and follow both links',
    () => fromCanvas(context, project, placed, created, project.versions[1], 'original'));
  const { revised, work } = await step('Refresh the enrolled folder with one changed timetable',
    () => refresh(ui, fixture, project, original, created));
  const [harbor, old, next] = revised.versions;
  await step('Open Flows and follow both links on the pinned first timetable', async () => {
    await navigate(context, 'flows');
    await ui.visible('.hqd-flow-library__bar .hqd-flows__title', flowName);
    await play(context, libraryPlayer, report.created.value, harbor, old, 'pinned');
    assert.deepEqual(await readWork(ui), work, 'Playback after refresh must preserve all documents and revisions');
  });
  const saved = await step('Replace only the Crossings pin in the flow editor', () => replaceVersion(context, revised, work));
  report.saved = saved;
  await step('Follow both links on the new pixels without reopening Flows', async () => {
    await ui.visible('.hqd-flow-library__authoring button', 'Undo edit');
    await play(context, libraryPlayer, saved.flows[0].value, harbor, next, 'updated');
    await ui.click(changeProject);
    await gallery(ui);
    assert.deepEqual(await readWork(ui), saved);
  });
  await step('Restart HQ and reopen the original two placements', async () => {
    await ui.stop();
    await launchInDesign(ui);
    await detail(ui, revised);
    assert.deepEqual(await readSource(ui, fixture), revised);
    const reopened = await readWork(ui);
    assert.deepEqual(reopened, saved, 'Every saved document and revision must survive restart');
    await checkProject(ui, reopened, revised);
    assert.deepEqual(checkBoard(reopened, revised), placed);
    await ui.click('.hqp-head-actions button', 'Open canvas');
    await ui.visible('.hq-canvas-status[data-status="saved"]');
    await ui.visible('.hq-canvas-flow-chip[aria-label^="' + flowName + ', 1 of 2 screens placed."]');
  });
  await step('Replay the saved start and both links through the unchanged Harbor card', async () => {
    await fromCanvas(context, revised, placed, saved, next, 'reopened');
    await ui.stop();
  });
}
