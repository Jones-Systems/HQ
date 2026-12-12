import assert from 'node:assert/strict';
import { rename } from 'node:fs/promises';
import { join } from 'node:path';
import { checkFlow, checkProject, checkRefresh, flowName, pixels, readSource, readWork } from '../studio-board/checks.mjs';
import { createFixture, projectName } from '../studio-board/fixture.mjs';
import { detail, gallery, launchInDesign, playback, player, saveFlow } from '../studio-board/journey.mjs';

const card = version => `.hqp-project button[data-version="${version.id}"]`;

async function enroll(ui, root, evidence) {
  await launchInDesign(ui);
  await ui.visible('.hqp-gallery .hqp-sample-offer button');
  await readSource(ui);
  assert(Object.values(await readWork(ui)).every(group => !group.length), 'Expected empty Design storage');

  // Only drawing needs Chromium. Keep the revised PNG in memory until the app has exited.
  let revisedImage;
  const fixture = await createFixture(root, async (draw, screen) => {
    if (screen.later) {
      assert.equal(screen.title, 'Crossings');
      return revisedImage;
    }
    if (screen.title === 'Crossings') revisedImage = await ui.probe(draw, { ...screen, later: true });
    return ui.probe(draw, screen);
  }, evidence);
  await ui.stop();
  await fixture.select();
  await launchInDesign(ui);
  await ui.visible('.hqs-row button', 'Add & sync');
  const project = await readSource(ui, fixture);
  assert(Object.values(await readWork(ui)).every(group => !group.length), 'Discovery saved work before enrollment');
  await ui.click('.hqs-row button', 'Add & sync');
  await ui.visible('.hqp-project .hqp-title', projectName);
  await detail(ui, project);
  return { fixture, project };
}

async function walkthrough(ui, project, savedId) {
  const harbor = card(project.versions[0]);
  await ui.click(harbor);
  await ui.click(harbor + '[aria-pressed="true"] + .hqp-version-actions button', 'Play');
  const id = await playback(ui, project, 1, savedId);
  if (savedId) await ui.visible('.hqd-playback-bar strong', flowName);
  else await saveFlow(ui, project, id);
  await ui.click(player + ' [data-player-next]');
  await playback(ui, project, 2, id);
  await ui.shot(savedId ? 'offline-original' : 'original');
  await ui.click('.hqd-walkthrough .hqd-review-return', 'Back to project');
  await ui.wait('walkthrough closed', () => !document.querySelector('.hqd-walkthrough'));
  return id;
}

async function history(ui, project) {
  await detail(ui, project);
  const [, old, latest] = project.versions;
  await ui.visible(card(latest) + ' .hqp-latest', 'Latest');
  const versions = await ui.probe(view => Array.from(document.querySelectorAll(
    `.hqp-project [data-view="${view}"] button[data-version]`), button => ({
    id: button.dataset.version,
    ordinal: button.querySelector('.hqp-ordinal').textContent,
    label: button.querySelector('.hqp-version-name').textContent,
    latest: !!button.querySelector('.hqp-latest'),
  })), old.viewId);
  assert.deepEqual(versions, [
    { id: old.id, ordinal: 'v1', label: old.build, latest: false },
    { id: latest.id, ordinal: 'v2', label: latest.build, latest: true },
  ]);
}

async function compare(ui, project) {
  const [, old, latest] = project.versions;
  const modes = '.cmp-toolbar [aria-label="Comparison mode"] button';
  await ui.click('.hqp-head-actions button', 'Compare');
  await ui.click(modes, 'Matrix');
  for (const version of [old, latest]) {
    const cell = `[data-matrix] button[data-version="${version.id}"]`;
    await ui.click(cell + '[aria-pressed="false"]');
    await ui.visible(cell + '[aria-pressed="true"]');
  }
  await ui.click(modes, 'Side by side');
  for (const [role, version] of [['baseline', old], ['candidate', latest]]) {
    const panel = `.cmp-strip [data-role="${role}"][data-version-id="${version.id}"]`
      + '[data-preview-status="ready"][data-source-kind="static-capture"]';
    await ui.visible(panel + ' [data-capture-origin="imported"]');
    await pixels(ui, panel + ' img.cmp-capture', version);
  }
  assert.equal(await ui.probe(() => document.querySelectorAll('.cmp-strip [data-panel-id]').length), 2);
  await ui.shot('crossings-comparison');
  await ui.click(`button[aria-label="Change project (${projectName})"]`);
  await gallery(ui);
}

export async function journey({ ui, root, report, evidence, signal, rotate }) {
  function step(name) {
    signal.throwIfAborted();
    report.steps.push({ name, at: new Date().toISOString() });
  }

  step('Enroll one folder and save a walkthrough on the first release');
  const { fixture, project } = await enroll(ui, root, evidence);
  report.builds = fixture.builds;
  const playerId = await walkthrough(ui, project);
  await gallery(ui);
  const before = report.saved = await readWork(ui);
  const original = await checkProject(ui, before, project);
  checkFlow(before, project, playerId);
  await ui.stop();

  step('Publish the revised timetable while HQ is closed');
  await fixture.revise();
  if (rotate) {
    step('Move the original build outside the selected root before reopening');
    await rename(join(root, 'selected', projectName, '.hq', 'builds', 'sailing-1'), join(root, 'retired'));
  }
  step('Observe automatic import on startup');
  await ui.launch();
  // Require the app's own completed scan and durable write before any click or studio.list probe.
  const status = '.hqp-gallery .hqs-library [role="status"]';
  await ui.visible(status, 'Saved 1 new version.');
  const after = report.updated = await readWork(ui);
  await ui.visible(`.hqp-tile[data-key="workspace:${project.projectId}"] .hqp-tile-meta`, '2 views · 3 versions');
  await ui.shot('automatic-import', { reveal: status });
  const revised = await readSource(ui, fixture, rotate ? project : undefined);
  assert.deepEqual(revised.versions.slice(0, 2), project.versions);
  assert.notEqual(revised.versions[2].rgba, project.versions[1].rgba, 'Expected different timetable pixels');
  const content = await checkProject(ui, after, revised);
  assert.deepEqual({ ...content, updatedAt: original.updatedAt, versions: content.versions.slice(0, 2) }, original);
  checkRefresh(before, after, revised);
  checkFlow(after, project, playerId);
  await history(ui, revised);
  await ui.shot('latest-version', { reveal: card(revised.versions[2]) });

  step('Compare the two exact Crossings captures');
  await compare(ui, revised);
  assert.deepEqual(await readWork(ui), after);
  await ui.stop();

  step('Restart with the same release and confirm an idle sync without writes');
  await ui.launch();
  await ui.visible('.hqs-disclose[aria-expanded="false"]');
  await ui.wait('completed folder scan', () => !document.querySelector(
    '.hqs-library [role="status"], .hqs-library [role="alert"], .hqs-library button[aria-disabled="true"]'));
  await ui.click('.hqs-disclose');
  await ui.visible('.hqs-row button', 'Open project');
  await pixels(ui, '.hqs-cover img', revised.versions[2]);
  assert.deepEqual(await readWork(ui), after, 'Unchanged scan rewrote saved work');
  await history(ui, revised);
  await gallery(ui);
  await ui.stop();

  step('Reopen with the enrolled folder offline and replay both original pins');
  await rename(join(root, 'selected'), join(root, 'offline'));
  await ui.launch();
  await ui.visible(status, 'A sync source is missing or has changed. Open screen folders to review it.');
  await ui.click('.hqs-disclose');
  await ui.visible('.hqs-folder [role="status"]', 'This folder has moved or is offline. Reconnect it and refresh.');
  await ui.visible('.hqs-folder .hqs-head p', `Sync paused for ${projectName}. The original collection is missing or changed. Restore it and refresh, or connect the replacement separately.`);
  await ui.visible('.hqs-folder button', 'Stop syncing');
  assert.deepEqual(await readWork(ui), after, 'Offline discovery must preserve the exact project and pins');
  await ui.shot('offline-folder', { reveal: '.hqs-folder' });
  await history(ui, revised);
  await checkProject(ui, await readWork(ui), revised);
  await walkthrough(ui, project, playerId);
  assert.deepEqual(await readWork(ui), after, 'Offline reopen or playback rewrote saved work');
  await ui.stop();
}
