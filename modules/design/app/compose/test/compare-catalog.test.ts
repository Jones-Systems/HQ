import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { ScreenCollection, ScreenLibraryParams, ScreenLibraryTransport, ScreenLibraryValues, SourceResult } from '@hq/contracts/catalog';
import type { CompareController, CompareSnapshot } from '../../../compare/src/controller.ts';
import { captureId, comparisonId, panelId, projectId as compareProjectId, versionId as compareVersionId, viewId as compareViewId } from '../../../compare/src/ids.ts';
import { createComparison } from '../../../compare/src/model.ts';
import { comparisonKey, serializeComparison } from '../../../compare/src/persist.ts';
import { crossfadeReason } from '../../../compare/src/view/swipe.ts';
import { projectId as importsProject } from '../../../imports/src/contract.ts';
import { createImportsController } from '../../../imports/src/controller.ts';
import { addVersion, addView } from '../../../projects/src/content.ts';
import { projectId, versionId, viewId } from '../../../projects/src/ids.ts';
import { contentKey, ProjectContentRepository } from '../../../projects/src/repository.ts';
import { createCompareStorage, createProjectsStorage } from '../../storage/index.ts';
import { PROJECTS_KEY_ROOT } from '../../storage/section-documents.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { createProjectCompareCatalog, createWorkspaceCaptureImages, staticCaptureOf } from '../compare-catalog.ts';
import { createCaptureAwareCompareFor } from '../compare-workspace.ts';
import { createProjectContentEvents } from '../content-events.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { collectionProjectId, registerProject, syncScreens } from '../screen-versions.ts';
import { createTransportDouble } from './bridge-double.ts';
import { dataUrl, digestOf } from './content-fixtures.ts';
import { buildPng, createImportsDouble } from './imports-bridge-double.ts';

const alpha = { id: 'project-alpha', name: 'Same display name' };
const beta = { id: 'project-beta', name: 'Same display name' };
const view = viewId('view-shared');
const first = versionId('version-first');
const second = versionId('version-second');
const digest = `sha256:${'a'.repeat(64)}`;
const viewport = { w: 320, h: 640, dpr: 1 };
const clock = { now: () => '2026-01-01T00:00:00Z' };
const physicalContentKey = (id: ReturnType<typeof projectId>) => PROJECTS_KEY_ROOT + contentKey(id);

async function fixture() {
  const double = createTransportDouble();
  const documents = createBridgeWorkspaceDocuments(double.transport);
  const workspace = createBridgedWorkspace(documents);
  const repository = new ProjectContentRepository(createProjectsStorage(documents), clock);
  for (const project of [alpha, beta]) {
    await repository.update(projectId(project.id), (content, now) => addVersion(
      addView(content, { id: view, title: 'Same view title', kind: 'screen' }, now),
      { id: first, viewId: view, label: `${project.id} original`, origin: 'synthetic-fixture',
        capture: { route: `/${project.id}`, viewport, sourceRevision: 'source-original', captureDigest: digest },
        thumbnail: { digest, mediaType: 'image/png', bytes: 10, w: 320, h: 640 } }, now));
  }
  return { double, documents, workspace, repository, catalog: createProjectCompareCatalog(repository, projectId(alpha.id)) };
}

async function until(controller: CompareController, matches: (snapshot: CompareSnapshot) => boolean): Promise<CompareSnapshot> {
  let release: (() => void) | undefined;
  try {
    return await new Promise((resolve) => {
      const read = () => { const snapshot = controller.getSnapshot(); if (matches(snapshot)) resolve(snapshot); };
      release = controller.subscribe(read);
      read();
    });
  } finally { release?.(); }
}

describe('project-bound Compare catalog', () => {
  it('fills all picker rows from one project revision and never resolves images during enumeration', async () => {
    const { double, repository, catalog } = await fixture();
    const detail = viewId('detail');
    await repository.update(projectId(alpha.id), (content, now) => addVersion(
      addView(content, { id: detail, title: 'Detail', kind: 'screen' }, now), {
        id: second, viewId: detail, label: 'Detail', origin: 'imported', capture: { route: '/detail', viewport, captureDigest: digest },
      }, now));
    const start = double.calls.length;
    assert.deepEqual(await catalog.listProject!(compareProjectId(beta.id)), []);
    const rows = await catalog.listProject!(compareProjectId(alpha.id));
    assert.deepEqual(rows.map((row) => [row.view.viewId, row.versions.map((v) => v.versionId)]),
      [[view, [first]], [detail, [second]]]);
    assert.deepEqual(double.calls.slice(start).map((call) => call.route), ['doc.get']);
  });

  it('reads exact project/view/version identities without matching names, enumerating other projects, or reading blobs', async () => {
    const { double, repository, catalog } = await fixture();
    const start = double.calls.length;
    assert.deepEqual(await catalog.listViews(compareProjectId(beta.id)), []);
    assert.equal(double.calls.length, start, 'another project is refused before reading');
    assert.deepEqual(await catalog.listViews(compareProjectId(alpha.id)), [
      { projectId: compareProjectId(alpha.id), viewId: compareViewId(view), name: 'Same view title' },
    ]);
    const exact = await catalog.getVersion(compareVersionId(first));
    assert.deepEqual(exact, {
      projectId: compareProjectId(alpha.id), viewId: compareViewId(view), versionId: compareVersionId(first),
      label: 'project-alpha original', ordinal: 1, createdAt: clock.now(),
      sourceRevision: 'source-original', route: '/project-alpha', state: '',
      captures: [{ kind: 'static-capture', captureId: captureId('project-alpha-version-first'), versionId: compareVersionId(first), route: '/project-alpha', state: '',
        viewport, captureDigest: digest, mediaType: 'image/png', origin: 'sample', fixture: true }],
    });
    const other = createProjectCompareCatalog(repository, projectId(beta.id));
    assert.equal((await other.getVersion(compareVersionId(first)))?.route, '/project-beta', 'identical version IDs remain scoped to their project');
    assert.deepEqual(await catalog.listVersions(compareViewId('missing-view')), []);
    assert.equal(await catalog.getVersion(compareVersionId('missing-version')), null);
    const calls = double.calls.slice(start);
    assert.ok(calls.every((call) => call.route === 'doc.get'));
    assert.ok(calls.every((call) => call.params && 'key' in call.params
      && [physicalContentKey(projectId(alpha.id)), physicalContentKey(projectId(beta.id))].includes(call.params.key)));
  });

  it('sees appended versions on later reads without rebinding an earlier exact version or accepting moving aliases', async () => {
    const { repository, catalog, double } = await fixture();
    const before = await catalog.getVersion(compareVersionId(first));
    await repository.update(projectId(alpha.id), (content, now) => addVersion(content, {
      id: second, viewId: view, label: 'Appended version', origin: 'owner-created',
      capture: { route: '/appended', viewport }, basedOn: first,
    }, now));
    assert.deepEqual(await catalog.getVersion(compareVersionId(first)), before);
    assert.equal((await catalog.getVersion(compareVersionId(second)))?.route, '/appended');
    assert.deepEqual((await catalog.listVersions(compareViewId(view))).map((item) => item.versionId), [first, second]);
    const start = double.calls.length;
    for (const alias of ['latest', 'HEAD', 'current', 'newest', 'tip']) assert.equal(await catalog.getVersion(alias as ReturnType<typeof compareVersionId>), null);
    assert.equal(double.calls.length, start);
    assert.equal(before?.captures.length, 1, 'a labelled sample version with a stored digest is a fixture static capture');
    assert.deepEqual((await catalog.getVersion(compareVersionId(second)))?.captures, [], 'a version with no stored capture digest has no capture');
    const imported = versionId('version-imported');
    await repository.update(projectId(alpha.id), (content, now) => addVersion(content, {
      id: imported, viewId: view, label: 'Imported version', origin: 'imported',
      capture: { route: '/imported', viewport, captureDigest: digest },
    }, now));
    assert.deepEqual((await catalog.getVersion(compareVersionId(imported)))?.captures, [{
      kind: 'static-capture', captureId: imported, versionId: imported, route: '/imported', state: '',
      viewport, captureDigest: digest, mediaType: 'image/png', origin: 'imported', fixture: false,
    }], 'the import has no claimed browser origin, capture time, document extent or scroll');
    const loaded = await repository.load(projectId(alpha.id));
    assert.equal(loaded.status, 'ok');
    const record = loaded.content.versions.at(-1)!;
    assert.equal(staticCaptureOf({ ...record, origin: 'returned-candidate' }, alpha.id), null);
    assert.equal(staticCaptureOf({ ...record, capture: { ...record.capture, captureDigest: 'sha256:bad' } }, alpha.id), null);
    assert.equal(staticCaptureOf({ ...record, capture: { route: '/', viewport } }, alpha.id), null);
    assert.equal(staticCaptureOf({ ...record, capture: { ...record.capture, route: '' } }, alpha.id), null);
    assert.equal(staticCaptureOf({ ...record, capture: { ...record.capture, viewport: { ...viewport, dpr: 0 } } }, alpha.id), null);
  });

  it('keeps missing content empty and corrupt, foreign or future content explicit without writing', async () => {
    const { catalog, documents, double, repository } = await fixture();
    const empty = createProjectCompareCatalog(repository, projectId('project-empty'));
    assert.deepEqual(await empty.listViews(compareProjectId('project-empty')), []);
    assert.equal(await empty.getVersion(compareVersionId(first)), null);
    const betaDocument = await documents.getDocument(physicalContentKey(projectId(beta.id)));
    assert.ok(betaDocument, 'the foreign-project fixture exists');
    for (const [value, reason] of [
      [{ schema: 'hq.design.project-content/v99' }, 'unsupported-schema'],
      [{ schema: 'hq.design.project-content/v1' }, 'invalid'],
      [betaDocument.value, 'invalid'],
    ] as const) {
      await documents.putDocument(physicalContentKey(projectId(alpha.id)), value);
      const writes = double.calls.filter((call) => call.route === 'doc.put').length;
      await assert.rejects(catalog.getVersion(compareVersionId(first)), new RegExp(reason));
      await assert.rejects(catalog.listVersions(compareViewId(view)), new RegExp(reason));
      assert.equal(double.calls.filter((call) => call.route === 'doc.put').length, writes);
    }
  });

  it('honors cancellation before I/O and after a noncancellable document read returns', async () => {
    const { documents } = await fixture();
    const stored = await documents.getDocument(physicalContentKey(projectId(alpha.id)));
    assert.ok(stored, 'the cancellation fixture exists');
    let reads = 0;
    let finish!: (value: typeof stored) => void;
    const repository = new ProjectContentRepository(createProjectsStorage({ ...documents, getDocument() {
      reads++;
      return new Promise((resolve) => { finish = resolve; });
    } }), clock);
    const catalog = createProjectCompareCatalog(repository, projectId(alpha.id));
    const abort = new AbortController();
    const pending = catalog.getVersion(compareVersionId(first), abort.signal);
    assert.equal(reads, 1);
    abort.abort();
    finish(stored);
    await assert.rejects(pending, { name: 'AbortError' });
    await assert.rejects(catalog.getVersion(compareVersionId(first), abort.signal), { name: 'AbortError' });
    await assert.rejects(catalog.listVersions(compareViewId(view), abort.signal), { name: 'AbortError' });
    await assert.rejects(catalog.listViews(compareProjectId(alpha.id), abort.signal), { name: 'AbortError' });
    assert.equal(reads, 1);
  });

  it('rejects IDs unsupported by Compare instead of truncating or renaming them', async () => {
    const { repository, catalog } = await fixture();
    await repository.update(projectId(alpha.id), (content, now) => addView(content, { id: viewId('view with spaces'), title: 'Valid Projects view', kind: 'screen' }, now));
    await assert.rejects(catalog.listViews(compareProjectId(alpha.id)), /Invalid ViewId/u);
    assert.throws(() => createProjectCompareCatalog(repository, projectId('p'.repeat(129))), /Invalid ProjectId/u);
  });
});

describe('production Compare composition', () => {
  it('pins an exact .hq/builds version and reopens its PNG even after another build with the same label', { timeout: 3000 }, async () => {
    const memory = createMemoryTransport();
    const documents = createBridgeWorkspaceDocuments(memory.transport);
    const contentEvents = createProjectContentEvents();
    const repository = new ProjectContentRepository(createProjectsStorage(documents), clock);
    const files = [1, 2].map((seed) => buildPng({ width: 64, height: 80, seed }));
    const frame = { w: 32, h: 40, dpr: 2 };
    const collection = (index: number): ScreenCollection => ({
      id: 'shop', folderId: 'folder', title: 'Shop', screens: [{
        id: String(index), key: 'cart', title: 'Cart', route: '/cart?qty=2#open', build: 'Preview', revision: `rev-${index}`,
        viewport: frame, width: 64, height: 80, bytes: files[index]!.length, digest: digestOf(files[index]!),
      }],
    });
    const source: ScreenLibraryTransport = {
      async call<R extends keyof ScreenLibraryParams>(route: R, params: ScreenLibraryParams[R]): Promise<SourceResult<ScreenLibraryValues[R]>> {
        assert.equal(route, 'studio.image');
        const { id } = params as ScreenLibraryParams['studio.image'];
        return { ok: true, value: files[Number(id)]! as ScreenLibraryValues[R] };
      },
    };
    const project = await registerProject(documents, await collectionProjectId(collection(0)), 'Shop');
    const open = () => createCaptureAwareCompareFor({ documents, contentEvents, repositoryFor: async () => repository })(project);
    await syncScreens(documents, contentEvents, source, collection(0), project);
    const controller = await open();
    const panel = panelId('panel-1');
    let pinned: CompareSnapshot['comparison'];
    try {
      await controller.loadCatalog();
      const version = [...controller.getSnapshot().versions.values()].flat()[0]!;
      assert.match(version.versionId, /^build-[0-9a-f]{64}$/u);
      assert.equal(version.sourceRevision, 'rev-0');
      assert.deepEqual(version.captures, [{ kind: 'static-capture', captureId: version.versionId, versionId: version.versionId,
        origin: 'imported', fixture: false, mediaType: 'image/png', viewport: frame, route: '/cart?qty=2', state: '#open',
        captureDigest: digestOf(files[0]!) }]);
      await controller.addVersionPanel(version.versionId);
      const ready = await until(controller, (s) => s.runtime.get(panel)?.status === 'ready');
      pinned = ready.comparison;
      assert.equal(ready.runtime.get(panel)!.imageSrc, dataUrl(files[0]!));
      assert.deepEqual(ready.runtime.get(panel)!.imageSize, { width: frame.w, height: frame.h });
      assert.equal(ready.runtime.get(panel)!.contentSize, null);
      assert.equal(await controller.save(), true);
      const missing = await syncScreens(documents, contentEvents, source, collection(1), project);
      assert.equal(missing.held, true);
      assert.equal(missing.added, 0);
      assert.equal(controller.getSnapshot().comparison, pinned);
      const bothBuilds = { ...collection(1), screens: [...collection(0).screens, ...collection(1).screens] };
      await syncScreens(documents, contentEvents, source, bothBuilds, project);
      const refreshed = await until(controller, (s) => s.versions.get(version.viewId)?.length === 2);
      assert.equal(refreshed.comparison, pinned);
      assert.equal(refreshed.runtime.get(panel)!.imageSrc, dataUrl(files[0]!));
      const choices = refreshed.versions.get(version.viewId)!;
      assert.deepEqual(choices.map((v) => v.ordinal), [1, 2]);
      await controller.addVersionPanel(choices[1]!.versionId);
      const both = await until(controller, (s) => s.runtime.get(panelId('panel-2'))?.status === 'ready');
      const [baseline, candidate] = both.comparison.panels;
      const pair = { baseline: baseline!, candidate: candidate!, others: 0 };
      assert.equal(both.runtime.get(pair.candidate.id)!.imageSrc, dataUrl(files[1]!));
      assert.equal(crossfadeReason(pair, both.runtime), null, 'two exact imported PNGs need no capture timestamps to blend');
      const wrong = { ...pair.candidate, source: { ...pair.candidate.source, captureDigest: digestOf(files[0]!) } };
      assert.match(crossfadeReason({ ...pair, candidate: wrong }, both.runtime)!, /available/u);
    } finally { controller.dispose(); }
    const writes = memory.writes();
    const reopened = await open();
    try {
      const ready = await until(reopened, (s) => s.runtime.get(panel)?.status === 'ready');
      assert.deepEqual(ready.comparison, pinned);
      assert.equal(ready.runtime.get(panel)!.imageSrc, dataUrl(files[0]!));
      assert.equal(memory.writes(), writes);
    } finally { reopened.dispose(); }
  });

  it('finds a new Imports view in an open picker and refuses a substituted blob on reopen', { timeout: 3000 }, async () => {
    const double = createImportsDouble();
    const documents = createBridgeWorkspaceDocuments(double.transport);
    const contentEvents = createProjectContentEvents();
    const workspace = createBridgedWorkspace(documents, { contentEvents });
    const repository = new ProjectContentRepository(createProjectsStorage(documents), clock);
    const open = () => createCaptureAwareCompareFor({ documents, contentEvents, repositoryFor: async () => repository })(alpha);
    const controller = await open();
    const original = buildPng({ width: 50, height: 40, seed: 17 });
    const panel = panelId('panel-1');
    try {
      await controller.loadCatalog();
      assert.equal(controller.getSnapshot().catalog.views.length, 0);
      const env = workspace.importsFor(alpha);
      const imports = createImportsController(env.deps, importsProject(alpha.id), env.capabilities);
      double.setPick({ status: 'picked', files: [{ name: 'detail.png', mediaType: 'image/png', bytes: original }] });
      await imports.choose();
      await imports.apply();
      assert.equal(imports.getState().status, 'applied');
      const snapshot = await until(controller, (s) => s.catalog.views.length === 1);
      const version = snapshot.versions.get(snapshot.catalog.views[0]!.viewId)![0]!;
      assert.match(version.versionId, /^ver_[0-9a-f]{32}$/u);
      assert.deepEqual(version.captures, [{ kind: 'static-capture', captureId: version.versionId, versionId: version.versionId,
        origin: 'imported', fixture: false, mediaType: 'image/png', route: 'imported/detail.png', state: '',
        viewport: { w: 50, h: 40, dpr: 1 }, captureDigest: digestOf(original) }]);
      await controller.addVersionPanel(version.versionId);
      const ready = await until(controller, (s) => s.runtime.get(panel)?.status === 'ready');
      assert.equal(ready.runtime.get(panel)!.imageSrc, dataUrl(original));
      assert.equal(await controller.save(), true);
    } finally { controller.dispose(); }
    double.blobs.set(digestOf(original), buildPng({ width: 50, height: 40, seed: 18 }));
    const reopened = await open();
    try {
      const failed = await until(reopened, (s) => s.runtime.get(panel)?.status === 'failed');
      assert.equal(failed.runtime.get(panel)!.imageSrc, null);
      assert.equal(failed.runtime.get(panel)!.capture?.captureDigest, digestOf(original));
      assert.equal(failed.dirty, false);
    } finally { reopened.dispose(); }
  });

  it('keeps two project controllers separate even when their view and version IDs collide', { timeout: 3000 }, async () => {
    const { documents, workspace } = await fixture();
    for (const project of [alpha, beta]) {
      const id = comparisonId(`${project.id}-compare`);
      const saved = createComparison(id, compareProjectId(project.id), [{ id: panelId('same-panel'), viewport,
        source: { kind: 'live-preview', versionId: compareVersionId(first), route: `/${project.id}`, state: '' } }]);
      await createCompareStorage(documents).write(comparisonKey(id), serializeComparison(saved));
    }
    const a = await workspace.compareFor(alpha);
    const b = await workspace.compareFor(beta);
    try {
      assert.notEqual(a, b);
      for (const [controller, project] of [[a, alpha], [b, beta]] as const) {
        const snapshot = await until(controller, (value) => value.runtime.get(panelId('same-panel'))?.status === 'unavailable');
        assert.equal(snapshot.runtime.get(panelId('same-panel'))?.version?.projectId, project.id);
        assert.equal(snapshot.runtime.get(panelId('same-panel'))?.version?.route, `/${project.id}`);
        assert.equal(snapshot.runtime.get(panelId('same-panel'))?.session, null);
        assert.equal(snapshot.preview, null);
      }
      assert.equal(await workspace.compareFor({ ...alpha, name: 'Renamed display only' }), a);
    } finally { a.dispose(); b.dispose(); }
  });

  it('resolves saved exact versions, preserves missing captures, and reopens the layout without writes', { timeout: 3000 }, async () => {
    const { workspace, documents, double, repository } = await fixture();
    await repository.update(projectId(alpha.id), (content, now) => addVersion(content, {
      id: second, viewId: view, label: 'Newer version', origin: 'owner-created', capture: { route: '/newer', viewport },
    }, now));
    const id = comparisonId(`${alpha.id}-compare`);
    const saved = createComparison(id, compareProjectId(alpha.id), [{ id: panelId('saved-panel'), role: 'baseline', viewport,
      source: { kind: 'static-capture', versionId: compareVersionId(first), captureId: captureId('saved-capture'), captureDigest: digest } }]);
    await createCompareStorage(documents).write(comparisonKey(id), serializeComparison(saved));
    const start = double.calls.length;
    for (const instance of [workspace, createBridgedWorkspace(documents)]) {
      const controller = await instance.compareFor(alpha);
      try {
        const snapshot = await until(controller, (value) => value.runtime.get(panelId('saved-panel'))?.status === 'failed'
          && value.versions.has(compareViewId(view)));
        assert.deepEqual(snapshot.comparison, saved);
        assert.equal(snapshot.runtime.get(panelId('saved-panel'))?.version?.versionId, first);
        assert.equal(snapshot.runtime.get(panelId('saved-panel'))?.version?.projectId, alpha.id);
        assert.equal(snapshot.runtime.get(panelId('saved-panel'))?.imageSrc, null);
        assert.match(snapshot.runtime.get(panelId('saved-panel'))!.error!, /pinned capture is not available/u);
        assert.deepEqual(snapshot.versions.get(compareViewId(view))!.map((version) => version.versionId), [first, second]);
        assert.equal(snapshot.preview, null);
        assert.equal(snapshot.dirty, false);
        await controller.selectVersion(panelId('saved-panel'), compareVersionId('missing-version'));
        assert.equal(controller.getSnapshot().lastError, 'unknown-version');
        assert.deepEqual(controller.getSnapshot().comparison, saved);
      } finally { controller.dispose(); }
    }
    assert.ok(double.calls.slice(start).every((call) => call.route === 'doc.get'), 'reads neither write layouts nor fetch arbitrary capture bytes');
  });

  it('refuses a saved layout belonging to another project before resolving any version', async () => {
    const { documents, workspace, double } = await fixture();
    const id = comparisonId(`${alpha.id}-compare`);
    const foreign = createComparison(id, compareProjectId(beta.id), [{ id: panelId('foreign-panel'), viewport,
      source: { kind: 'live-preview', versionId: compareVersionId(first), route: '/project-beta', state: '' } }]);
    await createCompareStorage(documents).write(comparisonKey(id), serializeComparison(foreign));
    const start = double.calls.length;
    await assert.rejects(workspace.compareFor(alpha), /belongs to another project/u);
    assert.equal(double.calls.length - start, 1);
  });
});

it('keeps the path and hash state separate in the version summary and static capture', async () => {
  const { catalog, repository } = await fixture();
  await repository.update(projectId(alpha.id), (content, now) => addVersion(content, {
    id: second, viewId: view, label: 'Details', origin: 'owner-created',
    capture: { route: '/p?q=1#details', viewport, captureDigest: digest },
  }, now));
  const version = await catalog.getVersion(compareVersionId(second));
  assert.deepEqual([version?.route, version?.state], ['/p?q=1', '#details']);
  assert.deepEqual([version?.captures[0]?.route, version?.captures[0]?.state], ['/p?q=1', '#details']);
  assert.equal(version?.captures[0]?.origin, 'browser');
  assert.equal(version?.captures[0]?.capturedAt, undefined);
  assert.equal(version?.captures[0]?.contentSize, undefined);
  assert.equal(version?.captures[0]?.scroll, undefined);
});

it('retains the observed browser frame and sizes viewport and full-page bytes independently in CSS pixels', async () => {
  const { catalog, repository } = await fixture();
  const clip = buildPng({ width: 80, height: 100 });
  const page = buildPng({ width: 100, height: 300 });
  const capturedAt = '2025-11-30T10:45:00.234Z';
  const frame = { w: 40, h: 50, dpr: 2 };
  const contentSize = { w: 50, h: 150 };
  const scroll = { x: 6.25, y: 22.75 };
  await repository.update(projectId(alpha.id), (content, now) => addVersion(content, {
    id: second, viewId: view, label: 'Scrolled page', origin: 'owner-created',
    capture: { route: '/page#more', viewport: frame, captureDigest: digestOf(clip), contentSize, scroll, capturedAt },
    thumbnail: { digest: digestOf(page), mediaType: 'image/png', bytes: page.length },
  }, now));
  const version = (await catalog.getVersion(compareVersionId(second)))!;
  const saved = version.captures[0]!;
  assert.equal(version.createdAt, clock.now());
  assert.deepEqual(saved, { kind: 'static-capture', captureId: 'project-alpha-version-second', versionId: second,
    route: '/page', state: '#more', viewport: frame, captureDigest: digestOf(clip), mediaType: 'image/png', origin: 'browser',
    fixture: false, contentSize: { width: 50, height: 150 }, scroll, capturedAt });
  const images = createWorkspaceCaptureImages(async (key) => key === digestOf(clip) ? clip : key === digestOf(page) ? page : null);
  const signal = new AbortController().signal;
  assert.deepEqual(await images.readCapture(saved, signal), { src: dataUrl(clip), imageSize: { width: 40, height: 50 } });
  const full = { ...saved, captureDigest: digestOf(page), scroll: { x: 0, y: 0 } };
  assert.deepEqual(await images.readCapture(full, signal), { src: dataUrl(page), imageSize: { width: 50, height: 150 } });
  const nonPng = new Uint8Array([1, 2, 3]);
  await assert.rejects(createWorkspaceCaptureImages(async () => nonPng)
    .readCapture({ ...saved, captureDigest: digestOf(nonPng) }, signal), /supported PNG/u);
  await assert.rejects(createWorkspaceCaptureImages(async () => page).readCapture(saved, signal), /does not match its digest/u);
});
