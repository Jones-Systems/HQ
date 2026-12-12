import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CaptureRecord, PreviewParams, PreviewSession, PreviewTransport, PreviewValues } from '@hq/contracts/preview';
import type { CatalogEntry } from '@hq/contracts/catalog';
import { summarize } from '../../../projects/src/content.ts';
import { DEFAULT_LIMITS } from '../../../projects/src/controller.ts';
import { projectId } from '../../../projects/src/ids.ts';
import { PROVISIONAL_REGISTRY_KEY, PROVISIONAL_REGISTRY_SCHEMA } from '../../../projects/src/registry.ts';
import { contentKey } from '../../../projects/src/repository.ts';
import { memoryFor } from '../../../projects/src/session.ts';
import { PROJECTS_KEY_ROOT, toJson } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createSampleDiscovery } from '../bridged-discovery.ts';
import { createProjectResume } from '../project-resume.ts';
import { captureKey, createCaptureCache } from '../canvas-load-cache.ts';
import { designFeedback } from '../errors.ts';
import { createInteractiveWorkspace } from '../interactive-workspace.ts';
import { projectVersionEntity } from '../project-versions.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { projectRegistry, registerProject } from '../screen-versions.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { createTransportDouble } from './bridge-double.ts';
import { dataUrl, digestOf, png } from './content-fixtures.ts';
import { largeImportPng } from './imports-bridge-double.ts';

const entry: CatalogEntry = { sourceProjectId: 'c'.repeat(64) as CatalogEntry['sourceProjectId'], hostId: 'fixture-host' as CatalogEntry['hostId'],
  rootId: 'fixture-root' as CatalogEntry['rootId'], relativePath: 'sample', displayName: 'Sample website', revision: 'fixture-revision',
  repoIdentity: { localOnly: true }, previews: [], metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.com/document.html' } };
const item: InteractiveCatalogItem = { entry, hostLabel: 'Fixture source', freshness: 'fresh' };
const sourceProject = String(entry.sourceProjectId);
const registryKey = PROJECTS_KEY_ROOT + PROVISIONAL_REGISTRY_KEY;
const versionKey = PROJECTS_KEY_ROOT + contentKey(projectId(sourceProject));

/** A live preview host double whose captures are PNGs stored in the blob store under their own digest, like the real host. */
function fixture(captured: Uint8Array | null, options: { digest?: string; route?: string } = {}) {
  const d = createTransportDouble();
  const blobs = new Map<string, Uint8Array>();
  let failure: ((route: string, key?: string) => unknown) | null = null;
  d.failWith((route, params) => {
    const failed = failure?.(route, (params as { key?: string }).key);
    if (failed) return failed;
    if (route === 'blob.get') return { ok: true, value: blobs.get((params as { digest: string }).digest) ?? null };
    if (route === 'blob.put') {
      const { bytes } = params as { bytes: Uint8Array };
      const digest = digestOf(bytes);
      blobs.set(digest, new Uint8Array(bytes));
      return { ok: true, value: { digest, bytes: bytes.length } };
    }
    if (route === 'event.read') return { ok: true, value: { events: [], status: { state: 'ok' } } };
  });
  const digest = options.digest ?? (captured ? digestOf(captured) : `sha256:${'a'.repeat(64)}`);
  if (captured) blobs.set(digest, captured);
  let session: PreviewSession = { sessionId: 'fixture-session', versionId: 'unset', generation: 0, route: '/document.html', state: '',
    viewport: { w: 1024, h: 720, dpr: 1 }, contentSize: { w: 1024, h: 720 }, status: 'open', pickQualified: true };
  const preview: PreviewTransport = {
    async call<R extends keyof PreviewParams>(route: R, params: PreviewParams[R]) {
      let value: PreviewValues[keyof PreviewValues];
      if (route === 'open') { session = { ...session, versionId: (params as PreviewParams['open']).versionId }; value = session; }
      else if (route === 'capture') {
        const record: CaptureRecord = { ...session, route: options.route ?? session.route, captureId: 'fixture-capture-1', scroll: { x: 0, y: 0 }, captureDigest: digest as CaptureRecord['captureDigest'],
          capturedAt: '2026-01-01T00:00:00Z' };
        value = record;
      } else if (route === 'image') value = 'data:image/png;base64,AA==';
      else if (route === 'status' || route === 'place' || route === 'navigate') value = session;
      else value = null;
      return { ok: true as const, value: value as PreviewValues[R] };
    },
  };
  const records = createBridgeWorkspaceDocuments(d.transport);
  const reopen = () => createDesignWorkspace(records, { preview, sources: { async list() { return [item]; } }, onSelectProject: () => undefined });
  const workspace = reopen();
  if (!workspace.bridged) throw new Error('expected the durable workspace');
  const puts = () => d.calls.filter(call => call.route === 'doc.put').map(call => (call.params as { key: string }).key);
  return { d, blobs, workspace, records, preview, reopen, puts, ui: workspace.interactive, fail: (next: typeof failure) => { failure = next; } };
}

async function captureOnce({ ui }: Pick<ReturnType<typeof fixture>, 'ui'>, source = item) {
  await ui.refresh(); await ui.select(source); await ui.open();
  assert.equal(ui.snapshot().error, null);
  await ui.capture();
}

const saved = async (f: ReturnType<typeof fixture>) => (await f.workspace.contentFor({ id: sourceProject, name: entry.displayName })).content;

test('Continue follows the last confirmed website capture, even a duplicate of an older revision', async () => {
  const f = fixture(null);
  const shell = { id: 'hq-local', name: 'Local' };
  const target = await registerProject(f.records, 'saved-site', 'Unpublished shop');
  const prefs = new Map<string, string>();
  const reopen = () => createDesignWorkspace(f.records, { preview: f.preview, onSelectProject: () => undefined }, {
    createDiscovery: createSampleDiscovery,
    resume: createProjectResume({ getItem: key => prefs.get(key) ?? null, setItem: (key, value) => { prefs.set(key, value); } }),
  });
  const workspace = reopen();
  const controller = await workspace.projectsFor(shell);
  const ui = workspace.interactive;
  const address = 'https://example.org/document.html';
  const captureSite = async (revision: string) => {
    const sites = workspace.projectPreviews!;
    await sites.save(target, address, revision, (await sites.read()).revision);
    await ui.refresh();
    const site = ui.snapshot().items[0]!;
    assert.notEqual(site.entry.sourceProjectId, target.id);
    await ui.select(site);
    await ui.open();
    await ui.capture();
    assert.equal(ui.snapshot().error, null);
    const id = ui.snapshot().version!;
    assert.ok(id);
    assert.notEqual(id, ui.snapshot().session?.versionId);
    await ui.close();
    return id;
  };
  const original = await captureSite('first-build');
  const newer = await captureSite('next-build');
  assert.notEqual(original, newer);
  assert.equal(await captureSite('first-build'), original);
  assert.equal(controller.getSnapshot().session.screen, 'gallery');
  assert.equal(controller.getSnapshot().session.activeProjectId, target.id);
  const content = await workspace.readContent(target);
  assert.equal(content.versions.length, 2);
  const choice = { viewId: content.views[0]!.id, versionId: original };
  assert.deepEqual(memoryFor(controller.getSnapshot().session, target.id).selection, choice);
  assert.doesNotMatch(JSON.stringify([...prefs]), /Unpublished|example\.org|document\.html|first-build|next-build/);
  controller.dispose();

  const next = await reopen().projectsFor(shell);
  const { session, summaries } = next.getSnapshot();
  assert.equal(session.screen, 'gallery');
  assert.deepEqual(memoryFor(session, target.id).selection, choice);
  assert.equal(summaries.get(target.id)?.versionCount, 2);
  assert.equal(summaries.get(target.id)?.cover, undefined);
  next.dispose();

  // A damaged replacement that reuses the IDs and image but changes the saved revision is not the original frame.
  await f.records.putDocument(PROJECTS_KEY_ROOT + contentKey(target.id), toJson({ ...content,
    versions: content.versions.map(version => version.id === original
      ? { ...version, capture: { ...version.capture, sourceRevision: 'different' } } : version) }));
  const changed = await reopen().projectsFor(shell);
  assert.deepEqual(memoryFor(changed.getSnapshot().session, target.id).selection, { ...choice, versionId: null });
  changed.dispose();
});

test('a source becomes eligible for Continue only after its own project and version are saved', async () => {
  const f = fixture(png(30));
  const prefs = new Map<string, string>();
  const resume = createProjectResume({ getItem: key => prefs.get(key) ?? null, setItem: (key, value) => { prefs.set(key, value); } });
  const workspace = createDesignWorkspace(f.records, { preview: f.preview, sources: { list: async () => [item] },
    onSelectProject: () => undefined }, { resume, createDiscovery: createSampleDiscovery });
  const controller = await workspace.projectsFor({ id: 'shell', name: 'Local' });
  const ui = workspace.interactive;
  await ui.refresh(); await ui.select(item); await ui.open();
  assert.equal(resume.has('shell'), false);
  f.fail((route, key) => route === 'doc.put' && key === versionKey ? { ok: false, kind: 'unavailable' } : undefined);
  await ui.capture();
  assert.equal(ui.snapshot().failure?.kind, 'unavailable');
  assert.equal(resume.has('shell'), false);
  f.fail(null);
  await ui.capture();
  assert.equal(ui.snapshot().error, null);
  assert.equal(resume.verifiedProject(controller)?.id, sourceProject);
  assert.equal(memoryFor(controller.getSnapshot().session, projectId(sourceProject)).selection.versionId, ui.snapshot().version);
  await ui.close();
  controller.dispose();
});

test('a save acknowledged after deactivation belongs to its original scope even before Projects mounts', async () => {
  const f = fixture(null);
  const written = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  const records: typeof f.records = { ...f.records, async putDocument(key, value, options) {
    const receipt = await f.records.putDocument(key, value, options);
    if (key === versionKey) { written.resolve(); await release.promise; }
    return receipt;
  } };
  const prefs = new Map<string, string>();
  const resume = createProjectResume({ getItem: key => prefs.get(key) ?? null, setItem: (key, value) => { prefs.set(key, value); } });
  resume.bindScope('original');
  const workspace = createDesignWorkspace(records, { preview: f.preview, sources: { list: async () => [item] },
    onSelectProject: () => undefined }, { resume, createDiscovery: createSampleDiscovery });
  const ui = workspace.interactive;
  await ui.refresh(); await ui.select(item); await ui.open();
  const saving = ui.capture();
  await written.promise;
  await ui.deactivate();
  resume.bindScope('other');
  assert.equal(resume.has('original'), false);
  release.resolve();
  await saving;
  assert.equal(ui.snapshot().session, null);
  assert.equal(resume.has('other'), false);
  const controller = await workspace.projectsFor({ id: 'original', name: 'Local' });
  const { session } = controller.getSnapshot();
  assert.equal(session.screen, 'gallery');
  assert.equal(session.activeProjectId, sourceProject);
  assert.equal(memoryFor(session, projectId(sourceProject)).selection.versionId, (await saved(f)).versions[0]!.id);
  controller.dispose();
});

test('a saved live capture carries a thumbnail when its stored PNG qualifies, and Projects can resolve it', async () => {
  const bytes = png(11, 64, 40);
  const f = fixture(bytes);
  const revision = f.workspace.contentEvents.revision(sourceProject);
  await captureOnce(f);
  assert.equal(f.ui.snapshot().error, null);
  const content = await saved(f);
  assert.equal(content.versions.length, 1);
  const version = content.versions[0]!;
  assert.deepEqual(version.thumbnail, { digest: digestOf(bytes), mediaType: 'image/png', bytes: bytes.byteLength, w: 64, h: 40 });
  assert.equal(version.thumbnail!.digest, version.capture.captureDigest, 'the thumbnail is the capture itself');
  assert.deepEqual(summarize(content).cover, version.thumbnail, 'Gallery uses it as the cover');
  const env = await f.workspace.contentFor({ id: sourceProject, name: entry.displayName });
  assert.deepEqual((await env.thumbnails.readThumbnail(version.thumbnail!, new AbortController().signal)).bytes, bytes);
  assert.equal(f.workspace.contentEvents.revision(sourceProject), revision + 1, 'readers were told once');
});

test('an oversized PNG with a damaged body is saved without a fabricated thumbnail', async () => {
  const oversized = new Uint8Array(DEFAULT_LIMITS.maxThumbnailBytes + 1);
  oversized.set(png(12).subarray(0, 64));
  const f = fixture(oversized);
  await captureOnce(f);
  const version = (await saved(f)).versions[0]!;
  assert.equal(version.capture.captureDigest, digestOf(oversized));
  assert.equal('thumbnail' in version, false);
  assert.equal(summarize(await saved(f)).cover, undefined);
});

test('a capture whose bytes are not stored, or do not match its digest, is saved without a thumbnail', async () => {
  const missing = fixture(null);
  await captureOnce(missing);
  assert.equal('thumbnail' in (await saved(missing)).versions[0]!, false);
  const mismatched = fixture(png(13), { digest: digestOf(png(14)) });
  mismatched.blobs.set(digestOf(png(14)), png(13));
  await captureOnce(mismatched);
  assert.equal('thumbnail' in (await saved(mismatched)).versions[0]!, false);
});

test('a stale capture is a typed stale failure, writes nothing and tells no reader', async () => {
  const f = fixture(png(15), { route: '/somewhere-else' });
  await f.ui.refresh(); await f.ui.select(item); await f.ui.open();
  const revision = f.workspace.contentEvents.revision(sourceProject);
  await f.ui.capture();
  const { failure, error } = f.ui.snapshot();
  assert.deepEqual([failure?.kind, failure?.operation, failure?.section, failure?.outcome], ['stale', 'captures.accept', 'captures', 'no-effect']);
  assert.match(error!, /capture it again/iu);
  assert.equal(designFeedback(failure!).action?.kind, 'choose-again');
  assert.equal(f.d.calls.some((call) => call.route === 'doc.put'), false);
  assert.equal(f.workspace.contentEvents.revision(sourceProject), revision);
  assert.equal(f.ui.snapshot().held, false);
});

test('a save whose result is unknown is a typed unknown failure, holds further work, and still tells readers to re-read', async () => {
  const f = fixture(png(16));
  await f.ui.refresh(); await f.ui.select(item); await f.ui.open();
  const revision = f.workspace.contentEvents.revision(sourceProject);
  f.fail((route) => (route === 'doc.put' ? { ok: false, kind: 'unknown' } : undefined));
  await f.ui.capture();
  const { failure, held } = f.ui.snapshot();
  assert.deepEqual([failure?.kind, failure?.outcome, failure?.operation, failure?.recovery], ['unknown', 'unknown-effect', 'captures.accept', 'check']);
  assert.equal(held, true, 'no blind retry');
  assert.equal(f.workspace.contentEvents.revision(sourceProject), revision + 1);
});

test('a conflicting save is a typed conflict that offers a reload', async () => {
  const f = fixture(png(17));
  await f.ui.refresh(); await f.ui.select(item); await f.ui.open();
  f.fail((route) => (route === 'doc.put' ? { ok: false, kind: 'conflict' } : undefined));
  await f.ui.capture();
  const { failure } = f.ui.snapshot();
  assert.deepEqual([failure?.kind, failure?.outcome, failure?.recovery], ['conflict', 'no-effect', 'reload']);
  assert.equal(f.ui.snapshot().held, false);
});

test('the failure goes away with the error when the next action starts', async () => {
  const f = fixture(png(18), { route: '/somewhere-else' });
  await f.ui.refresh(); await f.ui.select(item); await f.ui.open();
  await f.ui.capture();
  assert.ok(f.ui.snapshot().failure);
  await f.ui.refresh();
  assert.equal(f.ui.snapshot().error, null);
  assert.equal(f.ui.snapshot().failure, null);
});

test('adding a screen to the flow tells the readers of that project', async () => {
  const f = fixture(png(19));
  await captureOnce(f);
  const revision = f.workspace.contentEvents.revision(sourceProject);
  await f.ui.addScreen();
  assert.equal(f.ui.snapshot().error, null);
  assert.equal(f.workspace.contentEvents.revision(sourceProject), revision + 1);
  const flows = await f.workspace.flowsFor({ id: sourceProject, name: entry.displayName });
  assert.equal(flows.flows.length, 1);
  assert.equal(flows.flows[0]!.screens.length, 1);
});

test('a refused first registration cannot publish content, and an explicit retry after reload saves one version', async () => {
  const f = fixture(png(20));
  f.fail((route, key) => route === 'doc.put' && key === registryKey ? { ok: false, kind: 'conflict' } : undefined);
  await captureOnce(f);
  assert.equal(f.ui.snapshot().failure?.kind, 'conflict');
  assert.equal(f.ui.snapshot().version, null);
  assert.deepEqual(f.puts(), [registryKey]);
  assert.equal(f.d.documents.size, 0);
  f.fail(null);
  await f.ui.close();
  const ui = f.reopen().interactive;
  await captureOnce({ ui });
  assert.equal(ui.snapshot().error, null);
  assert.deepEqual(f.puts(), [registryKey, registryKey, versionKey]);
  assert.equal((await saved(f)).versions[0]?.id, ui.snapshot().version);
});

test('a refused content write leaves a discoverable project and a retry reuses its registration', async () => {
  const f = fixture(png(21));
  f.fail((route, key) => route === 'doc.put' && key === versionKey ? { ok: false, kind: 'unavailable' } : undefined);
  await captureOnce(f);
  assert.equal(f.ui.snapshot().failure?.kind, 'unavailable');
  assert.match(f.ui.snapshot().error!, /project is saved, but this capture was not added/);
  assert.equal(f.ui.snapshot().held, false);
  assert.deepEqual((await projectRegistry(f.records).list()).map(project => project.id), [sourceProject]);
  assert.equal(f.d.documents.has(versionKey), false);
  f.fail(null);
  await f.ui.capture();
  assert.equal(f.ui.snapshot().error, null);
  assert.deepEqual(f.puts(), [registryKey, versionKey, versionKey]);
  assert.equal((await saved(f)).versions.length, 1);
});

test('lost registry and version replies recover only from the exact writes, without replay or listing the workspace', async () => {
  const f = fixture(png(22));
  const send = f.d.transport.call;
  f.d.transport.call = async (route, params) => {
    const reply = await send(route, params);
    if (route === 'doc.put') throw Error('Reply lost after commit');
    return reply;
  };
  await captureOnce(f);
  assert.equal(f.ui.snapshot().error, null);
  assert.deepEqual(f.puts(), [registryKey, versionKey]);
  for (const key of [registryKey, versionKey]) {
    const operations = f.d.calls.filter(call => (call.params as { key?: string }).key === key).map(call => call.route);
    assert.deepEqual(operations.slice(operations.indexOf('doc.put')), ['doc.put', 'doc.get']);
  }
  assert.equal(f.d.calls.some(call => call.route === 'doc.list'), false);
  assert.equal((await saved(f)).versions[0]?.id, f.ui.snapshot().version);
});

for (const [key, fault] of [[registryKey, 'unavailable'], [registryKey, 'different value'], [versionKey, 'later revision']] as const) {
  test(`a lost ${key === registryKey ? 'registration' : 'version'} reply and ${fault} readback hold until reload`, async () => {
    const f = fixture(png(23));
    const send = f.d.transport.call;
    let reads = 0;
    f.d.transport.call = async (route, params) => {
      const reply = await send(route, params);
      if (route === 'doc.put' && (params as { key: string }).key === key) {
        const stored = f.d.documents.get(key)!;
        f.fail((next, requested) => {
          if (next !== 'doc.get' || requested !== key) return;
          reads++;
          if (fault === 'unavailable') return { ok: false, kind: 'unavailable' };
          return { ok: true, value: fault === 'later revision'
            ? { ...stored, revision: stored.revision + 1 }
            : { ...stored, value: { schema: PROVISIONAL_REGISTRY_SCHEMA,
              projects: [{ id: sourceProject, name: 'A different registration', createdAt: stored.updatedAt }] } } };
        });
        throw Error('Reply lost after commit');
      }
      return reply;
    };
    await captureOnce(f);
    assert.equal(f.ui.snapshot().held, true);
    assert.equal(f.ui.snapshot().failure?.outcome, 'unknown-effect');
    assert.equal(f.ui.snapshot().version, null);
    const calls = f.d.calls.length;
    await f.ui.capture();
    assert.equal(f.d.calls.length, calls);
    assert.equal(reads, 1);
    assert.deepEqual(f.puts(), key === registryKey ? [registryKey] : [registryKey, versionKey]);
    f.d.transport.call = send;
    f.fail(null);
    await f.ui.close();
    const ui = f.reopen().interactive;
    await captureOnce({ ui });
    assert.equal(ui.snapshot().error, null);
    assert.deepEqual(f.puts(), [registryKey, versionKey]);
    assert.equal((await saved(f)).versions.length, 1);
  });
}

test('an explicit duplicate capture registers an older orphan without changing its immutable version', async () => {
  const before = fixture(png(24));
  await captureOnce(before);
  const previous = before.d.documents.get(versionKey)!;
  const f = fixture(png(24));
  f.d.documents.set(versionKey, previous);
  await captureOnce(f);
  assert.equal(f.ui.snapshot().error, null);
  assert.equal(f.ui.snapshot().version, before.ui.snapshot().version);
  assert.deepEqual(f.puts(), [registryKey]);
  assert.deepEqual(f.d.documents.get(versionKey), previous);
  assert.deepEqual((await projectRegistry(f.records).list()).map(project => project.id), [sourceProject]);
});

test('resolving the first capture to its own saved project keeps the current session and frame', async () => {
  const f = fixture(png(27));
  let source = item;
  const ui = createInteractiveWorkspace(f.records, f.workspace.closure.requests, {
    preview: f.preview, sources: { async list() { return [source]; } }, onSelectProject: () => undefined,
  });
  await captureOnce({ ui });
  const { capture, session } = ui.snapshot();
  assert.ok(capture);
  source = { ...item, project: { id: sourceProject, name: 'Renamed project' } };
  await ui.refresh();
  assert.equal(ui.snapshot().session, session);
  assert.equal(ui.snapshot().capture, capture);
  await ui.capture();
  assert.equal(ui.snapshot().error, null);
  assert.deepEqual(f.puts(), [registryKey, versionKey]);
});

test('an external pairing uses only its saved ID and changing the pairing invalidates the session and marks', async () => {
  const f = fixture(png(25));
  const first = await registerProject(f.records, 'shop-one', entry.displayName);
  const second = await registerProject(f.records, 'shop-two', entry.displayName);
  let paired: InteractiveCatalogItem = { ...item, project: second };
  const ui = createInteractiveWorkspace(f.records, f.workspace.closure.requests, {
    preview: f.preview, sources: { async list() { return [paired]; } }, onSelectProject: () => undefined,
  });
  await captureOnce({ ui }, paired);
  const version = ui.snapshot().version;
  assert.ok(version);
  assert.ok(await ui.comment(version, 'label', [{ x: 10, y: 10 }], 'Only in the second project'));
  await ui.addScreen();
  const secondFlow = ui.snapshot().flow;
  assert.equal(String(secondFlow?.projectId), second.id);
  assert.equal((await f.workspace.readContent(first)).versions.length, 0);
  assert.equal((await f.workspace.readContent(second)).links[0]?.sourceProjectId, sourceProject);
  paired = { ...item, project: first };
  await ui.refresh();
  const cleared = ui.snapshot();
  assert.deepEqual([cleared.session, cleared.selected, cleared.version, cleared.flow, cleared.annotations, cleared.resumePage],
    [null, null, null, null, null, null]);
  await captureOnce({ ui }, paired);
  assert.equal(ui.snapshot().error, null);
  assert.notEqual(ui.snapshot().version, version);
  assert.equal(ui.snapshot().annotations?.snapshot.editor.document.annotations.length, 0);
  assert.equal(ui.snapshot().flow, null);
  await ui.addScreen();
  assert.equal(ui.snapshot().error, null);
  assert.equal(String(ui.snapshot().flow?.projectId), first.id);
  assert.notEqual(ui.snapshot().flow?.id, secondFlow?.id);
  assert.equal(ui.snapshot().flow?.screens[0]?.versionId, ui.snapshot().version);
  paired = { ...item, project: second };
  await ui.refresh();
  await ui.select(ui.snapshot().items[0]!);
  assert.deepEqual(ui.snapshot().flow, secondFlow, 'returning to the original pairing reopens its exact walkthrough');
  assert.equal((await f.workspace.readContent(first)).versions.length, 1);
  assert.deepEqual((await projectRegistry(f.records).list()).map(row => row.id), [first.id, second.id]);
  paired = { ...item, project: { id: 'missing', name: entry.displayName } };
  const writes = f.puts();
  await captureOnce({ ui }, paired);
  assert.equal(ui.snapshot().failure?.reason, 'project-binding');
  assert.deepEqual(f.puts(), writes, 'a vanished destination is never recreated or guessed by name');
});

test('a large live PNG keeps its original evidence and one bounded gallery and Canvas preview across reload', async () => {
  const bytes = largeImportPng(26);
  const f = fixture(bytes);
  const send = f.d.transport.call;
  f.d.transport.call = async (route, params) => {
    const result = await send(route, params);
    if (route === 'blob.put') throw Error('Thumbnail saved but its reply was lost');
    return result;
  };
  await captureOnce(f);
  const frame = f.ui.snapshot().capture!;
  assert.equal(f.ui.snapshot().error, null);
  await f.ui.close();
  const reopened = f.reopen();
  await captureOnce({ ui: reopened.interactive });
  assert.equal(reopened.interactive.snapshot().error, null);
  assert.deepEqual(f.puts(), [registryKey, versionKey]);
  assert.equal(f.d.calls.filter(call => call.route === 'blob.put').length, 1);
  const { content, thumbnails } = await reopened.contentFor({ id: sourceProject, name: entry.displayName });
  assert.equal(content.versions.length, 1);
  const version = content.versions[0]!;
  assert.deepEqual(version.capture, { route: frame.route + frame.state, viewport: frame.viewport,
    captureDigest: digestOf(bytes), sourceRevision: entry.revision, scroll: frame.scroll,
    contentSize: frame.contentSize, capturedAt: frame.capturedAt });
  assert.deepEqual(await f.records.getBlob(frame.captureDigest), bytes);
  const ref = version.thumbnail!;
  assert.notEqual(ref.digest, frame.captureDigest);
  assert.deepEqual([ref.w, ref.h], [512, 341]);
  assert.ok(ref.bytes <= DEFAULT_LIMITS.maxThumbnailBytes);
  assert.deepEqual(summarize(content).cover, ref);
  const preview = await thumbnails.readThumbnail(ref, new AbortController().signal);
  assert.equal(digestOf(preview.bytes), ref.digest);
  const cache = createCaptureCache({ readContent: async () => content, thumbnails });
  const key = captureKey(projectVersionEntity(sourceProject, version.viewId), version.id);
  await new Promise<void>(resolve => { cache.subscribe(resolve); cache.want(key); });
  assert.deepEqual(cache.peek(key), { status: 'ready', value: { url: dataUrl(preview.bytes) } });
  cache.dispose();
});
