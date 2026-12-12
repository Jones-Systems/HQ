/**
 * 500 synthetic projects: lazy summaries and thumbnails, measured.
 * No time budget is promised; timings are reported as diagnostics only.
 * Server rendering proves the rendered tile count is bounded; it is not
 * browser layout evidence (see the harness for actual browser runtime).
 */
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { createProjectsController } from '../src/controller.ts';
import type { PreviewRef } from '../src/contract.ts';
import type { Priority } from '../src/loader.ts';
import { createProvisionalLocalRegistry } from '../src/registry.ts';
import { DEFAULT_GRID_METRICS, layoutGrid, planThumbnails, visibleBlocks } from '../src/grid.ts';
import { ProjectsSection } from '../src/views/section.ts';
import { contentKey } from '../src/repository.ts';
import { createFakeClock, createFakeThumbnailPort, createSpyStorage, seedSyntheticWorkspace, sequentialIds } from '../fakes/index.ts';

const COUNT = 500;
const VIEWPORT = { width: 1200, height: 800 };

// Only the completion signals can pass a check. The deadline diagnoses a stalled subscription.
async function untilComplete(work: Promise<unknown>, outstanding: () => string) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Gallery stalled: ${outstanding()}`)), 10_000);
  });
  try { await Promise.race([work, deadline]); }
  finally { clearTimeout(timer); }
}

test(`gallery with ${COUNT} synthetic projects loads summaries and thumbnails lazily (measured)`, async (t) => {
  const storage = createSpyStorage();
  const thumbnails = createFakeThumbnailPort();
  const clock = createFakeClock();
  const seedStart = performance.now();
  const { projectIds } = await seedSyntheticWorkspace(storage, thumbnails, COUNT, { clock });
  t.diagnostic(`seed ${COUNT} projects: ${(performance.now() - seedStart).toFixed(1)} ms`);

  const registry = createProvisionalLocalRegistry({ storage, clock, ids: sequentialIds() });
  const controller = createProjectsController({ registry, storage, thumbnails, clock });
  controller.setGalleryFilters({ groupBy: 'none' });
  const startAt = performance.now();
  await controller.start();
  const snapshot = controller.getSnapshot();
  const listed = snapshot.gallery.reduce((sum, group) => sum + group.items.length, 0);
  t.diagnostic(`registry list + gallery model (${listed} items): ${(performance.now() - startAt).toFixed(1)} ms`);
  assert.equal(listed, COUNT);
  const contentReads = () => storage.calls.filter((call) => call.op === 'read' && call.key.startsWith('design.projects/content/')).length;
  assert.equal(contentReads(), 0, 'listing reads no project content');

  // Server render: only blocks near the viewport are in the markup.
  const renderStart = performance.now();
  const html = renderToString(createElement(ProjectsSection, { controller, gallery: { initialViewport: VIEWPORT } }));
  const renderMs = performance.now() - renderStart;
  const renderedTiles = (html.match(/data-key="workspace:/gu) ?? []).length;
  t.diagnostic(`server render: ${renderMs.toFixed(1)} ms, ${renderedTiles} of ${COUNT} tiles in markup, ${html.length} bytes`);
  assert.match(html, /data-total-tiles="500"/u);
  assert.ok(renderedTiles > 0 && renderedTiles <= 30, `rendered ${renderedTiles}`);
  assert.equal(thumbnails.requested.length, 0, 'rendering alone fetches nothing');

  // What the mounted grid does: visible tiles request summaries, then covers.
  const layout = layoutGrid(controller.getSnapshot().gallery, { width: VIEWPORT.width, ...DEFAULT_GRID_METRICS });
  const releases: Array<() => void> = [];
  const releaseViewport = () => { for (const release of releases.splice(0)) release(); };
  t.after(() => { releaseViewport(); controller.dispose(); });
  const mountViewport = async (scrollTop: number) => {
    releaseViewport();
    const tiles = visibleBlocks(layout, scrollTop, VIEWPORT.height).filter((block) => block.type === 'tile');
    const projects = tiles.flatMap(({ item }) => item.kind === 'workspace' ? [item.projectId] : []);
    assert.equal(projects.length, tiles.length);
    const missing = () => projects.filter((id) => !controller.getSnapshot().summaries.has(id));
    const ready = new Promise<void>((resolve) => {
      const check = () => { if (!missing().length) resolve(); };
      releases.push(controller.subscribe(check));
      check();
    });
    for (const id of projects) releases.push(controller.requestSummary(id, 'visible'));
    await untilComplete(ready, () => `missing summaries for ${missing().join(', ')}`);
    return tiles.length;
  };
  const lazyStart = performance.now();
  const visibleCount = await mountViewport(0);
  assert.equal(contentReads(), visibleCount, 'one content read per visible tile');
  const withCovers = layoutGrid(controller.getSnapshot().gallery, { width: VIEWPORT.width, ...DEFAULT_GRID_METRICS });
  const plan = planThumbnails(withCovers, 0, VIEWPORT.height, { prefetchRows: 2, maxPrefetch: 12 });
  const verified = (ref: PreviewRef, priority: Priority) => new Promise<void>((resolve, reject) => {
    releases.push(controller.thumbnails.subscribe(ref, priority, (state) => {
      if (state.status === 'ready') resolve();
      if (state.status === 'error') reject(new Error(`${ref.digest}: ${state.reason}`));
    }));
  });
  await untilComplete(Promise.all([
    ...plan.visible.map((ref) => verified(ref, 'visible')),
    ...plan.prefetch.map((ref) => verified(ref, 'prefetch')),
  ]), () => `thumbnail loader ${JSON.stringify(controller.thumbnails.stats())}`);
  t.diagnostic(`first viewport: ${visibleCount} visible tiles, ${thumbnails.requested.length} thumbnail fetches, ${(performance.now() - lazyStart).toFixed(1)} ms`);
  const visibleCovers = new Set(visibleBlocks(withCovers, 0, VIEWPORT.height)
    .flatMap((block) => (block.type === 'tile' && block.item.thumbnail ? [block.item.thumbnail.digest] : [])));
  assert.ok(visibleCovers.size > 0);
  assert.equal(plan.visible.length, visibleCovers.size, 'one request per distinct visible digest');
  assert.deepEqual(new Set(thumbnails.requested), new Set([...visibleCovers, ...plan.prefetch.map((ref) => ref.digest)]));
  assert.equal(new Set(thumbnails.requested).size, thumbnails.requested.length, 'duplicate digests are fetched once');
  assert.ok(thumbnails.requested.length <= visibleCovers.size + 12);
  assert.equal(controller.thumbnails.stats().completed, thumbnails.requested.length);

  // Scroll to the middle: earlier tiles release; requests stay bounded.
  const middle = layout.totalHeight / 2;
  const nextVisible = await mountViewport(middle);
  assert.equal(contentReads(), visibleCount + nextVisible);
  assert.ok(controller.getSnapshot().summaries.size < COUNT / 10, `summaries loaded: ${controller.getSnapshot().summaries.size}`);
  assert.ok(projectIds.length === COUNT && storage.raw('workspace', contentKey(projectIds[COUNT - 1]!)) !== undefined);
  releaseViewport();
  t.diagnostic(`after mid-scroll: ${contentReads()} content reads, ${thumbnails.requested.length} thumbnail fetches of ${COUNT} projects`);
});
