import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CaptureRecord, PreviewSession, PreviewTransport, PreviewParams, PreviewValues } from '@hq/contracts/preview';
import type { CatalogEntry } from '@hq/contracts/catalog';
import { findPreview, openPreviewSource, previewGroups, previewIdentity, previewKey, previewUnavailableReason, type PreviewBookmarkStore } from '../preview-navigation.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { interactiveTarget } from '../runtime-ports.ts';
import { createBoardConnectPort } from '../board-connect-port.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from '../project-versions.ts';
import type { Placement } from '../../../canvas/src/contract.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createTransportDouble } from './bridge-double.ts';
import { createAnnotationsStorage } from '../../storage/index.ts';
import { loadAnnotations } from '../../../annotations/src/controller.ts';
import { versionId } from '../../../annotations/src/contract.ts';
import { createFakeReceiver, syntheticCatalog, syntheticDestination, syntheticIdentity } from '../../../connector/src/fakes.ts';
import type { TransportPort } from '../../../connector/src/contract.ts';
import type { RunsConnection } from '../../sections/runs/env.ts';

const digest = `sha256:${'a'.repeat(64)}` as const;
const entry: CatalogEntry = { sourceProjectId: 'a'.repeat(64) as CatalogEntry['sourceProjectId'], hostId: 'fixture-host' as CatalogEntry['hostId'],
  rootId: 'fixture-root' as CatalogEntry['rootId'], relativePath: 'sample', displayName: 'Sample website', revision: 'fixture-revision',
  repoIdentity: { localOnly: true }, previews: [], metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.com/document.html' } };
const item: InteractiveCatalogItem = { entry, hostLabel: 'Fixture source', freshness: 'fresh' };

function fixture(connection?: RunsConnection, previewBookmark?: PreviewBookmarkStore) {
  const d = createTransportDouble();
  d.failWith((route) => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const records = createBridgeWorkspaceDocuments(d.transport);
  const calls: { route: keyof PreviewParams; params: PreviewParams[keyof PreviewParams] }[] = [];
  const selected: { id: string; label: string }[] = [];
  let session: PreviewSession = { sessionId: 'fixture-session', versionId: 'unset', generation: 0, route: '/document.html', state: '',
    viewport: { w: 1024, h: 720, dpr: 1 }, contentSize: { w: 1024, h: 720 }, status: 'open', pickQualified: true };
  let captures = 0;
  let stale = false;
  let loseCaptureReply = false;
  let opening: Promise<void> | null = null;
  let releaseOpen: (() => void) | undefined;
  let enteredOpen: (() => void) | undefined;
  let queued: PreviewValues['events']['events'] = [];
  let modeStale: 'never' | 'generation' | 'always' = 'never';
  let markFailure: string | undefined;
  const capture = (): CaptureRecord => ({ ...session, captureId: `fixture-capture-${++captures}`, scroll: { x: 0, y: 0 }, captureDigest: session.route.includes('workout') ? `sha256:${'b'.repeat(64)}` : digest,
    capturedAt: '2026-01-01T00:00:00Z' });
  const preview: PreviewTransport = {
    async call<R extends keyof PreviewParams>(route: R, params: PreviewParams[R]) {
      calls.push({ route, params });
      if (route === 'mode' && (modeStale === 'always' || (modeStale === 'generation' && (params as PreviewParams['mode']).generation !== session.generation))) {
        return { ok: false as const, kind: 'stale' as const, reason: 'navigation' };
      }
      if (route === 'status' && markFailure) { const reason = markFailure; markFailure = undefined; return { ok: false as const, kind: 'stale' as const, reason }; }
      let value: PreviewValues[keyof PreviewValues];
      if (route === 'open') { enteredOpen?.(); if (opening) await opening; session = { ...session, versionId: (params as PreviewParams['open']).versionId }; value = session; }
      else if (route === 'navigate') {
        const url = new URL((params as PreviewParams['navigate']).route, 'https://example.com');
        session = { ...session, route: url.pathname + url.search, state: url.hash, generation: session.generation + 1 }; value = session;
      } else if (route === 'capture') {
        if (loseCaptureReply) throw new Error('Lost capture response');
        if (stale) return { ok: false as const, kind: 'stale' as const, reason: 'pixels-unstable' };
        value = capture();
      } else if (route === 'events') { value = { after: queued.at(-1)?.sequence ?? 0, events: queued }; queued = []; }
      else if (route === 'status' || route === 'place') value = session;
      else if (route === 'image') value = 'data:image/png;base64,AA==';
      else if (route === 'resolve') value = { frame: { viewport: session.viewport, scroll: { x: 0, y: 0 } }, results: [] };
      else value = null;
      return { ok: true as const, value: value as PreviewValues[R] };
    },
  };
  const workspace = createDesignWorkspace(records, { previewBookmark, preview, sources: { async list() { return [item]; } },
    onSelectProject: (project) => selected.push(project), runsConnection: connection });
  return { d, records, workspace, ui: workspace.interactive, calls, selected, stale: () => { stale = true; },
    loseCaptureReply: () => { loseCaptureReply = true; },
    /** The host could not keep a mark the user made and reports it once on the next status read. */
    failMark: (reason: string) => { markFailure = reason; },
    /** The host fences (placement or in-site navigation) before the renderer's next poll observes it. */
    advanceHostGeneration(stale: 'generation' | 'always' = 'generation') { modeStale = stale; session = { ...session, generation: session.generation + 1 }; },
    holdOpen() { opening = new Promise<void>((resolve) => { releaseOpen = resolve; }); return { release: () => releaseOpen!(), entered: new Promise<void>((resolve) => { enteredOpen = resolve; }) }; },
    cite() {
      const captured = capture();
      queued = [{ sequence: 2, generation: session.generation, capture: captured, event: { type: 'text-cited', generation: session.generation,
        snapshot: { identity: 'quote:Continue', text: 'Continue', rects: [{ x: 10, y: 20, width: 100, height: 30 }] },
        target: { kind: 'text', quote: 'Continue', prefix: 'Ready? ', suffix: ' now', rects: [{ x: 10, y: 20, width: 100, height: 30 }] },
        frame: { viewport: session.viewport, scroll: { x: 0, y: 0 } } } }];
    },
    pick() {
      const captured = capture();
      queued = [{ sequence: 1, generation: session.generation, capture: captured, event: { type: 'element-picked', generation: session.generation,
        snapshot: { identity: '#cta', text: 'Continue', rects: [{ x: 10, y: 20, width: 100, height: 30 }] },
        target: { kind: 'element', path: '#cta', rect: { x: 10, y: 20, width: 100, height: 30 } }, frame: { viewport: session.viewport, scroll: { x: 0, y: 0 } } } }];
    },
  };
}

async function open(f: ReturnType<typeof fixture>) {
  await f.ui.refresh(); await f.ui.select(item); await f.ui.open();
  assert.equal(f.ui.snapshot().error, null);
}

test('catalog selection opens the full document only after explicit Open and binds the real catalog identity', async () => {
  const f = fixture();
  await f.ui.refresh(); await f.ui.select(item);
  assert.deepEqual(f.selected, [{ id: entry.sourceProjectId, label: entry.displayName, navigation: 'preserve-design' }]);
  assert.equal(f.calls.length, 0);
  assert.equal(f.d.documents.size, 0);
  await f.ui.open();
  assert.equal(f.calls[0]?.route, 'open');
  assert.equal((f.calls[0]?.params as PreviewParams['open']).url, 'https://example.com/document.html');
  assert.equal(f.d.documents.size, 0, 'opening has no authoring write');
  await f.ui.navigate('/next?screen=details#expanded');
  assert.equal(f.ui.snapshot().session?.state, '#expanded');
  await f.ui.back();
  assert.equal(f.ui.snapshot().session?.route, '/document.html');
  await f.ui.place({ x: 20, y: 40, width: 800, height: 420 }, false);
  assert.deepEqual(f.calls.at(-1)?.params, { sessionId: 'fixture-session', rect: { x: 20, y: 40, width: 800, height: 420 }, visible: false });
  await f.ui.close(); assert.equal(f.calls.at(-1)?.route, 'close');
});

test('stills, held sources, unsafe URLs and missing capabilities stay unavailable', async () => {
  for (const metadata of [
    { ...entry.metadata, experienceKind: 'stills' }, { ...entry.metadata, launchUrl: 'http://example.com/site' },
    { ...entry.metadata, launchUrl: 'https://user:pass@example.com/site' }, { ...entry.metadata, launchStatus: 'unavailable' },
  ]) assert.equal(interactiveTarget({ ...item, entry: { ...entry, metadata } }), null);
  const missing = createDesignWorkspace(null).interactive;
  assert.equal(missing.available, false); await missing.refresh(); assert.match(missing.snapshot().error!, /Source catalogs unavailable/u);
  const runs = await fixture().workspace.closure.runs();
  assert.equal(runs.catalog.destinations.length, 0);
});

test('coherent Pick saves durable exact anchors and flow screens; navigation leaves previous anchors stale', async () => {
  const f = fixture(); await open(f);
  const controller = f.ui.snapshot().annotations!;
  controller.setPendingNote('Increase spacing'); controller.selectTool('pick');
  f.pick(); await f.ui.poll();
  assert.equal(f.ui.snapshot().error, null);
  const annotation = f.ui.snapshot().annotations!.snapshot.editor.document.annotations[0]!;
  assert.equal(annotation.note, 'Increase spacing');
  assert.equal(annotation.anchor.versionId, f.ui.snapshot().version);
  assert.notEqual(annotation.anchor.versionId, f.ui.snapshot().session?.versionId);
  assert.equal(annotation.anchor.route, '/document.html'); assert.equal(annotation.anchor.state, ''); assert.equal(annotation.anchor.captureDigest, digest);
  const loaded = await loadAnnotations(createAnnotationsStorage(f.records), versionId(annotation.anchor.versionId));
  assert.equal(loaded.document.annotations[0]?.note, 'Increase spacing');
  f.ui.snapshot().annotations!.selectTool('cite'); f.cite(); await f.ui.poll();
  const cited = f.ui.snapshot().annotations!.snapshot.editor.document.annotations[1]!;
  assert.equal(cited.kind, 'cite'); assert.equal(cited.anchor.target.kind, 'text');
  if (cited.anchor.target.kind === 'text') assert.equal(cited.anchor.target.quote, 'Continue');
  assert.equal(cited.anchor.versionId, annotation.anchor.versionId);
  const savedCite = await loadAnnotations(createAnnotationsStorage(f.records), versionId(annotation.anchor.versionId));
  assert.equal(savedCite.document.annotations[1]?.kind, 'cite');
  await f.ui.addScreen();
  assert.equal(f.ui.snapshot().error, null);
  assert.equal(f.ui.snapshot().flow?.projectId, entry.sourceProjectId);
  assert.equal(f.ui.snapshot().flow?.screens[0]?.state, '""', 'empty observed state uses lossless JSON encoding');
  await f.ui.navigate('/other#new');
  assert.equal(f.ui.snapshot().capture, null);
  assert.equal(f.ui.snapshot().annotations!.snapshot.editor.document.annotations[0]?.anchor.route, '/document.html');
  await f.ui.addScreen(); assert.match(f.ui.snapshot().error!, /Capture the current frame/u);
  await f.ui.close();
});

test('stale capture writes no project, annotation or flow records', async () => {
  const f = fixture(); await open(f); f.stale(); await f.ui.capture();
  assert.match(f.ui.snapshot().error!, /pixels-unstable/u);
  assert.equal(f.d.documents.size, 0); assert.equal(f.ui.snapshot().capture, null);
  await f.ui.close();
});

test('preview to proposal preserves anchors through the frozen packet; only Runs confirmation sends', async () => {
  const receiver = createFakeReceiver({ clock: { now: Date.now }, identity: syntheticIdentity() });
  const destination = syntheticDestination({ endpoint: { transport: 'jones-code', locator: 'fixture:thread' } });
  const transport: TransportPort = { descriptor: { kind: 'jones-code', provenance: 'jones', label: 'Source fixture only', qualification: { level: 'qualified', evidenceRef: 'fixture-only' } },
    identify: (endpoint, signal) => receiver.identify(endpoint, signal),
    async send(handoff, endpoint, signal) { const result = await receiver.send(handoff, endpoint, signal); return result.kind === 'rejected' ? result : { ...result, receipt: { ...result.receipt, provenance: 'jones' } }; },
    lookup: (query, signal) => receiver.lookup(query, signal) };
  const connection: RunsConnection = { getCatalog: () => ({ ...syntheticCatalog(), observedAt: new Date().toISOString(), destinations: [destination] }), transports: { 'jones-code': transport } };
  const memoryOnly = await createDesignWorkspace(null, { runsConnection: connection }).closure.runs();
  assert.equal(memoryOnly.catalog.destinations.length, 0, 'a live connection requires durable workspace records');
  const f = fixture(connection);
  await open(f);
  f.ui.snapshot().annotations!.selectTool('pick'); f.pick(); await f.ui.poll();
  const requestId = await f.ui.createProposal('Make the selected control easier to read');
  assert.equal(f.ui.snapshot().error, null); assert.ok(requestId);
  const request = await f.workspace.closure.requests.open(requestId);
  assert.equal(request.state.draft?.sources[0]?.projectId, entry.sourceProjectId);
  assert.equal(request.state.draft?.annotations[0]?.anchor.captureDigest, digest);
  request.edit({ type: 'set-destination', destination: { kind: 'existing-thread', destinationId: destination.destinationId, label: destination.label } });
  const runs = await f.workspace.closure.runs();
  const packet = await runs.pipeline.freeze(request); assert.ok(packet);
  assert.equal(packet.annotations[0]?.anchor.route, '/document.html');
  await runs.pipeline.selectPacket(request, packet.packetId);
  assert.equal(receiver.calls.send, 0);
  runs.controller.requestSend(); assert.equal(receiver.calls.send, 0);
  const result = await runs.pipeline.confirm();
  assert.equal(result?.outcome, 'attempted'); assert.equal(receiver.calls.send, 1);
  await f.ui.close();
});


test('deactivation closes a late Open response and never leaves a live session in the module', async () => {
  const f = fixture(); await f.ui.refresh(); await f.ui.select(item);
  const gate = f.holdOpen();
  const opening = f.ui.open();
  await gate.entered;
  await f.ui.deactivate(); gate.release(); await opening;
  assert.equal(f.ui.snapshot().session, null);
  assert.equal(f.calls.at(-1)?.route, 'close');
});

test('an unknown capture outcome is held and never retried by another click', async () => {
  const f = fixture(); await open(f); f.loseCaptureReply();
  await f.ui.capture(); await f.ui.capture();
  assert.equal(f.calls.filter((call) => call.route === 'capture').length, 1);
  assert.equal(f.ui.snapshot().held, true); assert.match(f.ui.snapshot().error!, /unknown/u);
  assert.equal(f.d.documents.size, 0); await f.ui.close();
});

async function settle(done: () => boolean) {
  for (let turn = 0; turn < 50 && !done(); turn++) await new Promise((resolve) => setImmediate(resolve));
}
const modeCalls = (f: ReturnType<typeof fixture>) => f.calls.filter((call) => call.route === 'mode').map((call) => call.params as PreviewParams['mode']);

test('a mode change racing a host fence re-reads the session and applies the mode once at the new generation', async () => {
  const f = fixture(); await open(f);
  const before = modeCalls(f).length, generation = f.ui.snapshot().session!.generation;
  f.advanceHostGeneration();
  f.ui.snapshot().annotations!.selectTool('pick');
  await settle(() => modeCalls(f).length >= before + 2);
  assert.deepEqual(modeCalls(f).slice(before).map((call) => [call.mode, call.generation]), [['pick', generation], ['pick', generation + 1]]);
  assert.equal(f.ui.snapshot().session?.generation, generation + 1);
  assert.equal(f.ui.snapshot().error, null, 'a benign fence is not reported as a stale failure');
  await f.ui.close();
});

test('a mode change that stays stale is reported after one bounded retry', async () => {
  const f = fixture(); await open(f);
  const before = modeCalls(f).length;
  f.advanceHostGeneration('always');
  f.ui.snapshot().annotations!.selectTool('cite');
  await settle(() => f.ui.snapshot().error !== null);
  await settle(() => false);
  assert.equal(modeCalls(f).length, before + 2);
  assert.equal(f.ui.snapshot().error, 'Preview stale: navigation');
  await f.ui.close();
});

test('a mode change replaces a finished notice; a failed mark is reported until the next mark succeeds', async () => {
  const f = fixture(); await open(f);
  await f.ui.capture();
  assert.equal(f.ui.snapshot().notice, 'Coherent capture saved.');
  f.ui.snapshot().annotations!.selectTool('cite');
  assert.equal(f.ui.snapshot().notice, null, 'the Cite instruction is no longer hidden by an older notice');
  f.failMark('mark-pixels-unstable'); await f.ui.poll();
  assert.equal(f.ui.snapshot().error, 'Preview stale: mark-pixels-unstable');
  f.cite(); await f.ui.poll();
  assert.equal(f.ui.snapshot().annotations!.snapshot.editor.document.annotations.length, 1);
  assert.equal(f.ui.snapshot().error, null);
  await f.ui.close();
});

test('one app session captures two routes into distinct immutable versions and reopens flow, annotations and frozen proposal', async () => {
  const f = fixture(); await open(f);
  const hostSession = f.ui.snapshot().session!.sessionId;
  await f.ui.capture(); await f.ui.addScreen();
  const today = f.ui.snapshot().version!;
  assert.equal(f.ui.snapshot().error, null);
  await f.ui.navigate('/workout?screen=workout');
  await f.ui.capture(); await f.ui.addScreen();
  const workout = f.ui.snapshot().version!;
  assert.equal(f.ui.snapshot().error, null); assert.notEqual(workout, today);
  assert.equal(f.ui.snapshot().session!.sessionId, hostSession);
  const controller = f.ui.snapshot().annotations!;
  controller.setPendingNote('Clarify the workout action'); controller.selectTool('pick');
  f.pick(); await f.ui.poll();
  assert.equal(f.ui.snapshot().version, workout, 'same coherent frame reuses its immutable capture version');
  const proposalId = await f.ui.createProposal('Clarify the workout action'); assert.ok(proposalId);
  const request = await f.workspace.closure.requests.open(proposalId);
  const packet = await request.freeze(); assert.ok(packet);
  assert.equal(packet.sources[0]?.versionId, workout);
  assert.equal(packet.annotations[0]?.anchor.versionId, workout);
  assert.equal(packet.annotations[0]?.anchor.route, '/workout?screen=workout');
  assert.equal(packet.annotations[0]?.anchor.captureDigest, `sha256:${'b'.repeat(64)}`);
  await f.ui.close();
  const reopened = createDesignWorkspace(f.records);
  assert.ok(reopened.bridged);
  const project = { id: String(entry.sourceProjectId), name: entry.displayName };
  const { content } = await reopened.contentFor(project);
  assert.equal(content.versions.length, 2);
  assert.equal(content.versions.find((version) => version.id === today)?.capture.route, '/document.html');
  assert.equal(content.versions.find((version) => version.id === today)?.capture.captureDigest, digest);
  assert.equal(content.versions.find((version) => version.id === workout)?.capture.route, '/workout?screen=workout');
  const { flows } = await reopened.flowsFor(project);
  assert.deepEqual(flows[0]?.screens.map((screen) => screen.versionId), [today, workout]);
  const annotations = await reopened.annotationsEnv().controllerFor(versionId(workout));
  assert.equal(annotations.snapshot.editor.document.annotations[0]?.note, 'Clarify the workout action');
  const recovered = await reopened.closure.requests.open(proposalId);
  assert.equal(recovered.state.packets[0]?.authoringDigest, packet.authoringDigest);
  assert.equal(recovered.state.sends.length, 0);
});


test('capture acceptance notifies the workspace content feed after a save, a repeated frame and a failed save', async () => {
  const f = fixture(); await open(f);
  const project = String(entry.sourceProjectId);
  const seen: number[] = [];
  f.workspace.contentEvents.subscribe(project, () => seen.push(f.workspace.contentEvents.revision(project)));
  await f.ui.capture();
  assert.equal(f.ui.snapshot().error, null);
  assert.deepEqual(seen, [1], 'a saved capture version notifies once');
  await f.ui.capture();
  assert.deepEqual(seen, [1, 2], 'the same frame writes nothing new but still lets readers re-read');
  f.d.failWith((route) => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } }
    : route === 'doc.put' ? { ok: false, kind: 'invalid' } : undefined);
  await f.ui.navigate('/workout?screen=workout');
  await f.ui.capture();
  assert.notEqual(f.ui.snapshot().error, null, 'the refused project write is reported');
  assert.deepEqual(seen, [1, 2, 3], 'a failed project write still notifies, because cached readers may be stale');
});

test('unavailable source selection never changes project context', async () => {
  const f = fixture(); await f.ui.refresh();
  const unavailable = { ...item, entry: { ...entry, metadata: { ...entry.metadata, launchStatus: 'unavailable' } } };
  const ui = createDesignWorkspace(f.records, { sources: { async list() { return [unavailable]; } }, onSelectProject: (project) => f.selected.push(project) }).interactive;
  await ui.refresh(); await ui.select(unavailable);
  assert.equal(f.selected.length, 0);
  assert.equal(ui.snapshot().selected, null);
});


test('preview groups keep collection identities distinct and place held sources outside openable groups', () => {
  const collection = (host: string, root: string, id: string, name: string): InteractiveCatalogItem => ({ ...item, entry: { ...entry,
    hostId: host as CatalogEntry['hostId'], rootId: root as CatalogEntry['rootId'],
    metadata: { ...entry.metadata, collectionId: id, collectionName: name } } });
  const still = { ...item, entry: { ...entry, metadata: { experienceKind: 'stills' } } };
  const held = { ...item, freshness: 'offline' };
  const result = previewGroups([collection('one', 'root', 'a', 'Collection'), collection('one', 'root', 'b', 'Collection'),
    collection('two', 'root', 'a', 'Collection'), collection('one', 'other-root', 'a', 'Collection'), item, still, held]);
  assert.equal(result.groups.length, 5);
  assert.equal(result.groups.at(-1)?.label, item.hostLabel);
  assert.deepEqual(result.unavailable, [still, held]);
  assert.match(previewUnavailableReason(still), /Still images/);
  assert.match(previewUnavailableReason(held), /offline/);
  assert.notEqual(previewKey({ hostId: 'one', sourceProjectId: entry.sourceProjectId }), previewKey({ hostId: 'two', sourceProjectId: entry.sourceProjectId }));
});

test('explicit card action resolves host and source identity before selection and opening', async () => {
  const f = fixture(); await f.ui.refresh();
  assert.equal(await openPreviewSource(f.ui, { hostId: 'another-host', sourceProjectId: entry.sourceProjectId }), false);
  assert.equal(await openPreviewSource(f.ui, { hostId: entry.hostId, sourceProjectId: 'same-title-is-not-identity' }), false);
  assert.equal(f.selected.length, 0); assert.equal(f.calls.length, 0);
  assert.equal(await openPreviewSource(f.ui, previewIdentity(item)), true);
  assert.equal(f.selected.length, 1); assert.equal(f.calls[0]?.route, 'open');
  assert.equal(f.ui.snapshot().selected?.entry.hostId, entry.hostId);
  await f.ui.close();
});

test('persisted Resume remains passive through startup and refresh until explicit click', async () => {
  let saved: ReturnType<typeof previewIdentity> | null = null;
  let writes = 0;
  const store: PreviewBookmarkStore = { read: () => saved, write: (identity) => { saved = identity; writes++; } };
  const original = fixture(undefined, store); await original.ui.refresh(); await original.ui.select(item);
  assert.deepEqual(saved, { hostId: entry.hostId, sourceProjectId: entry.sourceProjectId });
  assert.equal(writes, 1);
  const restarted = fixture(undefined, store);
  await restarted.ui.refresh(); await restarted.ui.refresh();
  assert.equal(restarted.ui.snapshot().selected, null);
  assert.equal(restarted.selected.length, 0); assert.equal(restarted.calls.length, 0); assert.equal(writes, 1);
  assert.deepEqual(restarted.ui.snapshot().bookmark, saved);
  assert.equal(await openPreviewSource(restarted.ui, restarted.ui.snapshot().bookmark!), true);
  assert.equal(restarted.calls[0]?.route, 'open');
  await restarted.ui.close();
});

test('missing or unavailable Resume retains the opaque bookmark and never selects or opens', async () => {
  for (const items of [[], [{ ...item, freshness: 'offline' }]]) {
    const saved = previewIdentity(item); let writes = 0; let selected = 0;
    const ui = createDesignWorkspace(null, { previewBookmark: { read: () => saved, write: () => { writes++; } },
      sources: { async list() { return items; } }, onSelectProject: () => { selected++; } }).interactive;
    await ui.refresh();
    assert.deepEqual(ui.snapshot().bookmark, saved);
    assert.equal(await openPreviewSource(ui, saved), false);
    assert.equal(selected, 0); assert.equal(writes, 0); assert.equal(ui.snapshot().session, null);
    assert.match(previewUnavailableReason(findPreview(ui.snapshot().items, saved)), /not in|offline/);
  }
});

test('adding a third captured screen preserves a board link after reloading the saved flow', async () => {
  const f = fixture();
  await open(f);
  assert.ok(f.workspace.bridged);
  const project = { id: String(entry.sourceProjectId), name: entry.displayName };
  await f.ui.capture(); await f.ui.addScreen();
  const first = f.ui.snapshot().version!;
  await f.ui.navigate('/workout#details');
  await f.ui.capture(); await f.ui.addScreen();
  const second = f.ui.snapshot().version!;
  const env = await f.workspace.flowsFor(project, { revision: f.workspace.contentEvents.revision(project.id) });
  const board = createBoardConnectPort({
    isScreen: () => true,
    readContent: () => f.workspace.readContent(project),
    flows: async () => ({ repository: env.repository, list: async () => env.flows }),
    changed: () => f.workspace.contentEvents.notify(project.id),
    open: () => {},
    newId: () => 'hotspot-board-link',
  });
  const placed = (revision: string) => ({ ref: { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision } }) as Placement;
  const linked = await board.link(placed(first), placed(second));
  assert.equal(linked.status, 'linked');
  const refreshed = await f.workspace.flowsFor(project, { revision: f.workspace.contentEvents.revision(project.id) });
  assert.equal(refreshed.flows[0]?.hotspots[0]?.id, 'hotspot-board-link');
  await f.ui.navigate('/checkout');
  await f.ui.capture(); await f.ui.addScreen();
  const third = f.ui.snapshot().version!;
  assert.equal(f.ui.snapshot().error, null);
  const reopened = createDesignWorkspace(f.records);
  assert.ok(reopened.bridged);
  const saved = (await reopened.flowsFor(project)).flows[0]!;
  assert.deepEqual(saved.screens.map((screen) => screen.versionId), [first, second, third]);
  assert.deepEqual(saved.hotspots.map((hotspot) => hotspot.id), ['hotspot-board-link']);
});
