import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GALLERY_TITLE, sha256 } from '../fixtures/remote-gallery.mjs';
import { uiDriver, SOURCE_PANEL as SOURCE_SECTION, SOURCE_ROW } from './ui.mjs';

export async function localFolderScenario(context) {
  context.begin('local-folder-source');
  const ui = uiDriver(context), fixture = context.fixtures.local;
  const gallery = 'main section[aria-label="Project gallery"]';
  const repositories = `${gallery} details.hqs-repositories`;
  const folders = `${repositories}[open] section[aria-label="Project folders"]`;
  const tiles = `[...document.querySelectorAll('${gallery} button.hqp-tile-source')]`;
  const alpha = `${tiles}.find(tile => tile.querySelector('.hqp-tile-title')?.textContent === 'Alpha-preview')`;
  const reveal = `element => {
    if (!element?.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
    element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
    const r = element.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && element.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }`;
  async function activate(selector, label) {
    const controls = `[...document.querySelectorAll('${selector}')].filter(el =>
      (el.getAttribute('aria-label') ?? el.textContent.trim()) === ${JSON.stringify(label)} &&
      !el.matches(':disabled, [aria-disabled="true"], [aria-busy="true"]') &&
      el.checkVisibility({ opacityProperty: true, visibilityProperty: true }))`;
    await context.until(() => ui.evaluate(`${controls}.length === 1`), `visible enabled ${label}`);
    assert.equal(await ui.evaluate(`(() => {
      const matches = ${controls};
      if (matches.length !== 1 || !(${reveal})(matches[0])) return false;
      if (!matches[0].matches('details[open] > summary')) matches[0].click();
      return true;
    })()`), true, `${label} reachable before activation`);
  }
  async function showFolders() {
    await context.domain('Design');
    await activate(`${repositories} > summary`, 'Repository folders');
  }
  async function refreshFolders() {
    await showFolders();
    await activate(`${folders} button`, 'Refresh');
  }
  async function checkCards(withPreview) {
    await context.until(() => ui.evaluate(`${tiles}.length === ${fixture.eligible.length}`), 'cached local folder cards');
    assert.equal(await ui.evaluate(`(${reveal})(${alpha})`), true, 'Alpha-preview tile visible in the gallery');
    await context.until(() => ui.evaluate(`${alpha}?.closest('.hqp-cell[data-visible="true"]') &&
      ${tiles}.every(tile => tile.querySelector('.hqp-frame-empty, img.hqp-thumb')) &&
      !!${alpha}?.querySelector('img.hqp-thumb') === ${withPreview}`), 'local preview frames settled');
    const cards = await ui.evaluate(`${tiles}.map(tile => ({
      title: tile.querySelector('.hqp-tile-title').textContent,
      images: tile.querySelectorAll('img').length,
      empty: !!tile.querySelector('.hqp-frame-empty')
    }))`);
    assert.deepEqual(cards.map(card => card.title).sort(), fixture.eligible);
    for (const card of cards) {
      const expected = withPreview && card.title === 'Alpha-preview';
      assert.equal(card.images, expected ? 1 : 0, `${card.title} image count`);
      assert.equal(card.empty, !expected, `${card.title} empty frame`);
    }
  }

  await refreshFolders();
  await context.until(() => ui.evaluate(`${tiles}.length === ${fixture.eligible.length}`), 'eligible local folder cards');
  const ref = { digest: fixture.previewDigest, mediaType: 'image/png', bytes: context.fixtures.previewBytes };
  const preview = await ui.evaluate(`window.hqServices.design.call('catalog.preview', {ref:${JSON.stringify(ref)}}).then(r => r.ok ? {ok:true,bytes:Array.from(r.value)} : r)`);
  assert.equal(preview.ok, true);
  const preloadBytes = Buffer.from(preview.bytes);
  assert.deepEqual(preloadBytes, fixture.preview.png);
  assert.equal(`sha256:${sha256(preloadBytes)}`, fixture.previewDigest);
  async function displayedCard() {
    await checkCards(true);
    const { url, ...decoded } = await ui.evaluate(`(async () => {
      const img = ${alpha}.querySelector('img.hqp-thumb');
      await img.decode();
      const width = img.naturalWidth, height = img.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, Math.floor(width / 2), Math.floor(height / 2), 1, 1, 0, 0, 1, 1);
      return { url: img.currentSrc, width, height, centerRgba: [...ctx.getImageData(0, 0, 1, 1).data],
        visible: img === ${alpha}.querySelector('img.hqp-thumb') && (${reveal})(img) };
    })()`);
    const data = /^data:(image\/png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(url);
    assert.ok(data, 'Alpha-preview displays a PNG data URL');
    const bytes = Buffer.from(data[2], 'base64');
    assert.ok(data[2] === bytes.toString('base64'), 'Alpha-preview data URL uses canonical base64');
    const displayedPreview = { ...decoded, mediaType: data[1], bytes: bytes.length, digest: `sha256:${sha256(bytes)}` };
    const { width, height, centerRgba } = fixture.preview;
    assert.deepEqual(displayedPreview, { ...ref, width, height, centerRgba, visible: true });
    return displayedPreview;
  }
  const displayedPreview = await displayedCard();
  await context.capture('local-folder-catalog');
  await ui.sources();
  await activate(`${SOURCE_SECTION} button`, 'Refresh Local projects');
  const ready = await ui.sourceRow('Local projects', 'ready');
  const entries = (await ui.readSources('list')).filter(item => item.entry.rootId === fixture.rootId).map(item => item.entry);
  assert.deepEqual(entries.map(entry => entry.relativePath).sort(), fixture.eligible);
  for (const entry of entries) assert.deepEqual(entry.previews.map(ref => ref.digest), entry.relativePath === 'Alpha-preview' ? [fixture.previewDigest] : []);
  assert.ok(ready.generation > fixture.generation);
  const persisted = JSON.parse(await readFile(join(context.profile, 'design-catalog.json'), 'utf8'));
  assert.equal(persisted.generation, ready.generation);
  await showFolders();
  await checkCards(false);
  await context.restartApp();
  await showFolders();
  await checkCards(false);
  await context.capture('local-folder-cached');
  await ui.sources();
  assert.deepEqual(await ui.sourceRow('Local projects', 'ready'), ready);
  assert.deepEqual((await ui.readSources('list')).filter(item => item.entry.rootId === fixture.rootId).map(item => item.entry), entries);
  // A cold placeholder is insufficient. Make the image visible again, then
  // withdraw its source with the same Design view and document still alive.
  await refreshFolders();
  assert.deepEqual(await displayedCard(), displayedPreview);
  // One Design scan also renews the source that Settings lists, so the folder is not read twice.
  const rescanned = await context.until(async () => (await ui.readSources('status')).find(source =>
    source.sourceId === ready.sourceId && source.state === 'ready' && source.generation > ready.generation), 'Design scan renews the Settings source');
  await context.capture('local-folder-reloaded');
  const renderer = await ui.evaluate('performance.timeOrigin');
  await fixture.makeUnavailable();
  await activate(`${folders} button`, 'Refresh');
  await context.until(() => ui.evaluate(`document.querySelector('${folders} [role="alert"]')?.textContent.includes('Cached projects remain available')`), 'failed local refresh retains cards');
  await checkCards(false);
  assert.equal(await ui.evaluate('performance.timeOrigin'), renderer);
  await context.capture('local-folder-last-good');
  await ui.sources();
  await activate(`${SOURCE_SECTION} button`, 'Refresh Local projects');
  const stale = await ui.sourceRow('Local projects', 'stale');
  assert.equal(stale.lastSuccessAt, rescanned.lastSuccessAt);
  assert.deepEqual((await ui.readSources('list')).filter(item => item.entry.rootId === fixture.rootId).map(item => item.entry), entries);
  await showFolders();
  await checkCards(false);
  context.held({ scenario: 'HQ-07', eligible: fixture.eligible, previewDigest: fixture.previewDigest,
    displayedPreview, noImagesAfterInventoryRefresh: true, cachedWithoutImage: true,
    displayedBeforeFailureInSameRenderer: true, noImagesAfterFailedRefresh: true,
    generationBeforeRestart: ready.generation, generationAfterRestart: ready.generation, lastGoodAfterFailure: true,
    selection: 'Harness-preseeded persisted root; native chooser untested',
    heldEdge: 'Native folder chooser untested. HQ-07 remains held for release qualification.',
    negatives: ['symlink child', 'hidden/invalid segment', 'ordinary file', 'symlink preview', 'escaping .hq directory', 'bad raster bytes'] });
}

export async function galleryScenario(context, gallery = context.fixtures.gallery) {
  const distinct = gallery.distinctHost === true;
  context.begin(distinct ? 'remote-gallery-distinct-host' : 'remote-gallery-source');
  const ui = uiDriver(context);
  const label = distinct ? 'Acceptance distinct-host gallery' : 'Acceptance gallery';
  const capture = name => context.capture((distinct ? 'gallery-host-' : 'gallery-') + name);
  const ledger = () => gallery.readLedger ? gallery.readLedger() : gallery.ledger;
  async function captureSettings(name) {
    await ui.evaluate(`new Promise(resolve => { document.querySelector(${JSON.stringify(SOURCE_SECTION)}).scrollIntoView({block:'start'}); requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))); })`);
    // Settings scrolls inside its own pane and stops at the content end: accept a fully visible panel.
    await context.until(() => ui.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(SOURCE_SECTION)}).getBoundingClientRect(); return r.top >= 0 && (r.top < 100 || r.bottom <= innerHeight); })()`), 'Project sources section visible for evidence');
    await capture(name);
  }
  async function reloadProjects() {
    await context.domain('Design');
    // With no other sources, Reload starts inside the Repository folders disclosure.
    await context.until(() => ui.evaluate(`!!document.querySelector('.hqe-sources')`), 'saved source controls');
    await ui.evaluate(`document.querySelector('.hqs-repositories:not([open]):has(.hqe-sources) > summary')?.click()`);
    await context.until(() => ui.evaluate(`[...document.querySelectorAll('.hqe-sources button:enabled')]
      .some(b => b.textContent.trim() === 'Reload saved sources' && b.checkVisibility())`), 'visible saved source reload');
    await ui.click('Reload saved sources', '.hqe-sources');
  }
  await ui.sources();
  if (await ui.evaluate(`[...document.querySelectorAll(${JSON.stringify(SOURCE_SECTION + ' button[aria-controls="gallery-form"]')})].some(b => b.getAttribute('aria-expanded') !== 'true')`)) {
    await ui.click('Enroll a gallery…', SOURCE_SECTION);
  }
  await ui.fill('Gallery label', label);
  await ui.fill('Gallery base URL', gallery.origin);
  await ui.click('Enroll gallery', SOURCE_SECTION);
  const ready = await ui.sourceRow(label, 'ready');
  const listed = (await ui.readSources('list')).filter(item => item.entry.hostId === ready.hostId);
  assert.equal(listed.length, 1);
  assert.equal(listed[0].entry.displayName, GALLERY_TITLE);
  assert.equal(listed[0].entry.metadata.inventoryIntegrity, 'sha256-verified');
  const expected = ['registry-export-manifest.json', 'data/gallery-index.json', 'projects/synthetic/data/collection.json'];
  const enrolledLedger = await ledger();
  assert.deepEqual(enrolledLedger.map(entry => entry.path), expected.map(path => '/' + path));
  for (const entry of enrolledLedger) {
    assert.equal(entry.method, 'GET'); assert.equal(entry.status, 200);
    assert.equal(entry.sha256, gallery.digests[entry.path.slice(1)]);
  }
  const registryPath = join(context.profile, 'sources/registry.json');
  const registry = JSON.parse(await readFile(registryPath, 'utf8'));
  const saved = registry.sources.find(source => source.sourceId === ready.sourceId);
  assert.equal(saved.base, gallery.origin);
  assert.deepEqual(saved.snapshot.entries, listed.map(item => item.entry));
  await reloadProjects();
  await context.until(() => ui.evaluate(`document.querySelector('select[aria-label="Interactive source project"]')?.textContent.includes(${JSON.stringify(GALLERY_TITLE)})`), 'gallery project available for interactive selection');
  await capture('enrolled');
  await ui.sources();
  await ui.sourceRow(label, 'ready');
  await captureSettings('enrolled-settings');
  await context.restartApp();
  await ui.sources();
  assert.deepEqual(await ui.sourceRow(label, 'ready'), ready);
  assert.deepEqual((await ui.readSources('list')).filter(item => item.entry.hostId === ready.hostId), listed);
  assert.equal((await ledger()).length, 3, 'restart reads persisted snapshot without fetching it again');
  const failures = [];
  for (const mode of ['bad-digest', 'malformed', 'down']) {
    if (mode === 'down') await gallery.stop(); else await gallery.setMode(mode);
    await ui.click(`Refresh ${label}`, SOURCE_SECTION);
    const stale = await ui.sourceRow(label, 'stale');
    assert.ok(stale.generation > (failures.at(-1)?.generation ?? ready.generation));
    assert.equal(stale.lastSuccessAt, ready.lastSuccessAt);
    assert.deepEqual((await ui.readSources('list')).filter(item => item.entry.hostId === ready.hostId).map(item => item.entry), saved.snapshot.entries);
    const current = JSON.parse(await readFile(registryPath, 'utf8')).sources.find(source => source.sourceId === ready.sourceId);
    assert.deepEqual(current.snapshot, saved.snapshot);
    failures.push({ mode, state: stale.state, generation: stale.generation });
  }
  await captureSettings('last-good-stale');
  await reloadProjects();
  const card = `${GALLERY_TITLE} on ${label}, read-only source entry`;
  await context.until(() => ui.evaluate(`(() => {
    const tiles = [...document.querySelectorAll('section[aria-label="Project gallery"] button.hqp-tile-source')]
      .filter(tile => tile.getAttribute('aria-label') === ${JSON.stringify(card)});
    const picker = document.querySelector('select[aria-label="Interactive source project"]');
    const shows = (selector, text) => {
      const field = tiles[0].querySelector(selector);
      return field?.checkVisibility() && field.textContent === text;
    };
    return tiles.length === 1 && tiles[0].checkVisibility() &&
      shows('.hqp-tile-title', ${JSON.stringify(GALLERY_TITLE)}) && shows('.hqp-read-only', 'Read-only') &&
      shows('.hqp-freshness[data-status="offline"]', 'Offline') &&
      !!picker && !picker.textContent.includes(${JSON.stringify(GALLERY_TITLE)});
  })()`), 'offline gallery remains readable in Projects and absent from interactive choices');
  await capture('last-good-project');
  await ui.sources();
  await ui.click(`Remove enrollment for ${label}`, SOURCE_SECTION);
  await ui.click('Remove enrollment', `${SOURCE_SECTION} [role="group"][aria-label=${JSON.stringify(`Confirm removal of ${label}`)}]`);
  await context.until(async () => !(await ui.readSources('status')).some(source => source.sourceId === ready.sourceId), 'gallery enrollment removed');
  assert.equal((await ui.readSources('list')).some(item => item.entry.hostId === ready.hostId), false);
  assert.deepEqual(await gallery.diskDigests(), gallery.digests);
  assert.equal(JSON.parse(await readFile(registryPath, 'utf8')).sources.find(source => source.sourceId === ready.sourceId)?.active, false);
  await context.until(() => ui.evaluate(`!(${SOURCE_ROW})(${JSON.stringify(label)})`), 'removed gallery absent from settings');
  await captureSettings('removed');
  if (distinct) await gallery.restore();
  const removedLedger = await ledger();
  await context.restartApp();
  await ui.sources();
  assert.equal((await ui.readSources('status')).some(source => source.sourceId === ready.sourceId), false);
  assert.deepEqual(await gallery.diskDigests(), gallery.digests);
  assert.deepEqual(await ledger(), removedLedger, 'removed enrollment stays absent without fetch after restore/restart');
  await captureSettings('removed-after-restart');
  context.passed({ scenario: distinct ? 'HQ-09H' : 'HQ-09', topology: distinct ? 'distinct-host HTTP behind owned SSH relay' : 'same-host loopback', sourceId: ready.sourceId, hostId: ready.hostId,
    digests: gallery.digests, generationBeforeRestart: ready.generation, failures, removalRetainsFiles: true,
    restartWithoutFetch: true, removedRestartWithoutFetch: true,
    ...(distinct ? { binding: gallery.binding, remoteObservations: gallery.observations } : { distinctHostQualification: 'Separate HQ-09H row requires explicit host binding' }) });
}
