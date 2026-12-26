import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CaptureRecord, PreviewSession, PreviewTransport, PreviewParams, PreviewValues } from '@hq/contracts/preview';
import type { CatalogEntry } from '@hq/contracts/catalog';
import { findPreview, flowScreenLocation, openPreviewSource, previewGroups, previewIdentity, previewKey, previewRoute, previewUnavailableReason, previewViewport, type PreviewBookmarkStore } from '../preview-navigation.ts';
import { anchorMatches, captureMatches } from '../interactive-workspace.ts';
import { flowScreenReason } from '../interactive-authoring.ts';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { interactiveTarget } from '../runtime-ports.ts';
import { createBoardConnectPort } from '../board-connect-port.ts';
import { bindFlowToProject, PROJECT_VERSIONS_PROVIDER_ID } from '../project-versions.ts';
import type { Placement } from '../../../canvas/src/contract.ts';
import { flowVersionLocation } from '../capture-location.ts';
import { projectRegistry, registerProject } from '../screen-versions.ts';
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
  let selectedItem = item;
  let scroll = { x: 0, y: 0 };
  let blockNavigation = false;
  let stale = false;
  let loseCaptureReply = false;
  let opening: Promise<void> | null = null;
  let releaseOpen: (() => void) | undefined;
  let enteredOpen: (() => void) | undefined;
  let queued: PreviewValues['events']['events'] = [];
  let modeStale: 'never' | 'generation' | 'always' = 'never';
  let markFailure: string | undefined;
  const capture = (): CaptureRecord => ({ ...session, captureId: `fixture-capture-${++captures}`, scroll, captureDigest: session.route.includes('workout') ? `sha256:${'b'.repeat(64)}` : digest,
    capturedAt: '2026-01-01T00:00:00Z' });
  const preview: PreviewTransport = {
    async call<R extends keyof PreviewParams>(route: R, params: PreviewParams[R]) {
      calls.push({ route, params });
      if (route === 'mode' && (modeStale === 'always' || (modeStale === 'generation' && (params as PreviewParams['mode']).generation !== session.generation))) {
        return { ok: false as const, kind: 'stale' as const, reason: 'navigation' };
      }
      if (route === 'status' && markFailure) { const reason = markFailure; markFailure = undefined; return { ok: false as const, kind: 'stale' as const, reason }; }
      let value: PreviewValues[keyof PreviewValues];
      if (route === 'open') {
        enteredOpen?.(); if (opening) await opening;
        const { versionId, viewport, url } = params as PreviewParams['open'];
        const start = new URL(url);
        session = { ...session, versionId, viewport, contentSize: { w: viewport.w + scroll.x, h: viewport.h + scroll.y }, route: start.pathname + start.search, state: start.hash };
        value = session;
      }
      else if (route === 'navigate') {
        if (blockNavigation) { blockNavigation = false; return { ok: false as const, kind: 'blocked' as const, reason: 'navigation' }; }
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
  const workspace = createDesignWorkspace(records, { previewBookmark, preview, sources: { async list() { return [selectedItem]; } },
    onSelectProject: (project) => selected.push(project), runsConnection: connection });
  return { d, records, workspace, ui: workspace.interactive, calls, selected, stale: () => { stale = true; },
    changeSource: (next: InteractiveCatalogItem) => { selectedItem = next; },
    scrollTo: (x: number, y: number) => {
      scroll = { x, y };
      session = { ...session, contentSize: { w: session.viewport.w + x, h: session.viewport.h + y } };
    },
    blockNextNavigation: () => { blockNavigation = true; },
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

test('binding uses the complete historical live location without folding arbitrary flow labels into the route', () => {
  assert.equal(flowVersionLocation({ route: '/a?test=x', state: JSON.stringify('#total') }), '/a?test=x#total');
  assert.equal(flowVersionLocation({ route: '/a#total', state: JSON.stringify('#total') }), '/a#total');
  assert.equal(flowVersionLocation({ route: '/a', state: 'expanded' }), '/a');
});

test('a linked site keeps a single saved-project ID through capture, playback, reopening and an unsent request', async () => {
  const f = fixture();
  const project = await registerProject(f.records, 'saved-store', 'Shop');
  await f.workspace.projectPreviews!.save(project, 'https://example.com/document.html', 'revision1', null);
  await f.ui.refresh();
  const site = f.ui.snapshot().items.find(item => item.project?.id === project.id)!;
  assert.notEqual(String(site.entry.sourceProjectId), project.id);
  assert.equal(f.calls.length, 0);
  assert.ok(await openPreviewSource(f.ui, previewIdentity(site)));
  assert.equal(f.selected.at(-1)?.id, project.id);
  assert.equal(f.workspace.activeProject.current()?.id, project.id);
  await f.ui.capture();
  await f.ui.addScreen();
  const flow = f.ui.snapshot().flow!;
  assert.equal(f.ui.snapshot().error, null);
  assert.equal(String(flow.projectId), project.id);
  assert.equal(flow.screens[0]?.versionId, f.ui.snapshot().version);
  const id = await f.ui.createProposal('Move this action below the offer');
  assert.ok(id);
  await f.ui.close();
  const reopened = createDesignWorkspace(f.records);
  const content = await reopened.readContent(project);
  assert.equal(content.versions.length, 1);
  assert.equal(content.links[0]?.sourceProjectId, site.entry.sourceProjectId);
  assert.deepEqual((await projectRegistry(f.records).list()).map(row => row.id), [project.id]);
  const draft = await reopened.closure.requests.open(id);
  assert.equal(String(draft.state.draft?.sources[0]?.projectId), project.id);
  assert.equal(draft.state.sends.length, 0);
  assert.equal(bindFlowToProject(flow, content).screens[0]?.binding, 'exact');
});

test('an external source joins Projects on its first saved capture', async () => {
  const f = fixture();
  await open(f);
  assert.equal((await projectRegistry(f.records).list()).length, 0);
  await f.ui.capture();
  await f.ui.capture();
  const registered = await projectRegistry(f.records).list();
  assert.equal(registered.length, 1);
  assert.equal(String(registered[0]!.id), entry.sourceProjectId);
});

test('a restored Jones target cannot open a listener on this device, even when paired', () => {
  const target = (launchUrl: string, sourceKind: string) => interactiveTarget({
    ...item, project: { id: 'local', name: 'Fixture' },
    entry: { ...entry, metadata: { ...entry.metadata, sourceKind, launchUrl } },
  });
  for (const url of ['http://127.1:3500/', 'https://shop.localhost./', 'https://[::ffff:127.0.0.1]/', 'https://ip6-loopback/',
    'https://project.internal/', 'https://100.64.0.1/', 'https://[64:ff9b::7f00:1]/']) {
    assert.equal(target(url, 'jones-project'), null);
  }
  assert.equal(target('https://example.org/app', 'jones-project')?.url, 'https://example.org/app');
  assert.equal(target('http://localhost:3500/', 'manual')?.url, 'http://localhost:3500/');
  assert.equal(target('https://project.internal/', 'manual')?.url, 'https://project.internal/');
});

test('pairing redirects only future captures and a refreshed destination closes the previous session without launching', async () => {
  const f = fixture();
  const saved = await registerProject(f.records, 'workspace-shop', entry.displayName);
  const separate = { id: String(entry.sourceProjectId), name: entry.displayName };
  await open(f);
  await f.ui.capture();
  const original = await f.workspace.readContent(separate);
  assert.equal(original.versions.length, 1);
  const sites = f.workspace.projectPreviews!;
  await sites.saveBinding(f.ui.snapshot().selected!, saved.id);
  await f.ui.refresh();
  assert.equal(f.ui.snapshot().session, null);
  assert.equal(f.ui.snapshot().capture, null);
  assert.equal(f.calls.filter(call => call.route === 'open').length, 1);
  assert.ok(await openPreviewSource(f.ui, previewIdentity(item)));
  assert.equal(f.selected.at(-1)?.id, saved.id);
  await f.ui.navigate('/new-page');
  await f.ui.capture();
  const paired = await f.workspace.readContent(saved);
  assert.deepEqual(paired.versions.map(version => version.capture.route), ['/new-page']);
  await sites.saveBinding(f.ui.snapshot().selected!, null);
  await f.ui.refresh();
  assert.equal(f.ui.snapshot().capture, null);
  assert.equal(f.ui.snapshot().session, null);
  assert.deepEqual(await f.workspace.readContent(saved), paired);
  assert.deepEqual(await f.workspace.readContent(separate), original);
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

test('history commits only observed same-site pages, preserves queries and sections, and drops a superseded forward branch', async () => {
  const f = fixture(); await open(f);
  await f.ui.navigate('?tab=details#first');
  await f.ui.navigate('#second');
  const history = ['/document.html', '/document.html?tab=details#first', '/document.html?tab=details#second'];
  assert.deepEqual(f.ui.snapshot().history, history);
  f.blockNextNavigation(); await f.ui.back();
  assert.match(f.ui.snapshot().error!, /blocked/u);
  assert.deepEqual(f.ui.snapshot().history, history);
  assert.deepEqual(f.ui.snapshot().forwardHistory, []);
  await f.ui.back();
  assert.deepEqual(f.ui.snapshot().forwardHistory, history.slice(2));
  await f.ui.forward();
  assert.deepEqual(f.ui.snapshot().history, history);
  await f.ui.back(); await f.ui.navigate('/next');
  assert.deepEqual(f.ui.snapshot().forwardHistory, []);
  const calls = f.calls.length;
  for (const route of ['//elsewhere.invalid', '/\\elsewhere.invalid', 'https://example.com/', 'relative', '/a\nb', '/' + 'x'.repeat(2048)]) {
    assert.equal(previewRoute(route, { route: '/here' }), null);
    await f.ui.navigate(route);
  }
  assert.equal(f.calls.length, calls, 'invalid destinations never reach the host');
  await f.ui.close();
});

test('resizing reopens the observed path at the new viewport and Resume never persists an address or crosses revisions', async () => {
  const saved: unknown[] = [];
  const f = fixture(undefined, { read: () => null, write: (value) => saved.push(value) });
  await open(f);
  await f.ui.navigate('/get-started?step=2#layout');
  await f.ui.capture();
  const original = f.ui.snapshot().version;
  const history = f.ui.snapshot().history;
  const tablet = previewViewport('tablet')!;
  await f.ui.resize(tablet);
  assert.equal(f.ui.snapshot().error, null);
  assert.equal(f.ui.snapshot().capture, null);
  assert.deepEqual(f.ui.snapshot().history, history);
  const opens = () => f.calls.filter((call) => call.route === 'open').map(({ params }) => params as PreviewParams['open']);
  assert.equal(opens().length, 2);
  assert.equal(opens()[1]?.url, 'https://example.com/get-started?step=2#layout');
  assert.deepEqual(opens()[1]?.viewport, { w: 768, h: 1024, dpr: 1 });
  await f.ui.resize(tablet);
  assert.equal(opens().length, 2, 'a matching size leaves the page alone');
  await f.ui.capture(); assert.notEqual(f.ui.snapshot().version, original);
  await f.ui.close();
  assert.equal(await openPreviewSource(f.ui, previewIdentity(item), true), true);
  assert.equal(opens()[2]?.url, opens()[1]?.url);
  assert.deepEqual(opens()[2]?.viewport, tablet);
  await f.ui.close();
  f.changeSource({ ...item, entry: { ...entry, revision: 'second-revision' } });
  await f.ui.refresh();
  assert.equal(await openPreviewSource(f.ui, previewIdentity(item), true), true);
  assert.equal(opens().at(-1)?.url, entry.metadata.launchUrl);
  assert.deepEqual(opens().at(-1)?.viewport, previewViewport('desktop'));
  for (const bookmark of saved) assert.deepEqual(bookmark, previewIdentity(item));
  await f.ui.close();
});

test('flow links include each hash exactly once, retain exact version bindings and reject duplicate locations', async () => {
  const f = fixture(); await open(f);
  const prefix = '/guide?tab=account';
  for (const hash of ['#overview', '#billing']) {
    await f.ui.navigate(prefix + hash); await f.ui.capture(); await f.ui.addScreen();
    assert.equal(f.ui.snapshot().error, null);
    const screen = f.ui.snapshot().flow!.screens.at(-1)!;
    assert.equal(screen.route, prefix + hash);
    assert.equal(screen.route + JSON.parse(screen.state), prefix + hash, 'matches the existing Open live caller');
    assert.equal(flowScreenLocation(screen), prefix + hash);
    assert.equal(flowScreenLocation({ route: prefix, state: JSON.stringify(hash) }), prefix + hash, 'legacy split hash');
    assert.equal(flowScreenLocation({ route: screen.route, state: JSON.stringify(hash) }), null, 'do not double a fragment');
  }
  const { capture, version, flow } = f.ui.snapshot();
  assert.ok(capture && version && flow);
  const legacy = { ...flow, screens: flow.screens.map((screen) => ({ ...screen, route: prefix, state: JSON.stringify('#billing') })) };
  assert.match(flowScreenReason(legacy, capture, version)!, /already/u);
  await f.ui.addScreen();
  assert.match(f.ui.snapshot().error!, /already/u);
  assert.equal(f.ui.snapshot().flow!.screens.length, 2);
  const reopened = createDesignWorkspace(f.records);
  assert.ok(reopened.bridged);
  const project = { id: String(entry.sourceProjectId), name: entry.displayName };
  const { content } = await reopened.contentFor(project);
  const { flows } = await reopened.flowsFor(project);
  assert.deepEqual(bindFlowToProject(flows[0]!, content).screens.map((screen) => screen.binding), ['exact', 'exact']);
  await f.ui.close();
});

test('point and reversed region comments save on the captured scroll frame and only checked marks enter the unsent request', async () => {
  const f = fixture(); await open(f);
  f.scrollTo(11, 380);
  await f.ui.navigate('/pricing#plans'); await f.ui.capture();
  const { capture, version, session } = f.ui.snapshot();
  assert.ok(capture && version && session);
  assert.equal(captureMatches(capture, { ...session, status: 'crashed' }), false);
  const saved = await createDesignWorkspace(f.records).readContent({ id: String(entry.sourceProjectId), name: entry.displayName });
  const metadata = saved.versions.find((item) => String(item.id) === version)?.capture;
  assert.deepEqual(metadata?.scroll, { x: 11, y: 380 });
  assert.deepEqual(metadata?.contentSize, capture.contentSize);
  assert.equal(metadata?.capturedAt, capture.capturedAt);
  const first = await f.ui.comment(version, 'label', [{ x: 20, y: 452 }], 'Tighten this gap');
  const box = await f.ui.comment(version, 'box', [{ x: 301, y: 520 }, { x: 55, y: 401 }], 'Simplify this row');
  assert.ok(first && box);
  assert.deepEqual(first.anchor.target, { kind: 'region', rect: { x: 20, y: 452, width: 0, height: 0 } });
  assert.deepEqual(box.anchor.target, { kind: 'region', rect: { x: 55, y: 401, width: 246, height: 119 } });
  assert.equal(anchorMatches(first.anchor, capture, version), true);
  assert.equal(anchorMatches(first.anchor, { ...capture, scroll: { x: 11, y: 381 } }, version), false);
  await f.ui.editMark(version, (editor) => editor.setNote(box.id, 'Use a single heading'));
  await f.ui.editMark(version, (editor) => editor.remove(first.id));
  await f.ui.editMark(version, (editor) => editor.undo());
  const annotations = await loadAnnotations(createAnnotationsStorage(f.records), versionId(version));
  assert.deepEqual(annotations.document.annotations.map((mark) => mark.note), ['Tighten this gap', 'Use a single heading']);
  const requestId = await f.ui.createProposal('  Improve the plan comparison  ', { version, annotationIds: [box.id] });
  assert.ok(requestId);
  const { state } = await createDesignWorkspace(f.records).closure.requests.open(requestId);
  assert.deepEqual(state.draft?.destination, { kind: 'unassigned' });
  assert.equal(state.draft?.intent, 'Improve the plan comparison');
  assert.equal(state.draft?.sources[0]?.versionId, version);
  assert.equal(state.draft?.sources[0]?.sourceRevision, entry.revision);
  assert.deepEqual(state.draft?.annotations.map((annotation) => annotation.id), [box.id]);
  assert.equal(state.draft?.annotations[0]?.note, 'Use a single heading');
  assert.equal(state.draft?.evidence[0]?.label, '/pricing#plans');
  assert.equal(state.draft?.evidence[0]?.digest, capture.captureDigest);
  assert.deepEqual(state.draft?.attachments, []);
  assert.deepEqual(state.packets, []);
  assert.deepEqual(state.sends, []);
  await f.ui.close();
});

test('bad geometry, stale versions and missing selected comments fail before a request is created', async () => {
  const f = fixture(); await open(f); await f.ui.capture();
  const { version } = f.ui.snapshot();
  assert.ok(version);
  assert.equal(await f.ui.comment(version, 'label', [{ x: -1, y: 30 }], 'Outside'), undefined);
  assert.equal(await f.ui.comment(version, 'box', [{ x: 2, y: 5 }, { x: 2, y: 15 }], 'Too small'), undefined);
  assert.equal(await f.ui.comment(version, 'label', [{ x: 10, y: 20 }], '  '), undefined);
  assert.equal(await f.ui.createProposal('Revise', { version, annotationIds: ['absent'] }), undefined);
  assert.match(f.ui.snapshot().error!, /comments changed/u);
  await f.ui.navigate('/different#page'); await f.ui.capture();
  assert.equal(await f.ui.comment(version, 'label', [{ x: 10, y: 30 }], 'Old spot'), undefined);
  assert.equal(await f.ui.createProposal('Stale', { version, annotationIds: [] }), undefined);
  assert.deepEqual(f.ui.snapshot().annotations?.snapshot.editor.document.annotations, []);
  assert.deepEqual(await f.workspace.closure.requests.store.listRequests(), []);
  await f.ui.close();
});

test('a failed request flush holds further saves and never reports success or creates a replacement', async () => {
  const f = fixture(); await open(f); await f.ui.capture();
  let puts = 0;
  f.d.failWith((route) => {
    if (route === 'event.read') return { ok: true, value: { events: [], status: { state: 'ok' } } };
    if (route === 'doc.put' && ++puts === 2) return { ok: false, kind: 'unavailable' };
    return undefined;
  });
  assert.equal(await f.ui.createProposal('Use less padding'), undefined);
  assert.equal(f.ui.snapshot().held, true);
  assert.match(f.ui.snapshot().error!, /unresolved/u);
  assert.equal(f.ui.snapshot().notice, null);
  assert.equal(await f.ui.createProposal('Use less padding'), undefined);
  assert.equal(puts, 2);
  assert.equal((await f.workspace.closure.requests.store.listRequests()).length, 1);
  await f.ui.close();
});

test('leaving during source selection cancels resume before any host open', async () => {
  const f = fixture(); await f.ui.refresh();
  let enter!: () => void, release!: () => void;
  const entered = new Promise<void>((resolve) => { enter = resolve; });
  const pending = new Promise<void>((resolve) => { release = resolve; });
  f.d.failWith((route) => {
    if (route !== 'doc.get') return undefined;
    enter();
    return pending.then(() => ({ ok: true, value: null }));
  });
  const resume = openPreviewSource(f.ui, previewIdentity(item), true);
  await entered;
  await f.ui.deactivate();
  release();
  assert.equal(await resume, false);
  assert.equal(f.ui.snapshot().session, null);
  assert.equal(f.calls.length, 0);
});

async function savedComment() {
  const f = fixture(); await open(f); await f.ui.capture();
  const version = f.ui.snapshot().version!;
  const mark = await f.ui.comment(version, 'label', [{ x: 10, y: 10 }], 'Saved note');
  assert.ok(mark);
  const controller = f.ui.snapshot().annotations!;
  const call = f.d.transport.call;
  const other = createAnnotationsStorage(createBridgeWorkspaceDocuments({ call }));
  const operations: string[] = [];
  const send: typeof call = (route, params) => {
    operations.push(route);
    return call(route, params);
  };
  f.d.transport.call = send;
  return { ui: f.ui, d: f.d, version, mark, controller, other, operations, send };
}

const failedSave = ['doc.get', 'doc.put', 'doc.get'];

test('a lost comment save accepts only an identical readback and holds a different document', async () => {
  const { ui, d, version, mark, controller, other, operations, send } = await savedComment();
  let puts = 0;
  d.transport.call = async (route, params) => {
    if (route !== 'doc.put') return send(route, params);
    if (++puts === 2) await other.save({ ...controller.snapshot.editor.document, revisit: [mark.id] });
    await send(route, params);
    throw new Error('Lost comment save response');
  };
  await ui.saveAnnotations();
  assert.equal(ui.snapshot().error, null);
  assert.deepEqual(operations, [], 'a clean save needs no write or readback');
  assert.equal(await ui.editMark(version, (editor) => editor.setNote(mark.id, 'Confirmed note')), true);
  assert.equal(ui.snapshot().error, null);
  assert.equal(ui.snapshot().held, false);
  assert.equal(controller.snapshot.save, 'saved');
  assert.deepEqual(await other.load(versionId(version)), controller.snapshot.editor.document);
  await ui.saveAnnotations();
  assert.equal(ui.snapshot().error, null);
  assert.deepEqual(operations, failedSave, 'base check, failed write and one readback leave a clean controller');

  assert.equal(await ui.editMark(version, (editor) => editor.setNote(mark.id, 'New note')), undefined);
  assert.equal(ui.snapshot().held, true);
  assert.match(ui.snapshot().error!, /unresolved/u);
  assert.equal(ui.snapshot().notice, null);
  await ui.saveAnnotations();
  assert.equal(await ui.editMark(version, (editor) => editor.remove(mark.id)), undefined);
  assert.deepEqual(operations, [...failedSave, ...failedSave], 'two real writes, one readback each and no fallback or replay');
  assert.deepEqual(await other.load(versionId(version)), { ...controller.snapshot.editor.document, revisit: [mark.id] });
  await ui.close();
});

test('a concurrent comment edit before the base check holds without a write or a fallback read', async () => {
  const { ui, version, mark, controller, other, operations } = await savedComment();
  await other.save({ ...controller.snapshot.editor.document, revisit: [mark.id] });
  assert.equal(await ui.editMark(version, (editor) => editor.toggleRevisit(mark.id)), undefined);
  assert.equal(controller.snapshot.save, 'conflict');
  assert.equal(ui.snapshot().held, true);
  await ui.saveAnnotations();
  assert.deepEqual(operations, ['doc.get']);
  await ui.close();
});

for (const refusal of ['conflict', 'unavailable']) {
  test(`a concurrent writer's identical comment cannot confirm a refused save (${refusal})`, async () => {
    const { ui, d, version, mark, controller, other, operations, send } = await savedComment();
    d.transport.call = async (route, params) => {
      if (route === 'doc.put') {
        await other.save(controller.snapshot.editor.document);
        if (refusal === 'unavailable') d.failWith((next) => next === 'doc.put' ? { ok: false, kind: refusal } : undefined);
      }
      return send(route, params);
    };
    assert.equal(await ui.editMark(version, (editor) => editor.toggleRevisit(mark.id)), undefined);
    assert.equal(ui.snapshot().held, true);
    await ui.saveAnnotations();
    assert.deepEqual(operations, failedSave);
    assert.equal(d.documents.get(`design/annotations/${version}`)?.revision, 2, 'the competing save was not overwritten');
    await ui.close();
  });
}

for (const cause of ['an unavailable readback', 'a later identical revision', 'a newer local edit']) {
  test(`a lost comment reply with ${cause} holds without a second lookup or write`, async () => {
    const { ui, d, version, mark, controller, other, operations, send } = await savedComment();
    d.transport.call = async (route, params) => {
      const result = await send(route, params);
      if (route !== 'doc.put') return result;
      if (cause === 'an unavailable readback') d.failWith((next) => next === 'doc.get' ? { ok: false, kind: 'unavailable' } : undefined);
      if (cause === 'a later identical revision') await other.save(controller.snapshot.editor.document);
      if (cause === 'a newer local edit') controller.toggleRevisit(mark.id);
      throw new Error('Lost comment save response');
    };
    assert.equal(await ui.editMark(version, (editor) => editor.setNote(mark.id, 'Pending')), undefined);
    assert.equal(ui.snapshot().held, true);
    assert.equal(ui.snapshot().notice, null);
    d.failWith(null);
    await ui.saveAnnotations();
    assert.deepEqual(operations, failedSave);
    assert.deepEqual(controller.snapshot.editor.document.revisit, cause === 'a newer local edit' ? [mark.id] : []);
    assert.deepEqual(await other.load(versionId(version)), { ...controller.snapshot.editor.document, revisit: [] });
    await ui.close();
  });
}
