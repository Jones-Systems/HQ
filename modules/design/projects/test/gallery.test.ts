import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import type { PreviewRef } from '../src/contract.ts';
import { buildGalleryItems, DEFAULT_GALLERY_FILTERS, queryGallery, type GalleryFilters, type GalleryItem } from '../src/gallery.ts';
import { galleryKeyTarget, galleryMetrics, layoutGrid, planThumbnails, visibleBlocks } from '../src/grid.ts';
import { createThumbnailLoader, LazyLoader, verifiedDataUrl, type LoadState, type ThumbnailLoader } from '../src/loader.ts';
import { hostId, projectId, sourceProjectId } from '../src/ids.ts';
import type { ProjectSummary } from '../src/content.ts';
import { swapPrefetch } from '../src/views/hooks.ts';
import { createFakeThumbnailPort, previewRefFor, syntheticCatalogEntry, syntheticPng } from '../fakes/index.ts';

const at = '2026-01-01T00:00:00.000Z';
const filters = (change: Partial<GalleryFilters> = {}): GalleryFilters => ({ ...DEFAULT_GALLERY_FILTERS, ...change });
const flat = (groups: ReturnType<typeof queryGallery>) => groups.flatMap((group) => group.items);

function fixture(): GalleryItem[] {
  const remote = 'github.com/example/checkout';
  return buildGalleryItems({
    projects: [
      { id: projectId('p-checkout'), name: 'Checkout', createdAt: at },
      { id: projectId('p-atlas'), name: 'Atlas', createdAt: at },
    ],
    summaries: new Map<ReturnType<typeof projectId>, ProjectSummary>(),
    catalog: [
      syntheticCatalogEntry(1, { displayName: 'Checkout', remote, status: 'fresh' }),
      syntheticCatalogEntry(2, { displayName: 'Checkout', remote, status: 'stale', host: 'fake-host-b', hostLabel: 'Synthetic host B' }),
      syntheticCatalogEntry(3, { displayName: 'Ledger', status: 'missing-at-source' }),
    ],
    links: new Map([[sourceProjectId('fake-source-1'), [projectId('p-checkout')]]]),
  });
}

describe('gallery model', () => {
  test('matching titles and remotes never merge workspace and source records', () => {
    const items = flat(queryGallery(fixture(), filters({ query: 'checkout', groupBy: 'none' }), new Set()));
    assert.equal(items.length, 3);
    assert.deepEqual(items.map((item) => item.key).sort(), ['source:fake-source-1', 'source:fake-source-2', 'workspace:p-checkout']);
    const linked = items.find((item) => item.key === 'source:fake-source-1');
    assert.deepEqual(linked?.kind === 'source' ? linked.linkedProjectIds : null, ['p-checkout'], 'only the explicit link is shown');
    const unlinked = items.find((item) => item.key === 'source:fake-source-2');
    assert.deepEqual(unlinked?.kind === 'source' ? unlinked.linkedProjectIds : null, []);
  });

  test('filters by origin, host and freshness; host/freshness filters exclude workspace projects', () => {
    const items = fixture();
    assert.equal(flat(queryGallery(items, filters({ origin: 'workspace' }), new Set())).length, 2);
    assert.equal(flat(queryGallery(items, filters({ origin: 'source' }), new Set())).length, 3);
    assert.deepEqual(flat(queryGallery(items, filters({ hosts: [hostId('fake-host-b')] }), new Set())).map((item) => item.key), ['source:fake-source-2']);
    assert.deepEqual(flat(queryGallery(items, filters({ freshness: ['missing-at-source'] }), new Set())).map((item) => item.title), ['Ledger']);
  });

  test('groups collapse and expand while reporting their hidden counts', () => {
    const groups = queryGallery(fixture(), filters({ groupBy: 'origin' }), new Set(['origin:source']));
    assert.deepEqual(groups.map((group) => [group.key, group.total, group.items.length, group.collapsed]),
      [['origin:workspace', 2, 2, false], ['origin:source', 3, 0, true]]);
    const byHost = queryGallery(fixture(), filters({ groupBy: 'host' }), new Set());
    assert.deepEqual(byHost.map((group) => group.label), ['This workspace', 'Synthetic host A', 'Synthetic host B']);
  });

  test('name sort is stable and deterministic', () => {
    const titles = flat(queryGallery(fixture(), filters({ groupBy: 'none' }), new Set())).map((item) => item.title);
    assert.deepEqual(titles, ['Atlas', 'Checkout', 'Checkout', 'Checkout', 'Ledger']);
  });

  test('recent sort uses actual activity, not the time a new empty document was read', () => {
    const empty = projectId('empty');
    const edited = projectId('edited');
    const items = buildGalleryItems({
      projects: [
        { id: empty, name: 'Empty', createdAt: at },
        { id: edited, name: 'Edited', createdAt: at },
        { id: projectId('new'), name: 'New', createdAt: '2026-03-01T00:00:00.000Z' },
      ],
      summaries: new Map<ReturnType<typeof projectId>, ProjectSummary>([
        [empty, { projectId: empty, viewCount: 0, versionCount: 0, linkedSources: [], updatedAt: '2026-08-01T00:00:00.000Z' }],
        [edited, { projectId: edited, viewCount: 1, versionCount: 1, linkedSources: [], updatedAt: '2026-05-01T00:00:00.000Z' }],
      ]),
      catalog: [], links: new Map(),
    });
    assert.deepEqual(flat(queryGallery(items, filters({ sort: 'recent' }), new Set())).map((item) => item.title), ['Edited', 'New', 'Empty']);
  });
});

describe('virtual grid', () => {
  const groups = (count: number) => queryGallery(buildGalleryItems({
    projects: Array.from({ length: count }, (_, index) => ({ id: projectId(`p-${index}`), name: `P${String(index).padStart(4, '0')}`, createdAt: at })),
    summaries: new Map(), catalog: [], links: new Map(),
  }), filters({ groupBy: 'none' }), new Set());

  test('lays out columns from width and returns only intersecting blocks', () => {
    const layout = layoutGrid(groups(100), { width: 1000, minTileWidth: 220, tileHeight: 200, gap: 20, headerHeight: 40 });
    assert.equal(layout.columns, 4);
    const visible = visibleBlocks(layout, 0, 500);
    assert.equal(visible[0]?.type, 'header');
    assert.equal(visible.filter((block) => block.type === 'tile').length, 12, '3 rows × 4 columns intersect 0..500');
    const lower = visibleBlocks(layout, 2000, 500);
    assert.ok(lower.every((block) => block.y < 2500 && block.y + block.height > 2000));
  });

  test('collapsed groups contribute only their header', () => {
    const collapsed = queryGallery(buildGalleryItems({ projects: [{ id: projectId('p'), name: 'P', createdAt: at }], summaries: new Map(), catalog: [], links: new Map() }),
      filters({ groupBy: 'none' }), new Set(['all']));
    const layout = layoutGrid(collapsed, { width: 800, minTileWidth: 200, tileHeight: 200, gap: 10, headerHeight: 40 });
    assert.deepEqual(layout.blocks.map((block) => block.type), ['header']);
    assert.equal(layout.totalHeight, 40);
  });

  test('narrow and enlarged layouts fit the available width and keep the last row reachable', () => {
    const entries = groups(12);
    for (const width of [150, 320, 760, 1440]) {
      const normal = layoutGrid(entries, galleryMetrics(width, true, { width: 13, height: 20 }));
      const enlarged = layoutGrid(entries, galleryMetrics(width, true, { width: 26, height: 40 }));
      assert.ok(enlarged.columns <= normal.columns);
      for (const layout of [normal, enlarged]) {
        const tiles = layout.blocks.filter((block) => block.type === 'tile');
        assert.ok(tiles.every((tile) => tile.x >= 0 && tile.x + tile.width <= width + 0.001));
        assert.equal(tiles.at(-1)!.y + tiles.at(-1)!.height, layout.totalHeight);
        assert.equal(visibleBlocks(layout, layout.totalHeight - 1, 1).at(-1)?.key, tiles.at(-1)!.key);
      }
    }
  });

  test('keyboard movement uses real rows across groups and clamps at a short last row', () => {
    const grouped = queryGallery(fixture(), filters(), new Set());
    const layout = layoutGrid(grouped, { width: 440, minTileWidth: 210, tileHeight: 200, gap: 20, headerHeight: 40 });
    const tiles = layout.blocks.filter((block) => block.type === 'tile');
    const move = (index: number, key: string) => galleryKeyTarget(tiles, key, tiles[index]!.key, 500)?.key;
    assert.equal(move(1, 'ArrowDown'), tiles[3]!.key);
    assert.equal(move(3, 'ArrowDown'), tiles[4]!.key);
    assert.equal(move(2, 'ArrowUp'), tiles[0]!.key);
    assert.equal(move(0, 'PageDown'), tiles[4]!.key);
    assert.equal(move(4, 'Home'), tiles[0]!.key);
    assert.equal(move(0, 'End'), tiles[4]!.key);
    assert.equal(move(0, 'Enter'), undefined, 'native activation is separate from movement');
    const buttons = [tiles[1]!, tiles[4]!];
    assert.equal(galleryKeyTarget(buttons, 'ArrowDown', buttons[0]!.key, 500), buttons[1], 'skip rows without openers');
    assert.equal(galleryKeyTarget(buttons, 'ArrowUp', buttons[1]!.key, 500), buttons[0]);
  });

  test('thumbnail plan requests visible tiles then a bounded, deduplicated prefetch window', async () => {
    const shared = await previewRefFor(syntheticPng(1));
    const unique = await Promise.all(Array.from({ length: 60 }, (_, index) => previewRefFor(syntheticPng(index + 2))));
    const items = buildGalleryItems({
      projects: [], summaries: new Map(), links: new Map(),
      catalog: unique.map((ref, index) => syntheticCatalogEntry(index, { displayName: `S${String(index).padStart(3, '0')}`, preview: index % 5 === 0 ? shared : ref })),
    });
    const layout = layoutGrid(queryGallery(items, filters({ groupBy: 'none' }), new Set()), { width: 1000, minTileWidth: 220, tileHeight: 200, gap: 20, headerHeight: 40 });
    const plan = planThumbnails(layout, 0, 500, { prefetchRows: 2, maxPrefetch: 5 });
    assert.ok(plan.visible.length <= 12);
    assert.equal(new Set(plan.visible.map((ref) => ref.digest)).size, plan.visible.length, 'visible digests are deduplicated');
    assert.ok(plan.prefetch.length <= 5);
    assert.ok(plan.prefetch.every((ref) => !plan.visible.some((other) => other.digest === ref.digest)));
  });
});

async function releasedRead(loader: ThumbnailLoader, ref: PreviewRef) {
  let release: (() => void) | undefined;
  try {
    return await new Promise<LoadState<string>>((resolve) => {
      release = loader.subscribe(ref, 'visible', (state) => { if (state.status !== 'pending') resolve(state); });
    });
  } finally { release?.(); }
}

describe('lazy loader', { timeout: 10_000 }, () => {
  test('prefetch, visibility and retention distinguish local sources from identical saved bytes', async () => {
    const port = createFakeThumbnailPort();
    const bytes = syntheticPng(9);
    const ref = await previewRefFor(bytes);
    port.add(ref, bytes);
    const entries = [1, 2].map(index => syntheticCatalogEntry(index, { preview: ref }));
    const reads: string[] = [];
    const loader = createThumbnailLoader(port, {
      concurrency: 1, retain: 8, maxBytesPerItem: 1 << 20,
      catalog: {
        current: () => entries, subscribe: () => () => {},
        async readPreview(entry) {
          reads.push(entry.sourceProjectId);
          return { bytes: entry === entries[0] ? bytes : syntheticPng(8), mediaType: ref.mediaType };
        },
      },
    });
    const items = buildGalleryItems({ projects: [], summaries: new Map(), links: new Map(),
      catalog: entries, sourceThumbnail: loader.sourceThumbnail });
    const layout = layoutGrid(queryGallery(items, filters({ groupBy: 'none' }), new Set()),
      { width: 240, minTileWidth: 220, tileHeight: 200, gap: 20, headerHeight: 40 });
    const plan = planThumbnails(layout, 0, 180, { prefetchRows: 2, maxPrefetch: 2 });
    assert.equal(plan.visible.length, 1);
    assert.equal(plan.prefetch.length, 1, 'the other source needs its own authorization');
    const first = plan.visible[0]!;
    assert.equal((await releasedRead(loader, ref)).status, 'ready');
    assert.equal(loader.peek(first), undefined);
    const release = loader.subscribe(first, 'prefetch', () => {});
    assert.equal((await releasedRead(loader, first)).status, 'ready');
    release();
    assert.equal((await releasedRead(loader, plan.prefetch[0]!)).status, 'error', 'no fallback after a digest mismatch');
    assert.deepEqual(reads, entries.map(entry => entry.sourceProjectId));
    assert.equal(port.requested.length, 1);
    assert.equal(loader.stats().retained, 2);
    loader.invalidateCatalog();
    assert.equal(loader.stats().retained, 1);
    assert.equal(loader.peek(ref)?.status, 'ready');
    assert.equal(loader.peek(first), undefined);
    assert.equal((await releasedRead(loader, first)).status, 'error');
    assert.equal(reads.length, 2, 'an obsolete subscription may not dispatch');
  });

  test('withdrawal aborts the old queue and ignores late bytes even when every identity is reused', async () => {
    const bytes = syntheticPng(3);
    const ref = await previewRefFor(bytes);
    const entry = syntheticCatalogEntry(1, { preview: ref });
    const signals: AbortSignal[] = [];
    let resume!: () => void;
    const delayed = new Promise<void>(resolve => { resume = resolve; });
    const loader = createThumbnailLoader(createFakeThumbnailPort(), {
      concurrency: 1, retain: 4, maxBytesPerItem: 1 << 20,
      catalog: {
        current: () => [entry], subscribe: () => () => {},
        async readPreview(_, signal) {
          signals.push(signal);
          if (signals.length === 1) await delayed;
          return { bytes, mediaType: ref.mediaType };
        },
      },
    });
    const old = loader.sourceThumbnail(entry)!;
    const observed: string[] = [];
    const stop = loader.subscribe(old, 'visible', state => observed.push(state.status));
    const other = loader.sourceThumbnail(syntheticCatalogEntry(2, { preview: ref }))!;
    const cancel = loader.subscribe(other, 'prefetch', () => {});
    assert.equal(loader.stats().queued, 1);
    loader.invalidateCatalog();
    assert.equal(signals[0]!.aborted, true);
    assert.equal(loader.stats().queued, 0);
    const next = loader.sourceThumbnail(entry)!;
    const nextRead = releasedRead(loader, next);
    await Promise.resolve();
    assert.equal(signals.length, 1, 'a canceled but unresolved read still occupies the one transport slot');
    assert.equal(loader.stats().running, 1);
    assert.equal(loader.stats().queued, 1);
    resume();
    assert.equal((await nextRead).status, 'ready');
    stop(); cancel();
    assert.equal(signals.length, 2);
    assert.deepEqual(observed, ['pending']);
    assert.equal(loader.peek(old), undefined);
    assert.equal(loader.peek(next)?.status, 'ready');
    assert.equal(loader.stats().completed, 1);
  });

  test('duplicate digests fetch once and abort only after every subscriber cancels', async () => {
    const port = createFakeThumbnailPort();
    port.mode = 'manual';
    const bytes = syntheticPng(9);
    const ref = await previewRefFor(bytes);
    port.add(ref, bytes);
    const loader = createThumbnailLoader(port, { concurrency: 2, retain: 10, maxBytesPerItem: 1 << 20 });
    const first = loader.subscribe(ref, 'visible', () => {});
    const second = loader.subscribe(ref, 'prefetch', () => {});
    assert.equal(port.requested.length, 1);
    first();
    assert.equal(port.aborted.length, 0, 'one subscriber remains');
    second();
    assert.deepEqual(port.aborted, [ref.digest]);
  });

  test('visible requests run before prefetch and concurrency is bounded', async () => {
    const order: string[] = [];
    const loader = new LazyLoader<string>({ concurrency: 1, retain: 0 });
    const request = (key: string, priority: 'visible' | 'prefetch') => new Promise<void>((resolve, reject) => {
      loader.subscribe({ key, priority, load: async () => { order.push(key); return key; } }, (state) => {
        if (state.status === 'ready') resolve();
        if (state.status === 'error') reject(new Error(state.reason));
      });
    });
    const done = Promise.all([request('running', 'prefetch'), request('later-prefetch', 'prefetch'), request('visible', 'visible')]);
    assert.equal(loader.stats().running, 1);
    assert.deepEqual(order, ['running']);
    await done;
    assert.deepEqual(order, ['running', 'visible', 'later-prefetch']);
  });

  test('releasing a large tab drops the queued reads and uses the latest visible subscribers at refill', async () => {
    const loader = new LazyLoader<string>({ concurrency: 2, retain: 0 });
    const started: string[] = [];
    const load = (key: string) => async () => { started.push(key); return key; };
    const leaving = Array.from({ length: 500 }, (_, index) => {
      const key = String(index);
      return loader.subscribe({ key, priority: 'visible', load: load(key) }, () => assert.fail('released tab received a result'));
    });
    assert.equal(loader.stats().queued, 498);
    for (const release of leaving) release();
    assert.deepEqual(started, ['0', '1'], 'cancelling one read must not start another obsolete read');
    assert.equal(loader.stats().aborted, 2);
    assert.equal(loader.stats().queued, 0);

    const done = ['a', 'b', 'c'].map((key) => new Promise<void>((resolve) => {
      loader.subscribe({ key, priority: 'prefetch', load: load(key) }, () => resolve());
    }));
    const visible = (key: string) => loader.subscribe({ key, priority: 'visible', load: load(key) }, () => {});
    const demote = visible('a');
    visible('b');
    visible('c');
    demote();
    await Promise.all(done);
    assert.deepEqual(started, ['0', '1', 'b', 'c', 'a']);
    assert.equal(loader.stats().completed, 3);
  });

  test('released failures can recover without displacing retained images or leaking a stale success', async () => {
    const port = createFakeThumbnailPort();
    const loader = createThumbnailLoader(port, { concurrency: 1, retain: 1, maxBytesPerItem: 1 << 20 });
    const first = await previewRefFor(syntheticPng(4));
    const second = await previewRefFor(syntheticPng(5));
    port.add(first, syntheticPng(4));
    assert.equal((await releasedRead(loader, first)).status, 'ready');
    assert.equal((await releasedRead(loader, { ...first, mediaType: 'image/svg+xml' })).status, 'error');
    assert.equal((await releasedRead(loader, second)).status, 'error');
    assert.equal(loader.peek(second), undefined);
    assert.equal(loader.peek(first)?.status, 'ready');
    assert.equal(loader.stats().retained, 1);
    port.add(second, syntheticPng(5));
    assert.equal((await releasedRead(loader, second)).status, 'ready');
    assert.equal(loader.peek(first), undefined);
    assert.equal(loader.stats().retained, 1);
    assert.deepEqual(port.requested, [first.digest, second.digest, second.digest]);
  });

  test('inactive data URLs obey the byte budget across tab returns, independent of the item limit', async () => {
    const port = createFakeThumbnailPort();
    const images = await Promise.all([6, 7, 8].map(async (seed) => {
      const bytes = syntheticPng(seed);
      const ref = await previewRefFor(bytes);
      port.add(ref, bytes);
      return ref;
    }));
    const [a, b, c] = images;
    const urlBytes = 'data:image/png;base64,'.length + 4 * Math.ceil(a!.bytes / 3);
    const loader = createThumbnailLoader(port, { concurrency: 1, retain: 200, maxBytesPerItem: 1 << 20, maxRetainedBytes: 2 * urlBytes });
    for (const ref of [a!, b!, a!, c!]) assert.equal((await releasedRead(loader, ref)).status, 'ready');
    assert.deepEqual(port.requested, images.map((ref) => ref.digest), 'the second visit reused the retained image');
    assert.equal(loader.stats().retained, 2);
    assert.equal(loader.peek(a!)?.status, 'ready');
    assert.equal(loader.peek(b!), undefined, 'the least recently used image was evicted');
    assert.equal(loader.peek(c!)?.status, 'ready');
  });

  test('oversized or unsupported previews fail without a transport call; mismatched bytes are rejected', async () => {
    const port = createFakeThumbnailPort();
    const loader = createThumbnailLoader(port, { concurrency: 2, retain: 10, maxBytesPerItem: 100 });
    const big = await previewRefFor(syntheticPng(1, 64, 64));
    const states: LoadState<string>[] = [];
    loader.subscribe(big, 'visible', (state) => states.push(state));
    loader.subscribe({ ...big, digest: `sha256:${'0'.repeat(64)}`, mediaType: 'image/svg+xml', bytes: 10 }, 'visible', (state) => states.push(state));
    assert.equal(port.requested.length, 0);
    assert.deepEqual(states.map((state) => state.status), ['error', 'error']);
    const bytes = syntheticPng(2);
    const ref = await previewRefFor(bytes);
    await assert.rejects(verifiedDataUrl(ref, { mediaType: 'image/png', bytes: syntheticPng(3) }, 1 << 20), /size|digest/u);
    assert.match(await verifiedDataUrl(ref, { mediaType: 'image/png', bytes }, 1 << 20), /^data:image\/png;base64,/u);
  });

  test('moving the prefetch window keeps digests present in both windows in flight', async () => {
    const port = createFakeThumbnailPort();
    port.mode = 'manual';
    const [a, b, c] = await Promise.all([1, 2, 3].map((seed) => previewRefFor(syntheticPng(seed))));
    const loader = createThumbnailLoader(port, { concurrency: 6, retain: 10, maxBytesPerItem: 1 << 20 });
    const first = swapPrefetch(loader, [a!, b!], []);
    assert.deepEqual(port.requested, [a!.digest, b!.digest]);
    const second = swapPrefetch(loader, [b!, c!], first);
    assert.deepEqual(port.requested, [a!.digest, b!.digest, c!.digest], 'the overlapping digest is not re-requested');
    assert.deepEqual(port.aborted, [a!.digest], 'only the digest that left the window is aborted');
    assert.deepEqual([loader.stats().started, loader.stats().aborted], [3, 1]);
    swapPrefetch(loader, [], second);
    assert.deepEqual([...port.aborted].sort(), [a!.digest, b!.digest, c!.digest].sort());
  });

  test('a late result after cancellation is discarded', async () => {
    let resolve: (value: string) => void = () => {};
    const loader = new LazyLoader<string>({ concurrency: 1, retain: 5 });
    const seen: LoadState<string>[] = [];
    const result = new Promise<string>((done) => { resolve = done; });
    const release = loader.subscribe({ key: 'k', priority: 'visible', load: () => result }, (state) => seen.push(state));
    release();
    resolve('late');
    await result;
    assert.equal(seen.length, 0);
    assert.equal(loader.peek('k'), undefined);
    assert.equal(loader.stats().aborted, 1);
  });
});
