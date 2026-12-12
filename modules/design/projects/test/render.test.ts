/**
 * Server rendering and a synthetic DOM exercise component output and ownership.
 * Browser layout, painting and image decoding need the renderer.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { act, createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { Window } from 'happy-dom';
import { createProjectsController } from '../src/controller.ts';
import { galleryMetrics } from '../src/grid.ts';
import { createProvisionalLocalRegistry } from '../src/registry.ts';
import { ProjectsSection } from '../src/views/section.ts';
import { previewRatio } from '../src/views/frame.ts';
import { contentKey } from '../src/repository.ts';
import { projectId, versionId, viewId } from '../src/ids.ts';
import {
  createFakeCatalog, createFakeClock, createFakeThumbnailPort, createSpyStorage, previewRefFor, seedSyntheticWorkspace,
  sequentialIds, syntheticCatalogEntry, syntheticPng,
} from '../fakes/index.ts';

async function open(controller: ReturnType<typeof createProjectsController>, id: ReturnType<typeof projectId>) {
  controller.openProject(id);
  if (controller.getSnapshot().active?.status !== 'loading') return;
  await new Promise<void>((resolve) => {
    const unsubscribe = controller.subscribe(() => {
      if (controller.getSnapshot().active?.status === 'loading') return;
      unsubscribe();
      resolve();
    });
  });
}

async function render(prepare?: (controller: ReturnType<typeof createProjectsController>, ids: ReturnType<typeof projectId>[]) => Promise<void> | void) {
  const storage = createSpyStorage();
  const thumbnails = createFakeThumbnailPort();
  const clock = createFakeClock();
  const { projectIds } = await seedSyntheticWorkspace(storage, thumbnails, 3, { clock, namePrefix: 'Atlas' });
  storage.seed('workspace', contentKey(projectId('future-project')), { schema: 'hq.design.project-content/v7', projectId: 'future-project' });
  const catalog = createFakeCatalog([
    syntheticCatalogEntry(1, { displayName: 'Atlas 1', status: 'stale', remote: 'example.invalid/atlas' }),
    syntheticCatalogEntry(2, { displayName: 'Ledger', status: 'missing-at-source', host: 'fake-host-b', hostLabel: 'Synthetic host B' }),
  ]);
  const controller = createProjectsController({
    registry: createProvisionalLocalRegistry({ storage, clock, ids: sequentialIds() }), storage, thumbnails, catalog, clock,
  });
  await controller.start();
  await prepare?.(controller, projectIds);
  return renderToString(createElement(ProjectsSection, { controller }));
}

describe('rendered projects section (server render)', { timeout: 10_000 }, () => {
  test('gallery labels device-local projects and marks source entries read-only with host and freshness', async () => {
    const html = await render();
    assert.match(html, /data-registry="provisional-local"/u);
    assert.match(html, /On this device/u);
    assert.match(html, /Projects saved on this device/u);
    assert.match(html, /Atlas 1 on Synthetic host A, read-only source entry/u);
    assert.match(html, /Stale/u);
    assert.match(html, /Missing at source/u);
    assert.equal((html.match(/data-key="workspace:/gu) ?? []).length, 3);
    assert.equal((html.match(/data-key="source:/gu) ?? []).length, 2, 'same-titled source entry stays separate');
    assert.match(html, /aria-label="Project gallery"/u);
    assert.match(html, /New project/u);
  });

  test('collapsed gallery group renders its header with aria-expanded=false and no tiles', async () => {
    const html = await render((controller) => controller.toggleGroup('origin:source'));
    assert.match(html, /aria-expanded="false"[^>]*>.*Source catalog \(read-only\)/u);
    assert.equal((html.match(/data-key="source:/gu) ?? []).length, 0);
  });

  test('project detail shows several views, versions, selection and collapse', async () => {
    const html = await render(async (controller, ids) => {
      await open(controller, ids[2]!);
      controller.select(viewId('fake-view-3-1'), versionId('fake-version-3-1-2'));
      controller.toggleView(viewId('fake-view-3-2'));
    });
    assert.match(html, /All projects/u);
    assert.match(html, /data-view="fake-view-3-1"/u);
    assert.match(html, /data-view="fake-view-3-2"/u);
    assert.match(html, /data-view="fake-view-3-3"/u);
    assert.match(html, /aria-pressed="true" data-version="fake-version-3-1-2"/u);
    assert.doesNotMatch(html, /hqp-version-actions/u, 'only supplied callbacks create actions');
    assert.doesNotMatch(html, /hqp-version-guide/u, 'a host without callbacks never advertises version actions');
    assert.match(html, /aria-expanded="false" aria-controls="hqp-view-fake-view-3-2"/u);
    assert.doesNotMatch(html, /data-version="fake-version-3-2-/u, 'collapsed view hides its versions');
    assert.match(html, /Versions are immutable/u);
    assert.match(html, /Linking is always explicit/u);
  });

  test('a portrait capture in a landscape viewport uses its own proportions before decoding', async () => {
    const html = await render(async (controller, ids) => {
      await open(controller, ids[0]!);
      assert.ok((await controller.addView('Tall page', 'page')).ok);
      const active = controller.getSnapshot().active;
      assert.ok(active?.status === 'ready');
      const thumbnail = await previewRefFor(syntheticPng(90, 12, 24), 'image/png', 12, 24);
      assert.ok((await controller.addVersion({
        viewId: active.content.views.at(-1)!.id, label: 'Full page', origin: 'synthetic-fixture', thumbnail,
        capture: { route: '/tall', viewport: { w: 1280, h: 800, dpr: 1 } },
      })).ok);
    });
    assert.match(html, /data-layout="landscape"/u);
    assert.match(html, /data-layout="portrait".*Full page.*--hqp-ratio:0\.5/u);
    assert.match(html, /Full page, 1280×800/u, 'the accessible label still describes the recorded viewport');
  });

  test('a future-schema project opens read-only with an explanation', async () => {
    const html = await render(async (controller) => {
      await open(controller, projectId('future-project'));
    });
    assert.match(html, /Read-only/u);
    assert.match(html, /newer format \(hq\.design\.project-content\/v7\); opened read-only/u);
    assert.match(html, /Not in registry/u);
  });
});

test('mounted gallery prioritizes the viewport, hands off pending reads and honors zero retention on return', { timeout: 10_000 }, async (t) => {
  const storage = createSpyStorage();
  const thumbnails = createFakeThumbnailPort();
  thumbnails.mode = 'manual';
  const clock = createFakeClock();
  const { projectIds } = await seedSyntheticWorkspace(storage, thumbnails, 1, { clock, namePrefix: 'Atlas' });
  const sources = await Promise.all([0, 2, 3, 4, 5, 6].map(async (index) => {
    const bytes = syntheticPng(index + 1);
    const preview = await previewRefFor(bytes);
    thumbnails.add(preview, bytes);
    return syntheticCatalogEntry(index, { displayName: `Atlas ${index}`, preview });
  }));
  const controller = createProjectsController({
    registry: createProvisionalLocalRegistry({ storage, clock, ids: sequentialIds() }), storage, thumbnails, clock,
    catalog: createFakeCatalog(sources), limits: { thumbnailConcurrency: 1, retainThumbnails: 0 },
  });
  await controller.start();
  await open(controller, projectIds[0]!);
  controller.backToGallery();
  controller.setGalleryFilters({ groupBy: 'none' });
  const rows = controller.getSnapshot().gallery[0]!.items;
  const metrics = galleryMetrics(240 - 12, true, { width: 13, height: 20 });
  const pitch = metrics.tileHeight + metrics.gap;
  controller.setGalleryScroll(pitch);

  const win = new Window();
  let measureGrid: () => void = () => assert.fail('grid was not observed');
  class SyntheticResizeObserver {
    readonly measure: () => void;
    constructor(measure: () => void) { this.measure = measure; }
    observe(node: Element) { if (node.classList.contains('hqp-scroller')) measureGrid = this.measure; }
    disconnect() {}
  }
  const globals = {
    window: win, document: win.document, HTMLElement: win.HTMLElement,
    ResizeObserver: SyntheticResizeObserver, IS_REACT_ACT_ENVIRONMENT: true,
  };
  const prior = Object.keys(globals).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const);
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, value });
  const { createRoot } = await import('react-dom/client');
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  t.after(async () => {
    try {
      await act(async () => { root.unmount(); });
      controller.dispose();
      await win.happyDOM.close();
    } finally {
      for (const [key, descriptor] of prior) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor);
        else Reflect.deleteProperty(globalThis, key);
      }
    }
  });
  const section = createElement(ProjectsSection, {
    controller, gallery: { initialViewport: { width: 240, height: 240 }, maxPrefetch: 3, onOpenSource: () => {} },
  });
  const visible = () => host.querySelector<HTMLButtonElement>('[data-visible="true"] button[data-key]')!;
  const resize = (size: number) => act(async () => {
    const grid = host.querySelector('.hqp-scroller')!;
    for (const property of ['clientWidth', 'clientHeight']) Object.defineProperty(grid, property, { configurable: true, value: size });
    measureGrid();
  });
  await act(async () => { root.render(section); });
  assert.equal(thumbnails.requested.length, 0, 'no provisional reads before measurement');
  await resize(240);
  const first = rows[1]!.thumbnail!;
  assert.match(visible().textContent ?? '', /Continue/u);
  assert.deepEqual(thumbnails.requested, [first.digest], 'the preceding overscan row cannot take the only slot');
  await act(async () => { controller.setGalleryScroll(2 * pitch); });
  assert.deepEqual(thumbnails.aborted, [], 'the old visible row is still a prefetch');
  await act(async () => { controller.setGalleryScroll(3 * pitch); });
  const current = rows[3]!.thumbnail!;
  assert.deepEqual(thumbnails.aborted, [first.digest]);
  assert.deepEqual(thumbnails.requested, [first.digest, current.digest], 'the new visible row overtakes queued prefetches');
  const tile = visible();
  tile.focus();
  assert.equal(current.w, undefined);
  assert.equal(current.h, undefined);
  assert.equal(previewRatio(current), undefined, 'a dimensionless reference cannot size the raster');
  await act(async () => {
    let release: (() => void) | undefined;
    try {
      await new Promise<void>((resolve, reject) => {
        release = controller.thumbnails.subscribe(current, 'visible', (state) => {
          if (state.status === 'ready') resolve();
          if (state.status === 'error') reject(new Error(state.reason));
        });
        thumbnails.resolveAll();
      });
    } finally { release?.(); }
  });
  const image = tile.querySelector('img');
  assert.ok(image);
  // Happy DOM reads the PNG header and fires load as soon as React assigns the data URL.
  assert.equal(image.naturalWidth, 32);
  assert.equal(image.naturalHeight, 20);
  assert.equal(image.getAttribute('width'), '32');
  assert.equal(image.getAttribute('height'), '20');
  assert.equal(tile.querySelector<HTMLElement>('.hqp-frame')?.style.getPropertyValue('--hqp-raster-width'), '32px');
  assert.equal(document.activeElement, tile);
  await resize(0);
  const { retained, running, queued } = controller.thumbnails.stats();
  assert.deepEqual({ retained, running, queued }, { retained: 0, running: 0, queued: 0 });
  await resize(240);
  assert.equal(visible().dataset.key, tile.dataset.key);
  assert.equal(visible().querySelector('img'), null, 'the renderer must not resurrect an evicted URL while the new read is pending');
  assert.equal(thumbnails.requested.at(-1), current.digest);
  const reads = thumbnails.requested.length;
  await act(async () => { root.render(null); });
  assert.equal(thumbnails.requested.length, reads, 'leaving a busy gallery discards its queued prefetches');
  assert.equal(controller.thumbnails.stats().running, 0);
  assert.equal(controller.thumbnails.stats().queued, 0);
});
