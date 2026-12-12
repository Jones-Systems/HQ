import { describe, expect, it, vi } from 'vitest';
import { createCompareController, type CompareController } from './controller.ts';
import { createFakeCaptureImages, createFakeCatalog, createFakePreview, createFakeStorage, sampleCatalogData, type FakePreviewOptions } from './fakes.ts';
import { comparisonId, panelId, projectId, versionId } from './ids.ts';
import { createComparison, liveSource, staticSource } from './model.ts';
import { comparisonKey, parseComparison } from './persist.ts';
import { presetById } from './presets.ts';

const phone = presetById('phone')!.viewport;
const [a, b, c] = ['a', 'b', 'c'].map(panelId);

function setup(previewOptions: FakePreviewOptions = {}) {
  const data = sampleCatalogData();
  const catalog = createFakeCatalog(data);
  const preview = createFakePreview(previewOptions);
  const images = createFakeCaptureImages();
  const storage = createFakeStorage();
  const v = (id: string) => data.versions.find((item) => item.versionId === id)!;
  const initial = createComparison(comparisonId('cmp-1'), projectId('sample-project'), [
    { id: a, role: 'baseline', source: staticSource(v('home-v1').captures[0]), viewport: phone, width: 380 },
    { id: b, role: 'candidate', source: liveSource(v('home-v2')), viewport: phone, width: 420 },
    { id: c, source: liveSource(v('pricing-v1')), viewport: phone, width: 300 },
  ]);
  const controller = createCompareController(initial, { catalog, preview, captures: images, storage });
  return { data, catalog, preview, images, storage, controller, v };
}

async function settle(controller: CompareController) {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
  return controller.getSnapshot();
}

describe('compare controller with labelled fakes', () => {
  it('resolves static captures and fake live previews with exact versions and labels', async () => {
    const { controller, catalog, preview, images } = setup();
    const snap = await settle(controller);
    expect(snap.preview).toEqual({ qualification: 'labelled-fake', label: 'Fake preview' });
    const runA = snap.runtime.get(a)!;
    expect(runA).toMatchObject({ status: 'ready', session: null, contentSize: { width: 390, height: 2532 } });
    expect(runA.imageSrc).toMatch(/^data:image\/svg\+xml/);
    const runB = snap.runtime.get(b)!;
    expect(runB).toMatchObject({ status: 'ready', qualification: 'labelled-fake', capture: null });
    expect(runB.session?.versionId).toBe('home-v2');
    expect(preview.opened.map((request) => request.versionId)).toEqual(['home-v2', 'pricing-v1']);
    expect(images.reads).toEqual(['cap-home-v1-390x844']);
    expect(new Set(catalog.calls.getVersion)).toEqual(new Set(['home-v1', 'home-v2', 'pricing-v1']));
    expect(snap.versions.get(runB.version!.viewId)!.map((item) => item.versionId)).toEqual(['home-v1', 'home-v2', 'home-v3']);
  });

  it('refreshVersions shows versions added later without touching pinned panels, layout state or unchanged lists', async () => {
    const { controller, catalog, v } = setup();
    const first = await settle(controller);
    const home = first.runtime.get(b)!.version!.viewId;
    expect(first.versions.get(home)!.map((item) => item.versionId)).toEqual(['home-v1', 'home-v2', 'home-v3']);
    controller.resize(a, 700);
    const seen: string[][] = [];
    const stop = controller.subscribe(() => seen.push([...controller.getSnapshot().versions.get(home)!.map((item) => item.versionId)]));
    await controller.refreshVersions();
    expect(seen).toEqual([]); // nothing changed, nothing published
    catalog.addVersion({ ...v('home-v3'), versionId: versionId('home-v4'), label: 'Home v4', captures: [] });
    await controller.refreshVersions();
    stop();
    const after = controller.getSnapshot();
    expect(after.versions.get(home)!.map((item) => item.versionId)).toEqual(['home-v1', 'home-v2', 'home-v3', 'home-v4']);
    expect(after.runtime.get(b)!.version!.versionId).toBe('home-v2');
    expect(after.comparison.panels.map((panel) => panel.width)).toEqual([700, 420, 300]);
    expect(after.dirty).toBe(true); // an unsaved layout survives
  });

  it('refreshVersions keeps the earlier list when the catalog fails, and does nothing once disposed', async () => {
    const { controller, catalog } = setup();
    const first = await settle(controller);
    const home = first.runtime.get(b)!.version!.viewId;
    const read = catalog.listVersions.bind(catalog);
    catalog.listVersions = async () => { throw new Error('catalog unavailable'); };
    await controller.refreshVersions();
    expect(controller.getSnapshot().versions.get(home)).toBe(first.versions.get(home));
    catalog.listVersions = read;
    controller.dispose();
    const calls = catalog.calls.listVersions;
    await controller.refreshVersions();
    expect(catalog.calls.listVersions).toBe(calls);
    expect(controller.getSnapshot().versions.get(home)).toBe(first.versions.get(home));
  });

  it('resize through the controller changes only that panel width', async () => {
    const { controller } = setup();
    await settle(controller);
    controller.resize(a, 700);
    expect(controller.getSnapshot().comparison.panels.map((panel) => panel.width)).toEqual([700, 420, 300]);
    expect(controller.getSnapshot().dirty).toBe(true);
  });

  it('synced scroll uses resolved content sizes, and off unlinks', async () => {
    const { controller } = setup({ pages: (id) => (id === 'pricing-v1' ? 2 : 3) });
    await settle(controller);
    controller.setSyncScroll(true, a);
    controller.scroll(a, { x: 0, y: 844 }); // home-v1 capture: range 1688 -> ratio 0.5
    const ys = () => controller.getSnapshot().comparison.panels.map((panel) => panel.scroll.y);
    expect(ys()).toEqual([844, 844, 422]); // home-v2 live: 3 pages (range 1688); pricing: 2 pages (range 844)
    controller.setSyncScroll(false, a);
    controller.scroll(b, { x: 0, y: 100 });
    expect(ys()).toEqual([844, 100, 422]);
  });

  it('choosing a version resolves that exact id; a newer version is never followed', async () => {
    const { controller, catalog, v } = setup();
    await settle(controller);
    catalog.addVersion({ ...v('home-v2'), versionId: versionId('home-v9'), label: 'Home v9', createdAt: '2026-10-20T00:00:00Z' });
    await settle(controller);
    expect(controller.getSnapshot().comparison.panels.map((panel) => panel.source.versionId)).toEqual(['home-v1', 'home-v2', 'pricing-v1']);
    await controller.selectVersion(a, versionId('home-v3'));
    const panelA = controller.getSnapshot().comparison.panels[0];
    expect(panelA.source).toMatchObject({ kind: 'static-capture', versionId: 'home-v3', captureId: 'cap-home-v3-390x844' });
    expect(catalog.calls.getVersion.at(-1)).toBe('home-v3');
    const before = controller.getSnapshot().comparison;
    await controller.selectVersion(a, versionId('does-not-exist'));
    expect(controller.getSnapshot().comparison).toBe(before);
    expect(controller.getSnapshot().lastError).toBe('unknown-version');
  });

  it('discards an older choice even if its lookup ignores cancellation and finishes last', async () => {
    const { controller, catalog, v } = setup();
    await settle(controller);
    let complete!: () => void;
    const get = vi.spyOn(catalog, 'getVersion').mockImplementationOnce(() => new Promise((resolve) => {
      complete = () => resolve(v('home-v2'));
    }));
    const first = controller.selectVersion(a, versionId('home-v2'));
    await controller.selectVersion(a, versionId('home-v3'));
    expect(get.mock.calls[0]?.[1]?.aborted).toBe(true);
    complete();
    await first;
    const snapshot = await settle(controller);
    expect(snapshot.comparison.panels[0].source.versionId).toBe('home-v3');
    expect(snapshot.runtime.get(a)?.capture?.versionId).toBe('home-v3');
    expect(snapshot.lastError).toBeNull();
  });

  it('publishes a changed version pin together with invalidation of the preceding pixels', async () => {
    const { controller } = setup();
    await settle(controller);
    const stale: string[] = [];
    const stop = controller.subscribe(() => {
      const snapshot = controller.getSnapshot();
      const pin = snapshot.comparison.panels[0].source;
      const runtime = snapshot.runtime.get(a);
      if (runtime?.imageSrc && runtime.capture?.versionId !== pin.versionId) stale.push(pin.versionId);
    });
    await controller.selectVersion(a, versionId('home-v2'));
    const current = await settle(controller);
    stop();
    expect(current.runtime.get(a)?.capture?.versionId).toBe('home-v2');
    expect(current.runtime.get(a)?.imageSrc).toBeTruthy();
    expect(stale).toEqual([]);
  });

  it('holds a saved live pin on an imported version and opens only its exact still on selection', async () => {
    const data = sampleCatalogData();
    const viewport = { w: 100, h: 12_000, dpr: 1 };
    const capture = { ...data.versions[0].captures[0], viewport, origin: 'imported' as const, fixture: false };
    const imported = { ...data.versions[0], captures: [capture] };
    const preview = createFakePreview();
    const images = createFakeCaptureImages();
    const controller = createCompareController(createComparison(comparisonId('held'), imported.projectId, [
      { id: a, role: 'baseline', source: liveSource(imported), viewport: phone },
    ]), { catalog: createFakeCatalog({ ...data, versions: [imported, data.versions[1]] }), preview, captures: images });
    const held = await settle(controller);
    expect(held.runtime.get(a)).toMatchObject({ status: 'unavailable', imageSrc: null });
    expect(held.comparison.panels[0].source.kind).toBe('live-preview');
    expect(held.dirty).toBe(false);
    expect(preview.opened).toEqual([]);
    expect(images.reads).toEqual([]);
    await controller.selectVersion(a, imported.versionId, 'static-capture');
    await controller.addVersionPanel(data.versions[1].versionId, 'live-preview');
    const ready = await settle(controller);
    expect(ready.comparison.panels[0].source).toEqual(staticSource(capture));
    expect(ready.comparison.panels[0].viewport).toEqual(viewport);
    expect(preview.opened.map((request) => request.viewport)).toEqual([phone]);
    expect(controller.matchViewports(a)).toEqual([ready.comparison.panels[1].id]);
    expect(controller.getSnapshot().comparison.panels[1].viewport).toEqual(phone);
  });

  it('rejects a pinned viewport that does not match the exact capture before reading pixels', async () => {
    const data = sampleCatalogData();
    const initial = createComparison(comparisonId('cmp-wrong-size'), projectId('sample-project'), [
      { id: a, source: staticSource(data.versions[0].captures[0]), viewport: { ...phone, dpr: 1 } },
    ]);
    const captures = createFakeCaptureImages();
    const controller = createCompareController(initial, { catalog: createFakeCatalog(data), captures });
    expect((await settle(controller)).runtime.get(a)).toMatchObject({ status: 'failed', imageSrc: null });
    expect(captures.reads).toEqual([]);
    controller.applyPreset(a, 'phone');
    expect((await settle(controller)).runtime.get(a)).toMatchObject({ status: 'ready', capture: { viewport: phone } });
    expect(captures.reads).toEqual(['cap-home-v1-390x844']);
  });

  it('a pinned capture that is missing or digest-mismatched fails visibly without substitution', async () => {
    const data = sampleCatalogData();
    const capture = { ...data.versions[0].captures[0], captureDigest: `sha256:${'0'.repeat(64)}` };
    const initial = createComparison(comparisonId('cmp-x'), projectId('sample-project'), [
      { id: a, source: staticSource(capture), viewport: phone },
    ]);
    const images = createFakeCaptureImages();
    const controller = createCompareController(initial, { catalog: createFakeCatalog(data), captures: images });
    const run = (await settle(controller)).runtime.get(a)!;
    expect(run).toMatchObject({ status: 'failed', imageSrc: null });
    expect(run.error).toMatch(/nothing is substituted/);
    expect(images.reads).toEqual([]);
  });

  it('without a preview capability a live panel is unavailable, never a capture stand-in', async () => {
    const data = sampleCatalogData();
    const initial = createComparison(comparisonId('cmp-y'), projectId('sample-project'), [
      { id: b, source: liveSource(data.versions[1]), viewport: phone },
    ]);
    const controller = createCompareController(initial, { catalog: createFakeCatalog(data), captures: createFakeCaptureImages() });
    const snap = await settle(controller);
    expect(snap.preview).toBeNull();
    expect(snap.runtime.get(b)).toMatchObject({ status: 'unavailable', imageSrc: null, capture: null, session: null });
  });

  it('discards and closes a stale preview session after the viewport changes', async () => {
    const { controller, preview } = setup({ manual: true, ignoreAbort: true });
    await settle(controller);
    expect(preview.pending()).toBe(2);
    controller.applyPreset(b, 'tablet-portrait');
    await settle(controller);
    expect(controller.getSnapshot().runtime.get(b)!.status).toBe('loading');
    preview.release(); // the stale phone-sized session for b resolves first, late
    const done = await settle(controller);
    expect(preview.closed).toEqual(['fake-session-1']);
    expect(done.runtime.get(b)!.session!.viewport).toEqual({ w: 820, h: 1180, dpr: 2 });
    expect(done.runtime.get(b)!.session!.sessionId).toBe('fake-session-3');
    expect(preview.opened.filter((request) => request.versionId === 'home-v2').map((request) => request.viewport.w)).toEqual([390, 820]);
  });

  it('an aborting adapter never reports the stale result', async () => {
    const { controller, preview } = setup({ manual: true });
    await settle(controller);
    controller.applyPreset(b, 'tablet-portrait');
    await settle(controller);
    preview.release();
    const done = await settle(controller);
    expect(preview.closed).toEqual([]);
    expect(done.runtime.get(b)).toMatchObject({ status: 'ready', error: null });
    expect(done.runtime.get(b)!.session!.viewport.w).toBe(820);
  });

  it('rejects a preview session reporting a different version', async () => {
    const { controller, preview } = setup({ misreport: (request) => (request.versionId === 'home-v2' ? versionId('home-v3') : null) });
    const snap = await settle(controller);
    expect(snap.runtime.get(b)).toMatchObject({ status: 'failed', session: null });
    expect(preview.closed).toHaveLength(1);
  });

  it('removing a panel and disposing close their sessions', async () => {
    const { controller, preview } = setup();
    await settle(controller);
    controller.removePanel(c);
    expect(preview.closed).toEqual(['fake-session-2']);
    expect(controller.getSnapshot().runtime.has(c)).toBe(false);
    controller.dispose();
    expect(preview.closed).toEqual(['fake-session-2', 'fake-session-1']);
  });

  it('adds a panel pinned to the same exact source without touching others', async () => {
    const { controller } = setup();
    await settle(controller);
    controller.addPanel(b);
    const panels = controller.getSnapshot().comparison.panels;
    expect(panels.map((panel) => [panel.id, panel.width, panel.source.versionId])).toEqual([
      ['a', 380, 'home-v1'], ['b', 420, 'home-v2'], ['c', 300, 'pricing-v1'], ['panel-4', 420, 'home-v2'],
    ]);
  });

  it('saves the layout through the injected storage only on explicit save', async () => {
    const { controller, storage } = setup();
    await settle(controller);
    controller.resize(b, 640);
    expect(storage.writes).toEqual([]);
    storage.failNextWrite = true;
    expect(await controller.save()).toBe(false);
    expect(controller.getSnapshot()).toMatchObject({ dirty: true, lastError: 'save-failed' });
    expect(await controller.save()).toBe(true);
    expect(controller.getSnapshot()).toMatchObject({ dirty: false, lastError: null });
    const saved = parseComparison(storage.documents.get(comparisonKey('cmp-1'))!);
    expect(saved).toEqual({ status: 'ok', state: controller.getSnapshot().comparison });
  });
});
