import assert from 'node:assert/strict';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, it } from 'vitest';
import { loadArrangement } from '../../../canvas/src/codec.ts';
import { projectId as projectsProjectId } from '../../../projects/src/ids.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createWorkspaceCaptureImages } from '../compare-catalog.ts';
import { createDesignSession, workspaceHasNoProjects } from '../design-session.tsx';
import { SAMPLE_TAG } from '../labels.ts';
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
  it('is a fictional project whose every record is labelled sample, not as the owner\'s saved workspace', async () => {
    const { workspace, report } = await createSampleWorkspace();
    assert.equal(workspace.bridged, true, 'it runs the production composition, not a separate fake');
    assert.equal(workspace.storageTag, SAMPLE_TAG);
    assert.match(SAMPLE_TAG.text, /fictional/i);
    assert.match(SAMPLE_TAG.text, /session only/i);
    assert.match(SAMPLE_PROJECT.name, /sample/i);
    assert.equal(workspace.activeProject.current()?.id, SAMPLE_PROJECT.id);
    const env = await workspace.contentFor(SAMPLE_PROJECT);
    assert.equal(env.tag, SAMPLE_TAG, 'Projects shows the sample label, not "Saved on this device"');
    assert.ok(env.content.versions.length >= 8);
    assert.equal(env.content.versions.length, report.versions);
    assert.ok(env.content.versions.every((version) => version.origin === 'synthetic-fixture'), 'every version says it is a synthetic fixture');
    assert.ok(env.content.versions.every((version) => version.capture.captureDigest !== undefined));
    assert.match(workspace.closure.label, /session only/i, 'Requests and References carry the sample label too');
  });

  it('seeds two flows, a populated board, a comparison, components and linked references', async () => {
    const { workspace, report } = await createSampleWorkspace();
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
      assert.deepEqual([...first.png], [...second.png], `${id} renders the same bytes every time`);
      assert.deepEqual([...first.png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], `${id} is a PNG`);
    }
    const thumb = renderThumbnail('home-v1');
    assert.ok(Math.max(thumb.width, thumb.height) <= 240);
  });

  it('serves the stored capture bytes to Compare and refuses bytes that do not match the digest', async () => {
    const { workspace, memory } = await createSampleWorkspace();
    const env = await workspace.contentFor(SAMPLE_PROJECT);
    const version = env.content.versions[0]!;
    const documents = createBridgeWorkspaceDocuments(memory.transport);
    const images = createWorkspaceCaptureImages((digest) => documents.getBlob!(digest));
    const catalogCapture = {
      kind: 'static-capture' as const, captureId: 'c1', versionId: version.id, route: version.capture.route, state: '',
      viewport: version.capture.viewport, contentSize: { width: version.capture.viewport.w, height: version.capture.viewport.h },
      captureDigest: version.capture.captureDigest!, mediaType: 'image/png' as const, capturedAt: version.createdAt, origin: 'browser' as const, fixture: true,
    };
    const shown = await images.readCapture(catalogCapture as never, new AbortController().signal);
    assert.match(shown.src, /^data:image\/png;base64,/u);
    const tampered = createWorkspaceCaptureImages(async () => new Uint8Array([1, 2, 3]));
    await assert.rejects(tampered.readCapture(catalogCapture as never, new AbortController().signal), /does not match its digest/u);
    const absent = createWorkspaceCaptureImages(async () => null);
    await assert.rejects(absent.readCapture(catalogCapture as never, new AbortController().signal), /not stored/u);
  });

  it('never calls the owner\'s store: sample writes stay in memory', async () => {
    const owner = createTransportDouble();
    const ownerDocuments = createBridgeWorkspaceDocuments(owner.transport);
    const session = createDesignSession({ documents: ownerDocuments });
    await session.decided;
    owner.calls.length = 0;
    session.enterSample();
    const { memory } = await session.sample();
    assert.ok(memory.writes() > 20, 'the sample was seeded into memory');
    assert.equal(owner.calls.filter((call) => WRITE_ROUTES.includes(call.route)).length, 0, 'nothing was written to the owner\'s store');
    assert.equal(owner.calls.length, 0, 'the owner\'s store was not even read while the sample runs');
    assert.equal(owner.documents.size, 0);
  });
});

describe('session', () => {
  it('opens the sample for a workspace with no project, remembers leaving it, and never pulls the owner back in', async () => {
    const owner = createTransportDouble();
    const ownerDocuments = createBridgeWorkspaceDocuments(owner.transport);
    assert.equal(await workspaceHasNoProjects(ownerDocuments), true);
    const session = createDesignSession({ documents: ownerDocuments });
    assert.equal(await session.decided, 'sample');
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
    const withProject = createDesignSession({ documents: ownerDocuments });
    assert.equal(await withProject.decided, 'durable');

    const broken = createTransportDouble();
    broken.failWith(() => ({ ok: false, kind: 'unavailable' }));
    assert.equal(await createDesignSession({ documents: createBridgeWorkspaceDocuments(broken.transport) }).decided, 'durable', 'an unreadable store is not mistaken for an empty one');
    assert.equal(await createDesignSession({ documents: null }).decided, 'durable');
  });
});

describe('sample label in the section frame', () => {
  it('shows the sample chip, what it means and a Leave sample button, and leaving removes them', async () => {
    const owner = createTransportDouble();
    const session = createDesignSession({ documents: createBridgeWorkspaceDocuments(owner.transport) });
    // The frame takes its tag from the workspace in force, as the real sections do.
    const Frame = () => <SectionFrame lane="test" entry="test" tags={[useDesignWorkspace().storageTag]}><p>Body</p></SectionFrame>;
    await act(async () => {
      render(<DesignSessionProvider session={session} durable={createDesignWorkspace(null)}><Frame /></DesignSessionProvider>);
    });
    await screen.findByText('Body');
    assert.ok(screen.getByText('Sample workspace'));
    assert.match(document.querySelector('[data-hqd-sample-note]')?.textContent ?? '', /Fictional.*session only.*nothing is saved or sent/u);
    fireEvent.click(screen.getByRole('button', { name: 'Leave sample' }));
    await waitFor(() => assert.ok(screen.queryByText('Sample workspace') === null, 'the sample chip is gone'));
    assert.ok(document.querySelector('[data-hqd-sample-note]') === null, 'the sample note is gone');
    assert.ok(screen.getByText('Example'), 'the owner\'s workspace shows its own label');
    await act(async () => { session.enterSample(); });
    await screen.findByRole('button', { name: 'Leave sample' });
  });
});
