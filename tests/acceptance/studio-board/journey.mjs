import assert from 'node:assert/strict';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { createFixture, projectName, viewport } from './fixture.mjs';
import { editBoard, fit, place, playFromCard } from './board.mjs';
import {
  checkBoard, checkComment, checkDraft, checkFlow, checkProject,
  flowName, note, pixels, readSource, readWork,
} from './checks.mjs';

export async function launchInDesign(ui) {
  await ui.launch();
  // In the compact rail, clicking the current domain opens its drawer.
  const current = await ui.wait('active HQ domain', () =>
    document.querySelector('nav[aria-label="Domains"] button[aria-current="page"]')?.dataset.railItem);
  if (current !== 'design') await ui.click('nav[aria-label="Domains"] button', 'Design');
}

export async function gallery(ui) {
  await ui.wait('Projects workspace', () => !!document.querySelector('.hqp-gallery, .hqp-project'));
  if (await ui.probe(() => !!document.querySelector('.hqp-project'))) await ui.click('button.hqp-back', 'All projects');
  await ui.visible('.hqp-gallery .hqs-library');
  await ui.settle();
}

export async function detail(ui, project) {
  await ui.wait('Projects workspace', () => !!document.querySelector('.hqp-gallery, .hqp-project'));
  await ui.settle();
  if (!await ui.probe(() => !!document.querySelector('.hqp-project'))) {
    await ui.click('.hqp-gallery button.hqp-tile');
  }
  const root = '.hqp-project[data-project="' + project.projectId + '"]';
  await ui.visible(root + ' .hqp-title', projectName);
  await ui.wait('all exact version cards', n => document.querySelectorAll('.hqp-project button[data-version]').length === n,
    project.versions.length);
  for (const v of project.versions) {
    await pixels(ui, root + ' [data-view="' + v.viewId + '"] button[data-version="' + v.id
      + '"] [data-digest="' + v.digest + '"] img.hqp-thumb', v);
  }
}

export async function openSavedCanvas(ui) {
  await ui.click('.hqp-head-actions button', 'Open canvas');
  await ui.visible('.hq-canvas-status[data-status="saved"]');
  await ui.visible('.hq-canvas-flow-chip[aria-label^="' + flowName + ', 2 of 2 screens placed."]');
}

async function openBoard(ui, project, items, report, phase) {
  await openSavedCanvas(ui);
  await ui.visible('.hq-canvas-item[aria-label="' + items[1].label + '"]');
  assert.deepEqual(checkBoard(await readWork(ui), project), items);
  await fit(ui, project, items, report, phase);
  await ui.shot(phase);
}

export const player = '.hqd-walkthrough .hqd-playback [data-player]';
const bar = '.hqd-walkthrough .hqd-playback-bar';
export async function playback(ui, project, position, expectedId) {
  const step = 'step-' + position;
  await ui.visible(player + '[data-current="' + step + '"] [data-player-position="' + position + '"]');
  const id = await ui.probe(sel => document.querySelector(sel).dataset.player, player);
  assert(id);
  if (expectedId) assert.equal(id, expectedId);
  await pixels(ui, player + ' [data-stage] [data-screen="' + step + '"] img', project.versions[position - 1]);
  return id;
}

export async function review(ui, version) {
  await ui.click(player + ' [data-player-comment]');
  await ui.visible('.hqd-playback-review .hqa-review');
  await pixels(ui, '.hqd-playback-review .hqa-image img', version);
  assert.deepEqual(await ui.probe(() => [...document.querySelectorAll('.hqd-playback-review .hqa-source dd')]
    .map(el => el.textContent)), [version.title, version.id, version.route, version.sourceRevision, version.digest]);
}

export async function leaveReview(ui, project, playerId) {
  await ui.click('.hqd-playback-review button', 'Back to playback');
  await playback(ui, project, 2, playerId);
  await ui.click('.hqd-review-return', 'Back to canvas');
  await ui.visible('.hq-canvas-status[data-status="saved"]');
}

async function comment(ui) {
  await ui.visible('.hqa-review [data-tool="comment"][aria-pressed="true"]:not(:disabled)');
  const selector = '.hqa-image svg[aria-label="Annotations overlay"]';
  // Center the scrollable capture, then hit-test the midday sailing itself.
  await ui.probe(findInPage, { selector, act: true });
  await ui.settle();
  const point = await ui.wait('uncovered midday sailing', ({ selector, w, h }) => {
    const overlay = document.querySelector(selector);
    const box = overlay.getBoundingClientRect();
    const x = Math.round(box.left + box.width * 0.51);
    const y = Math.round(box.top + box.height * 0.62);
    return overlay.contains(document.elementFromPoint(x, y)) && {
      x, y, px: (x - box.left) * w / box.width, py: (y - box.top) * h / box.height,
      tolerance: Math.max(w / box.width, h / box.height),
    };
  }, { selector, ...viewport });
  await ui.tap(point);
  await ui.type('.hqa-inspector textarea[aria-label="Note for A"]', note, 'Tab');
  await ui.visible('.hqa-heading [role="status"]', 'Saved on this device');
  await visibleMark(ui);
  return point;
}

export async function visibleMark(ui, summary = note) {
  await ui.visible('.hqa-list [data-letter="A"] .hqa-item-text', summary);
  await ui.visible('.hqa-image svg [data-letter="A"][data-status="exact"]');
}

async function request(ui, project, mark, verifyDraft) {
  await ui.click('.hqa-request button', 'Create request');
  await ui.wait('private draft receipt', () =>
    document.querySelector('.hqa-request [role="status"]')?.innerText.includes('Private draft saved · Nothing sent'));
  const draft = verifyDraft(await readWork(ui), project, mark);
  await ui.shot('draft-receipt', { reveal: '.hqa-request [role="status"]' });
  await ui.click('.hqa-request button', 'Open in Requests');
  await unsentEditor(ui, draft);
  await ui.shot('unsent-request', { reveal: '.hqr-privacy[data-privacy="local-unsent"]' });
  return draft;
}

export async function unsentEditor(ui, draft) {
  await ui.wait('matching private request in editor', expected => {
    const panel = document.querySelector('.hqr-panel[aria-labelledby="hqr-draft-title"]');
    return panel?.querySelector('.hqr-privacy[data-privacy="local-unsent"]')?.innerText.includes('Not sent')
      && panel.querySelector('.hqr-field input')?.value === expected.title
      && panel.querySelector('.hqr-field textarea')?.value === expected.intent;
  }, { title: draft.title, intent: draft.intent });
}

export async function setupBoard({ ui, root, report, step, evidence }) {
  const fixture = await step('Empty isolated profile and first build', async () => {
    await launchInDesign(ui);
    await ui.visible('.hqp-gallery .hqp-sample-offer button');
    if ((await ui.probe(findInPage, { selector: '.gs-card button', text: 'Hide' })).count) {
      await ui.click('.gs-card button', 'Hide');
    }
    await gallery(ui);
    assert(await ui.probe(() => document.querySelector('.hqp-gallery').innerText.includes('No projects yet')));
    await readSource(ui);
    const empty = await readWork(ui);
    assert(Object.values(empty).every(group => group.length === 0), 'Expected empty Design storage');
    const fixture = await createFixture(root, ui.probe, evidence);
    report.builds = fixture.builds;
    await ui.stop();
    await fixture.select();
    return fixture;
  });

  const project = await step('Discover selected folder', async () => {
    await launchInDesign(ui);
    await gallery(ui);
    await ui.visible('.hqs-row button', 'Add & sync');
    await pixels(ui, '.hqs-cover img', fixture.screens[0]);
    const project = await readSource(ui, fixture);
    const discovered = await readWork(ui);
    assert(Object.values(discovered).every(group => group.length === 0), 'Discovery must not create saved work');
    await ui.shot('screen-folder', { reveal: '.hqs-row' });
    return project;
  });

  const original = await step('Add and sync two exact captures', async () => {
    await ui.click('.hqs-row button', 'Add & sync');
    await ui.visible('.hqp-project .hqp-title', projectName);
    await detail(ui, project);
    const work = await readWork(ui);
    const content = await checkProject(ui, work, project);
    assert.deepEqual(work.board, []);
    await ui.shot('project', { reveal: '.hqp-project button[data-version="' + project.versions[0].id + '"]' });
    return content;
  });

  const placed = await step('Place both versions from Projects', async () => {
    const [first] = await place(ui, project, 0);
    await ui.click('button[aria-label="Change project (' + projectName + ')"]');
    await detail(ui, project);
    const both = await place(ui, project, 1);
    assert.deepEqual(both[0], first);
    return both;
  });
  return { fixture, project, original, placed };
}

export async function saveFlow(ui, project, playerId) {
  await ui.click(bar + ' button', 'Save as flow');
  await ui.type(bar + ' input[aria-label="Flow name"]', flowName);
  await ui.click(bar + ' button', 'Save flow');
  await ui.visible(bar + ' [role="status"]', 'Saved in Flows · ' + flowName);
  checkFlow(await readWork(ui), project, playerId);
  await ui.shot('saved-flow');
}

async function annotate({ ui, report, step }, { project }) {
  return step('Comment on the exact timetable', async () => {
    await review(ui, project.versions[1]);
    const point = await comment(ui);
    const work = await readWork(ui);
    assert.deepEqual(work.requests, []);
    const mark = checkComment(work, project.versions[1], point);
    report.comment = { point, mark };
    await ui.shot('version-comment', { reveal: '.hqa-image' });
    return mark;
  });
}

const pointReview = { annotate, checkComment, checkDraft, summary: note };

export async function prepareDraft(context, scenario = pointReview) {
  const { ui, report, step } = context;
  const { fixture, project, original, placed } = await setupBoard(context);
  const items = await step('Move, resize, rename and fit', () => editBoard(ui, project, placed, report));
  const playerId = await step('Play from second card, restart and advance', async () => {
    await playFromCard(ui, items[1]);
    await ui.visible(bar + ' span', 'Quick play · 2 screens');
    const id = await playback(ui, project, 2);
    await ui.shot('play-from-here');
    await ui.click(player + ' [data-player-restart]');
    await playback(ui, project, 1, id);
    await ui.click(player + ' [data-player-next]');
    await playback(ui, project, 2, id);
    return id;
  });
  await step('Save named flow', () => saveFlow(ui, project, playerId));
  const mark = await scenario.annotate(context, { project, items, playerId });
  const draft = await step('Prepare private request', () => request(ui, project, mark, scenario.checkDraft));
  return { fixture, project, original, items, playerId, mark, draft };
}

export async function restartBoard(ui, project, items, report, before, phase) {
  await ui.stop();
  await launchInDesign(ui);
  await detail(ui, project);
  const reopened = await readWork(ui);
  assert.deepEqual(reopened, before, 'Every document and revision must survive restart');
  await checkProject(ui, reopened, project);
  await openBoard(ui, project, items, report, phase);
  assert.deepEqual(await readWork(ui), before);
}

export async function journey(context, scenario = pointReview) {
  const { ui, report, step } = context;
  const { fixture, project, original, items, playerId, mark, draft } = await prepareDraft(context, scenario);
  const before = await step('Read back work before quit', async () => {
    await ui.click('button[aria-label="Change project (' + projectName + ')"]');
    await gallery(ui);
    const work = await readWork(ui);
    assert.deepEqual(await checkProject(ui, work, project), original);
    assert.deepEqual(checkBoard(work, project), items);
    checkFlow(work, project, playerId);
    assert.deepEqual(scenario.checkComment(work, project.versions[1], report.comment.point), mark);
    assert.deepEqual(scenario.checkDraft(work, project, mark), draft);
    report.saved = work;
    return work;
  });
  await step('Restart and reopen saved project and board', () => restartBoard(ui, project, items, report, before, 'reopened'));

  const { revised, after } = await step('Refresh one new version', async () => {
    await ui.click('button[aria-label="Change project (' + projectName + ')"]');
    await gallery(ui);
    await ui.visible('.hqs-disclose');
    if (await ui.probe(() => !!document.querySelector('.hqs-disclose[aria-expanded="false"]'))) {
      await ui.click('.hqs-disclose');
    }
    await ui.visible('.hqs-row button', 'Open project');
    await fixture.revise();
    await ui.click('.hqs-library button', 'Refresh screens');
    await ui.visible('.hqs-library [role="status"]', 'Saved 1 new version.');
    await pixels(ui, '.hqs-cover img', fixture.screens[2]);
    const revised = await readSource(ui, fixture);
    assert.deepEqual(revised.versions.slice(0, 2), project.versions);
    const after = await readWork(ui);
    const updated = await checkProject(ui, after, revised);
    assert.deepEqual(updated.versions.slice(0, 2), original.versions);
    assert.deepEqual({ ...after, projects: before.projects }, before, 'Refresh rewrote unrelated work');
    report.refreshed = after.projects;
    await ui.shot('one-new-version', { reveal: '.hqs-library [role="status"]' });
    return { revised, after };
  });
  await step('Refresh unchanged folder without duplicates', async () => {
    await ui.click('.hqs-library button', 'Refresh screens');
    await ui.wait('second refresh complete', () => !document.querySelector(
      '.hqs-library [role="status"], .hqs-library [role="alert"], .hqs-library button:disabled, .hqs-library button[aria-disabled="true"]'));
    await ui.settle();
    assert.deepEqual(await readWork(ui), after, 'Unchanged refresh must preserve document revisions');
    await ui.click('.hqs-row button', 'Open project');
    await ui.visible('.hqp-project .hqp-title', projectName);
    await detail(ui, revised);
    await ui.shot('three-versions', { reveal: '.hqp-project button[data-version="' + revised.versions[2].id + '"]' });
  });
  await step('Replay saved flow on original pixels and mark', async () => {
    await openBoard(ui, revised, items, report, 'pinned-board');
    await playFromCard(ui, items[1]);
    await ui.visible(bar + ' strong', flowName);
    await playback(ui, revised, 2, playerId);
    await review(ui, revised.versions[1]);
    await visibleMark(ui, scenario.summary);
    await ui.shot('pinned-review', { reveal: '.hqa-image' });
    await leaveReview(ui, revised, playerId);
    assert.deepEqual(await readWork(ui), after);
    await ui.stop();
  });
}
