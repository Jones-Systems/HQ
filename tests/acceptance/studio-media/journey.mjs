import assert from 'node:assert/strict';
import { lstat } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { findInPage } from '../../../tools/dev-preview/page.mjs';
import { desktopRenderer } from '../../../tools/dev-preview/prereq.mjs';
import { TOOL_REPO } from '../../../tools/dev-preview/session.mjs';
import { until } from '../runtime.mjs';
import { pixels } from '../studio-board/checks.mjs';
import { identity, viewport } from '../studio-board/fixture.mjs';
import { dropImages } from './drop.mjs';
import { projectName, rights, snapshot, verifySaved } from './storage.mjs';

const target = '.hqd-imports[data-project-images] .hqd-imports__image-drop';
const holder = '.hqd-imports__rights input[required]';
const review = '[aria-labelledby="hqd-imports-review"]';
const draft = 'input[aria-label="Include Draft.png"]';
const wide = { width: 1440, height: 900 };
const narrow = { width: 760, height: 560 };

export async function journey(session, report, capture, guard) {
  const probe = (fn, arg) => {
    guard();
    return session.eval('(' + fn + ')(' + JSON.stringify(arg) + ')');
  };
  const wait = (label, fn, arg) => until(() => probe(fn, arg), label, 10_000);
  const ui = { probe, wait, recordImage: image => report.decoded.push(image) };
  const see = (selector, text) => wait(text ?? selector, spec =>
    [...document.querySelectorAll(spec.selector)].some(el => el.getClientRects().length &&
      getComputedStyle(el).visibility === 'visible' && (!spec.text || el.innerText.includes(spec.text))), { selector, text });
  async function click(selector, text) {
    const spec = { selector, text, act: true };
    await until(async () => {
      const found = await probe(findInPage, spec);
      assert.ok(found.count <= 1, 'Ambiguous control ' + selector);
      return found.hit && !found.disabled;
    }, text ?? selector, 10_000);
    guard();
    assert.equal((await session.click(spec)).count, 1);
  }
  async function fill(selector, value) {
    await click(selector);
    await see(selector + ':focus');
    assert.equal(await probe(() => document.activeElement.value), '');
    await session.type(value);
    assert.equal(await probe(() => document.activeElement.value), value);
  }
  const profile = join(session.runtimeRoot, 'profile');
  const profileId = await identity(profile);
  async function isolated() {
    assert.equal(await identity(profile), profileId);
    assert.equal((await lstat(profile)).mode & 0o077, 0);
    for (const file of ['service-config.json', 'design-screen-folders.json', 'jones-code/profiles.json']) {
      await assert.rejects(lstat(join(profile, file)), { code: 'ENOENT' });
    }
    assert.deepEqual(await probe(() => ({
      renderer: location.href.split('#')[0], desktop: window.hqDesktop?.platform,
      node: !!(window.process || window.require), sample: !!document.querySelector('[data-hqd-sample]'),
      remote: performance.getEntriesByType('resource').filter(e => /^(https?|wss?):/i.test(e.name)).length,
    })), { renderer: pathToFileURL(desktopRenderer(TOOL_REPO)).href, desktop: 'desktop', node: false, sample: false, remote: 0 });
    return probe(() => performance.timeOrigin);
  }
  async function size(viewport) {
    guard();
    assert.deepEqual(await session.window(viewport), viewport);
    const theme = viewport.width === wide.width ? 'light' : 'dark';
    await session.media({ features: { 'prefers-reduced-motion': 'reduce', 'prefers-color-scheme': theme } });
    await wait(theme + ' appearance', t => document.documentElement.dataset.theme === t, theme);
    return theme;
  }
  async function shot(label, viewport, subject) {
    const theme = await size(viewport);
    await see(subject);
    await probe(sel => document.querySelector(sel).scrollIntoView({ block: 'center' }), subject);
    const settled = await session.settle();
    const state = await session.pageState();
    assert.deepEqual([state.viewport, state.theme, state.reducedMotion], [viewport, theme, true]);
    const frame = await capture(label + '-' + viewport.width + '-' + theme);
    Object.assign(frame, { state, settled });
    assert.ok(settled.fonts && settled.animationsDone && !settled.pending.length, 'Unsettled ' + label);
    assert.deepEqual({ width: frame.width, height: frame.height }, viewport);
  }

  const before = await isolated();
  await size(wide);
  await see('.hqp-gallery', 'No projects yet');
  await session.settle();
  if (await probe(() => [...document.querySelectorAll('.gs-card button')].some(b => b.offsetWidth && b.innerText.trim() === 'Hide'))) {
    await click('.gs-card button', 'Hide');
    await session.settle();
  }
  await click('.hqp-gallery button', 'New project');
  await fill('form[aria-label="New project"] input', projectName);
  await click('form[aria-label="New project"] button', 'Create project');
  const projectId = await wait('Active project', () => document.querySelector('.hqp-project')?.dataset.project);
  assert.match(projectId, /^project-[a-f0-9-]{36}$/);
  report.projectId = projectId;
  const read = () => snapshot(ui, profile, projectId);
  const empty = await read();
  assert.deepEqual(empty, { contents: [], docs: {}, events: [], blobs: [] });
  async function unchanged(step) {
    assert.deepEqual(await read(), empty, 'Unexpected writes during ' + step);
    report.checks.push(step + ' left import records, events, project content and blobs empty');
  }

  const tools = '[data-hq-nav-id="group:tools"]';
  await see(tools);
  if (await probe(sel => document.querySelector(sel).getAttribute('aria-expanded') === 'false', tools)) await click(tools);
  await click('[data-hq-nav-id="section:imports"].hq-nav-destination');
  await see('[data-hq-nav-id="section:imports"][aria-current="page"]');
  await see('#hqd-imports-pick-unavailable', 'Choose a rights basis');
  assert.equal(await probe(() => document.querySelector('.hqd-project-scope-name').textContent), projectName);
  const drop = batch => probe(dropImages, { target, batch, viewport });
  await see(target + '[data-disabled=true]');
  const denied = await drop('blocked');
  assert.deepEqual([denied.active, denied.files], ['false', 1]);
  await session.settle();
  assert.ok(await probe(() => !document.querySelector('#hqd-imports-review, .hqd-imports__notice')));
  await unchanged('Drop without rights');

  await probe(basis => {
    const select = document.querySelector('.hqd-imports__rights select');
    if (select.value || select.disabled) throw Error('Expected an empty rights statement');
    select.value = basis;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  }, rights.basis);
  await see('#hqd-imports-pick-unavailable', 'Enter the name');
  await see(target + '[data-disabled=true]');
  await fill(holder, rights.holder);
  await see(target + '[data-disabled=false]');
  await shot('permission', wide, target);
  const invalid = await drop('invalid');
  assert.deepEqual([invalid.active, invalid.files], ['true', 2]);
  await see('.hqd-imports__notice', 'Choose a valid PNG');
  assert.equal(await probe(() => !!document.querySelector('#hqd-imports-review')), false);
  await shot('rejected-batch', narrow, '.hqd-imports__notice');
  await unchanged('Malformed PNG following a valid JPEG');

  await see(target + '[data-disabled=false]');
  const mixed = await drop('mixed');
  assert.deepEqual([mixed.active, mixed.files], ['true', 4]);
  report.inputs = mixed.inputs;
  assert.equal(new Set(mixed.inputs.map(file => file.rgba)).size, 4);
  await see('#hqd-imports-review:focus', 'Review the import');
  await see('.hqd-imports__statement summary', rights.holder);
  await see('.hqd-imports__review', '4 of 4 selected');
  await see(draft + ':checked');
  await wait('Four decoded previews', () => {
    const images = [...document.querySelectorAll('[aria-label="Import preview"] img')];
    return images.length === 4 && images.every(img => img.src.startsWith('data:image/png;base64,') && img.naturalWidth > 0);
  });
  for (const [name, format] of [['Dawn.jpg', 'JPEG'], ['Dusk.webp', 'WebP']]) {
    await see('.hqd-imports__screen:has(input[aria-label="Include ' + name + '"])', format + ' → PNG');
  }
  await unchanged('Recovered mixed review');
  await click(draft);
  await see('.hqd-imports__review', '3 of 4 selected');
  await see('li[data-included=false]:has(' + draft + ':not(:checked))', 'Excluded');
  await see(review + ' button:enabled', 'Apply import');
  await shot('excluded', narrow, draft);
  await shot('review', wide, '.hqd-imports__screens');
  await unchanged('Exclusion and final review');
  await click(review + ' button', 'Apply import');
  await see('#hqd-imports-done', 'Imported 3 screens');
  await see('.hqd-imports__destination strong', projectName);
  const saved = await read();
  const versions = await verifySaved(ui, saved, projectId, mixed.inputs);
  report.applied = saved.events[0].payload;
  report.rights = Object.values(saved.docs).find(doc => doc.key.startsWith('design/imports/records/')).value.rights;
  report.versions = versions;
  await shot('saved', wide, '#hqd-imports-done');
  report.checks.push('One import with explicit permission, original PNG, converted JPEG and WebP, excluded draft absent');

  const root = '.hqp-project[data-project="' + projectId + '"]';
  async function verifyCards() {
    await see(root + ' .hqp-title', projectName);
    await wait('Three saved screens', sel => document.querySelectorAll(sel + ' button[data-version]').length === 3, root);
    for (const version of versions) {
      const card = root + ' [data-view="' + version.viewId + '"] button[data-version="' + version.id + '"]';
      await pixels(ui, card + ' [data-digest="' + version.digest + '"] img.hqp-thumb', version);
    }
  }
  await click('.hqd-imports__destination button', 'View in Projects');
  await verifyCards();
  await see(root + ' button[data-version="' + versions[0].id + '"][aria-pressed=true]');
  await shot('projects', wide, root + ' button[data-version="' + versions[0].id + '"]');
  await isolated();
  await session.restart();
  const after = await isolated();
  assert.notEqual(before, after);
  report.restart = { before, after, sameProfile: true };
  await see('.hqp-gallery, .hqp-project');
  if (await probe(() => !!document.querySelector('.hqp-gallery'))) await click('.hqp-gallery button.hqp-tile');
  await verifyCards();
  const reopened = await read();
  assert.deepEqual(reopened, saved, 'Import and version records changed on restart');
  assert.deepEqual(await verifySaved(ui, reopened, projectId, mixed.inputs), versions);
  await shot('reopened', narrow, root + ' button[data-version="' + versions[2].id + '"]');
  await isolated();
  report.checks.push('New renderer, same profile, identical documents, PNG bytes and decoded Projects pixels');
}
