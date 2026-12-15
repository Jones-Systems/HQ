import assert from 'node:assert/strict';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, it } from 'vitest';
import { loadArrangement } from '../../../canvas/src/codec.ts';
import { projectId as projectsProjectId } from '../../../projects/src/ids.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createWorkspaceCaptureImages, staticCaptureOf } from '../compare-catalog.ts';
import { createDesignSession } from '../design-session.tsx';
import { SAMPLE_TAG } from '../labels.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { DiscoveryView } from '../views/DiscoveryView.tsx';
import { ProjectsView } from '../views/ProjectsView.tsx';
import { TasteSourcesView } from '../views/TasteSourcesView.tsx';
import { useHandoffQueue } from '../sources/taste-handoff.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { createSampleWorkspace, SAMPLE_PROJECT } from '../sample/index.ts';
import { renderScene, renderThumbnail, SCENES } from '../sample/larkspur.ts';
import { createTransportDouble } from './bridge-double.ts';
import { DesignSessionProvider } from '../design-session.tsx';
import { SectionFrame } from '../views/SectionFrame.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';

afterEach(cleanup);

const WRITE_ROUTES = ['doc.put', 'blob.put', 'event.append'];

describe('sample workspace', () => {
  let shared!: Awaited<ReturnType<typeof createSampleWorkspace>>;
  beforeAll(async () => { shared = await createSampleWorkspace(); });

  it('is a fictional project whose every record is labelled sample, not as the owner\'s saved workspace', async () => {
    const { workspace, report } = shared;
    assert.equal(workspace.bridged, true, 'it runs the production composition, not a separate fake');
    assert.equal(workspace.storageTag, SAMPLE_TAG);
    assert.match(SAMPLE_TAG.text, /fictional/i);
    assert.match(SAMPLE_TAG.text, /session only/i);
    assert.match(SAMPLE_PROJECT.name, /sample/i);
    assert.equal(workspace.activeProject.current()?.id, SAMPLE_PROJECT.id);
    const firstRead = workspace.contentFor(SAMPLE_PROJECT);
    assert.equal(workspace.contentFor(SAMPLE_PROJECT), firstRead);
    const env = await firstRead;
    assert.equal(env.tag, SAMPLE_TAG, 'Projects shows the sample label, not "Saved on this device"');
    const projects = await workspace.projectsFor(SAMPLE_PROJECT);
    assert.deepEqual(projects.getSnapshot().registry.provenance, { kind: 'session', label: 'Session only' });
    assert.ok(env.content.versions.length >= 8);
    assert.equal(env.content.versions.length, report.versions);
    assert.ok(env.content.versions.every((version) => version.origin === 'synthetic-fixture'), 'every version says it is a synthetic fixture');
    assert.ok(env.content.versions.every((version) => version.capture.captureDigest !== undefined));
    assert.match(workspace.closure.label, /session only/i, 'Requests and References carry the sample label too');
  });

  it('seeds two flows, a populated board, a comparison, components and linked references', async () => {
    const { workspace, report } = shared;
    assert.equal(report.flows, 2);
    const flows = await workspace.flowsFor(SAMPLE_PROJECT);
    assert.deepEqual(flows.flows.map((flow) => flow.title).sort(), ['Buy a tin (mobile)', 'Find a tea (desktop)']);
    const buy = flows.flows.find((flow) => flow.title === 'Buy a tin (mobile)')!;
    assert.equal(buy.screens.length, 5);
    assert.ok(buy.hotspots.length >= 5, 'the flow has real connections between its screens');

    const canvas = await workspace.canvasFor(SAMPLE_PROJECT);
    assert.ok(canvas);
    const loaded = await loadArrangement(canvas.storage, canvas.canvasId);
    assert.equal(loaded.status, 'loaded');
    if (loaded.status !== 'loaded') return;
    assert.ok(loaded.arrangement.artboards.length >= 2);
    assert.ok(loaded.arrangement.items.length >= 8);
    assert.deepEqual(canvas.sourceErrors, []);
    for (const provider of canvas.adapters) assert.equal(provider.tag, SAMPLE_TAG, `${provider.label} is tagged sample`);

    const compare = await workspace.compareFor(SAMPLE_PROJECT);
    const panels = compare.getSnapshot().comparison.panels;
    assert.deepEqual(panels.map((panel) => panel.role), ['baseline', 'candidate']);
    compare.dispose();

    const library = await workspace.componentsFor(SAMPLE_PROJECT);
    assert.ok((await library.listComponents()).length >= 2);

    const references = await workspace.closure.references();
    assert.ok(Object.keys(references.library.state.references).length >= 4, 'references are present');
    assert.ok(Object.keys(references.library.state.uses).length >= 2, 'and some are used in this project');
  });

  it('draws deterministic synthetic captures with no third-party images', () => {
    for (const id of Object.keys(SCENES) as (keyof typeof SCENES)[]) {
      const first = renderScene(id);
      const second = renderScene(id);
      assert.deepEqual(first.png, second.png, `${id} renders the same bytes every time`);
      assert.deepEqual([...first.png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${id} is a PNG`);
    }
    const cover = renderThumbnail('home-v1');
    assert.deepEqual([cover.width, cover.height], SCENES['home-v1'].scale === 1 ? [896, 560] : [512, 320]);
    const compact = renderThumbnail('home-v1', 240);
    assert.deepEqual([compact.width, compact.height], [240, 150]);
  });

  it('serves the stored capture bytes to Compare and refuses bytes that do not match the digest', async () => {
    const { workspace, memory } = shared;
    const env = await workspace.contentFor(SAMPLE_PROJECT);
    const version = env.content.versions[0]!;
    const documents = createBridgeWorkspaceDocuments(memory.transport);
    const images = createWorkspaceCaptureImages((digest) => documents.getBlob!(digest));
    const catalogCapture = staticCaptureOf(version, SAMPLE_PROJECT.id)!;
    assert.equal(catalogCapture.origin, 'sample');
    assert.equal(catalogCapture.fixture, true);
    assert.equal(catalogCapture.capturedAt, undefined);
    assert.equal(catalogCapture.contentSize, undefined);
    const shown = await images.readCapture(catalogCapture, new AbortController().signal);
    assert.match(shown.src, /^data:image\/png;base64,/u);
    const tampered = createWorkspaceCaptureImages(async () => new Uint8Array([1, 2, 3]));
    await assert.rejects(tampered.readCapture(catalogCapture, new AbortController().signal), /does not match its digest/u);
    const absent = createWorkspaceCaptureImages(async () => null);
    await assert.rejects(absent.readCapture(catalogCapture, new AbortController().signal), /not stored/u);
  });

  it('never calls the owner\'s store: sample writes stay in memory', async () => {
    const owner = createTransportDouble();
    const session = createDesignSession();
    const durable = createDesignWorkspace(createBridgeWorkspaceDocuments(owner.transport));
    const Body = () => <p>{useDesignWorkspace().storageTag.text}</p>;
    render(<DesignSessionProvider session={session} durable={durable}><Body /></DesignSessionProvider>);
    await act(async () => { session.enterSample(); await session.sample(); });
    assert.ok(screen.getByText(SAMPLE_TAG.text));
    const { memory } = await session.sample();
    assert.ok(memory.writes() > 20, 'the sample was seeded into memory');
    assert.equal(owner.calls.filter((call) => WRITE_ROUTES.includes(call.route)).length, 0, 'nothing was written to the owner\'s store');
    assert.equal(owner.calls.length, 0, 'the owner\'s store was not even read while the sample runs');
    assert.equal(owner.documents.size, 0);
  });
});

describe('session', () => {
  it('stays in the real workspace until the user chooses a sample and never pulls them back in', async () => {
    const owner = createTransportDouble();
    const session = createDesignSession();
    const durable = createDesignWorkspace(createBridgeWorkspaceDocuments(owner.transport));
    const Body = () => <p>{useDesignWorkspace() === durable ? 'My projects' : 'Sample'}</p>;
    const view = render(<DesignSessionProvider session={session} durable={durable}><Body /></DesignSessionProvider>);
    assert.ok(screen.getByText('My projects'));
    assert.equal(session.mode(), 'durable');
    view.unmount();
    session.enterSample();
    assert.equal(session.mode(), 'sample');
    const seen: string[] = [];
    session.subscribe(() => seen.push(session.mode()));
    session.leaveSample();
    assert.equal(session.mode(), 'durable');
    session.leaveSample();
    assert.deepEqual(seen, ['durable'], 'leaving twice notifies once');
    session.enterSample();
    assert.equal(session.mode(), 'sample');
    assert.equal(owner.calls.filter((call) => WRITE_ROUTES.includes(call.route)).length, 0, 'switching modes never writes the owner\'s store');
  });

  it('keeps the owner\'s workspace when it has a project, when it cannot be read, or when there is no storage', async () => {
    const owner = createTransportDouble();
    const ownerDocuments = createBridgeWorkspaceDocuments(owner.transport);
    const { createProjectsStorage } = await import('../../storage/index.ts');
    const { createProvisionalLocalRegistry } = await import('../../../projects/src/registry.ts');
    const registry = createProvisionalLocalRegistry({ storage: createProjectsStorage(ownerDocuments), clock: { now: () => '2026-01-01T00:00:00Z' }, ids: { next: () => 'mine' } });
    await registry.create({ name: 'My project' });
    assert.equal(projectsProjectId('mine'), 'mine');

    const broken = createTransportDouble();
    broken.failWith(() => ({ ok: false, kind: 'unavailable' }));
    for (const data of [ownerDocuments, createBridgeWorkspaceDocuments(broken.transport), null]) {
      const durable = createDesignWorkspace(data);
      const session = createDesignSession();
      const Body = () => <p>{useDesignWorkspace() === durable ? 'My projects' : 'Sample'}</p>;
      const view = render(<DesignSessionProvider session={session} durable={durable}><Body /></DesignSessionProvider>);
      assert.ok(screen.getByText('My projects'));
      assert.equal(session.mode(), 'durable');
      view.unmount();
    }
    assert.deepEqual(broken.calls, [], 'choosing a workspace does not depend on a registry read');
  });
});

describe('sample label in the section frame', () => {
  it('shows the sample chip, what it means and a Leave sample button, and leaving removes them', async () => {
    const session = createDesignSession();
    session.enterSample();
    // The frame takes its tag from the workspace in force, as the real sections do.
    const Frame = () => <SectionFrame lane="test" entry="test" tags={[useDesignWorkspace().storageTag]}><p>Body</p></SectionFrame>;
    await act(async () => {
      render(<DesignSessionProvider session={session} durable={createDesignWorkspace(null)}><Frame /></DesignSessionProvider>);
      assert.equal(session.mode(), 'sample');
      await session.sample();
    });
    await screen.findByText('Body');
    assert.ok(screen.getByText('Sample workspace'));
    assert.match(document.querySelector('[data-hqd-sample-note]')?.textContent ?? '', /Fictional.*session only.*nothing is saved or sent/u);
    fireEvent.click(screen.getByRole('button', { name: 'Leave sample' }));
    await waitFor(() => assert.ok(screen.queryByText('Sample workspace') === null, 'the sample chip is gone'));
    assert.ok(document.querySelector('[data-hqd-sample-note]') === null, 'the sample note is gone');
    assert.ok(screen.getByText('Example'), 'the owner\'s workspace shows its own label');
    await act(async () => { session.enterSample(); await session.sample(); });
    await screen.findByRole('button', { name: 'Leave sample' });
  });
});

const sectionProps: DesignSectionProps = {
  context: { id: 'owner-project', name: 'Owner project' }, appearance: 'light', sectionId: 'projects',
  state: { read: () => undefined, write: () => true }, sub: null, subExplicit: false,
  navigate() {}, navigateSub() {}, proposeProjectSwitch() {}, onCommand: () => () => {},
  surface: (kind) => ({ 'data-hqd-surface': kind, style: { colorScheme: 'normal', filter: 'none', mixBlendMode: 'normal',
    opacity: 1, isolation: 'isolate', forcedColorAdjust: 'none', backgroundColor: 'transparent' } }),
};

it('opens sample Projects and Discovery without calling the desktop catalog through exit', async () => {
  const owner = createTransportDouble();
  const descriptor = Object.getOwnPropertyDescriptor(window, 'hqServices');
  Object.defineProperty(window, 'hqServices', { configurable: true, value: { design: owner.transport } });
  try {
    const session = createDesignSession();
    const durable = createDesignWorkspace(null);
    session.enterSample();
    const pane = (which: 'projects' | 'discovery') => <DesignSessionProvider session={session} durable={durable}>
      <Suspense fallback={null}>{session.mode() === 'sample' &&
        (which === 'projects' ? <ProjectsView {...sectionProps} /> : <DiscoveryView {...sectionProps} />)}</Suspense>
    </DesignSessionProvider>;
    await session.sample();
    let view!: ReturnType<typeof render>;
    await act(async () => { view = render(pane('projects')); });
    await screen.findByText(SAMPLE_PROJECT.name);
    assert.equal(screen.queryByRole('button', { name: 'Choose projects folder' }), null);
    await act(async () => { view.rerender(pane('discovery')); });
    await screen.findByText(/Saved catalog snapshot/u);
    assert.equal(screen.queryByText(SAMPLE_PROJECT.name), null);
    await act(async () => { session.leaveSample(); view.rerender(pane('discovery')); });
    assert.deepEqual(owner.calls, []);
  } finally {
    if (descriptor) Object.defineProperty(window, 'hqServices', descriptor);
    else Reflect.deleteProperty(window, 'hqServices');
  }
});

it('preserves the owner Taste queue while sample Taste uses its own project and discards its queue on exit', async () => {
  const session = createDesignSession();
  const durable = createDesignWorkspace(null);
  durable.tasteQueue.add({ id: 'same', kind: 'reference', label: 'Owner reference', from: 'references' });
  session.enterSample();
  const { workspace } = await session.sample();
  workspace.tasteQueue.add({ id: 'same', kind: 'reference', label: 'Sample component reference', from: 'components' });
  const QueueContents = () => {
    const { tasteQueue } = useDesignWorkspace();
    const queued = useHandoffQueue(tasteQueue);
    return <output aria-label="Current workspace queue">{queued.map((item) => item.label).join(', ')}</output>;
  };
  await act(async () => {
    render(<DesignSessionProvider session={session} durable={durable}>
      <QueueContents />
      <Suspense fallback={null}>{session.mode() === 'sample' && <TasteSourcesView {...sectionProps} />}</Suspense>
    </DesignSessionProvider>);
    await workspace.contentFor(SAMPLE_PROJECT);
  });
  const versions = await screen.findByRole('combobox', { name: 'Version to rate' }) as HTMLSelectElement;
  assert.equal(versions.options.length, 9, 'the sample’s eight versions should be usable under another shell project');
  assert.equal(screen.getByLabelText('Current workspace queue').textContent, 'Sample component reference');
  assert.equal(screen.queryByText('Owner reference'), null);
  await act(async () => {
    workspace.tasteQueue.remove('same', 'reference');
    workspace.tasteQueue.add({ id: 'sample-only', kind: 'component', label: 'Sample component', from: 'components' });
    session.leaveSample();
  });
  assert.equal(screen.getByLabelText('Current workspace queue').textContent, 'Owner reference');
  assert.deepEqual(durable.tasteQueue.snapshot().map((item) => item.label), ['Owner reference']);
  await act(async () => { session.enterSample(); await session.sample(); });
  assert.deepEqual((await session.sample()).workspace.tasteQueue.snapshot(), []);
});

it('rejects competing sample creates and updates at the same revision', async () => {
  const { transport, writes } = createMemoryTransport();
  const put = (expectedRevision: number | null, value: string) => transport.call('doc.put', { key: 'flow', value, expectedRevision });
  for (const observed of [null, 1]) {
    const outcomes = await Promise.all([put(observed, 'left'), put(observed, 'right')]);
    const accepted = outcomes.find((result) => result.ok);
    assert.ok(accepted?.ok);
    assert.equal(outcomes.filter((result) => !result.ok && result.kind === 'conflict').length, 1);
    const stored = await transport.call('doc.get', { key: 'flow' });
    assert.ok(stored.ok);
    assert.deepEqual(stored.value, accepted.value);
    assert.equal(stored.value?.revision, (observed ?? 0) + 1);
  }
  assert.equal(writes(), 2);
});


it('does no setup before the explicit sample action and seeds it once per visit', async () => {
  let builds = 0;
  const session = createDesignSession({ build: () => {
    builds += 1;
    return createSampleWorkspace();
  } });
  await Promise.resolve();
  assert.equal(builds, 0);
  assert.equal(session.mode(), 'durable');
  session.enterSample();
  session.enterSample();
  assert.equal(session.mode(), 'sample');
  assert.equal((await session.sample()).workspace.activeProject.current()?.id, SAMPLE_PROJECT.id);
  assert.equal(builds, 1);
});
