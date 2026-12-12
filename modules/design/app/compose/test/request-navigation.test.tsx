// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense, type ReactElement } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { designModule as runsModule } from '../../../connector/design-module.ts';
import { designModule as requestsModule } from '../../../requests/design-module.ts';
import type { NavigationPort, SourceRef } from '../../../requests/src/contract.ts';
import { brandId } from '../../../requests/src/validate.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { createRunsEnvironment } from '../../sections/runs/env.ts';
import { SIMULATED_DESTINATION } from '../../sections/runs/pipeline.ts';
import { doubles } from '../../sections/test/doubles.ts';
import { readReviewRequest, selectReviewRequest } from '../annotation-request.ts';
import { mountRequests } from '../closure-views.tsx';
import { cancelRequestNavigation, resolvePacket } from '../request-navigation.ts';
import { ReviewPlanContext, type ReviewPlanPort } from '../review-plan.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, durableFixture } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

const source = (version: string, project = alpha): SourceRef => ({
  projectId: brandId(project.id), viewId: brandId('view'), versionId: brandId(version), sourceRevision: `revision-${version}`,
});
const current = () => document.querySelector('.hqr-request-row[aria-current="true"]')?.closest('li')?.getAttribute('data-hq-motion-key');
const row = (id: string) => document.querySelector<HTMLButtonElement>(`li[data-hq-motion-key="${id}"] .hqr-request-row`)!;

// Runs reads a shared promise with React.use. Wait for each transition
// through Suspense before interacting with the new section.
async function openPage(element: ReactElement) {
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(element); });
  return {
    unmount: view.unmount,
    async show(next: ReactElement) {
      await act(async () => { view.rerender(next); });
    },
  };
}

async function fixture(example = false) {
  const f = durableFixture();
  f.fail(route => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const workspace = createDesignWorkspace(f.documents);
  const env = workspace.closure.requests;
  if (example) {
    const synthetic = createRunsEnvironment({ ...doubles(), mode: 'example', requests: env, compareSlot: env.compareSlot });
    vi.spyOn(workspace.closure, 'runs').mockReturnValue(synthetic);
  }
  const runs = await workspace.closure.runs();
  const freeze = async (ref: SourceRef) => {
    const session = await env.create({ title: 'Same title', sources: [ref] });
    session.edit({ type: 'set-intent', intent: 'Adjust spacing' });
    session.edit({ type: 'set-destination', destination: SIMULATED_DESTINATION });
    const packet = await runs.pipeline.freeze(session);
    if (!packet) throw Error('Expected frozen request');
    return { session, packet, id: session.state.requestId };
  };
  const first = await freeze(source('old'));
  first.session.edit({ type: 'remove-source', versionId: source('old').versionId });
  first.session.edit({ type: 'add-source', source: source('new') });
  const head = await runs.pipeline.freeze(first.session);
  if (!head) throw Error('Expected a second packet');
  const other = await freeze(source('other'));
  const Requests = await requestsModule.view();
  const Runs = await runsModule.view();
  const navigate = vi.fn<DesignSectionProps['navigate']>();
  const write = vi.fn(() => true);
  const props: DesignSectionProps = {
    context: alpha, appearance: 'light', sectionId: 'requests', sub: null, subExplicit: false, surface: surfaceProps,
    state: { read: () => first.id, write }, navigate, navigateSub: vi.fn(), proposeProjectSwitch: vi.fn(), onCommand: () => () => {},
  };
  function page(section: 'requests' | 'connector', remembered = other.id, review: ReviewPlanPort | null = null) {
    const View = section === 'requests' ? Requests : Runs;
    return <DesignWorkspaceContext.Provider value={workspace}><Suspense fallback="Loading">
      <ReviewPlanContext.Provider value={review}>
        <View {...props} sectionId={section} state={{ read: () => remembered, write }} />
      </ReviewPlanContext.Provider>
    </Suspense></DesignWorkspaceContext.Provider>;
  }
  const before = f.double.calls.length;
  const writes = () => f.double.calls.slice(before).filter(call => ['doc.put', 'blob.put', 'event.append'].includes(call.route));
  return { workspace, env, runs, first, head, other, freeze, page, props, navigate, write, writes };
}

it('opens the exact superseded packet and returns to its button despite equal titles and opposing section memory', async () => {
  const { page, first, head, runs, navigate, writes, write } = await fixture();
  const view = await openPage(page('requests', first.id));
  const buttons = await screen.findAllByRole('button', { name: 'Open packet' });
  fireEvent.click(buttons[1]!);
  expect(navigate).toHaveBeenCalledExactlyOnceWith({ nav: 'runs', section: 'connector' });
  await view.show(page('connector'));
  await screen.findByText('Open in the connector below.');
  expect(current()).toBe(first.id);
  expect(document.querySelector('[data-opened="true"]')?.getAttribute('data-hq-motion-key')).toBe(first.packet.packetId);
  expect(runs.controller.view().packetLabel).toContain(first.packet.packetId);
  expect(runs.controller.view().confirmation).toBeNull();
  expect(resolvePacket(first.session.state, { ...first.packet, sources: head.sources })).toBeUndefined();
  expect(resolvePacket(first.session.state, { ...first.packet, authoringDigest: head.authoringDigest })).toBeUndefined();
  fireEvent.click(screen.getByRole('button', { name: 'Back to request' }));
  expect(navigate).toHaveBeenLastCalledWith({ nav: 'requests', section: 'requests' });
  await view.show(page('requests'));
  const returned = await screen.findAllByRole('button', { name: 'Open packet' });
  expect(current()).toBe(first.id);
  expect(document.activeElement).toBe(returned[1]);
  expect(runs.controller.view().packetLabel).toBeNull();
  expect(first.session.state.sends).toEqual([]);
  expect(writes()).toEqual([]);
  expect(write).not.toHaveBeenCalled();
});

it('opens Runs for the named request without picking a packet and clears a confirmation on row change and Back', async () => {
  const { page, first, other, runs, writes } = await fixture(true);
  const view = await openPage(page('requests', first.id));
  fireEvent.click(await screen.findByRole('button', { name: 'Open Runs' }));
  await view.show(page('connector'));
  await screen.findByText('No frozen request selected');
  expect(current()).toBe(first.id);
  const openConfirmation = async (sequence: number) => {
    fireEvent.click(screen.getByRole('button', { name: `Open packet #${sequence}` }));
    await screen.findByText('Open in the connector below.');
    fireEvent.click(screen.getByRole('button', { name: 'Send…' }));
    expect(screen.getByRole('button', { name: 'Confirm send' })).toBeTruthy();
  };
  await openConfirmation(2);
  fireEvent.click(row(other.id));
  await screen.findByText('No frozen request selected');
  expect(runs.controller.view().confirmation).toBeNull();
  await openConfirmation(1);
  fireEvent.click(screen.getByRole('button', { name: 'Back to request' }));
  await view.show(page('requests', first.id));
  await screen.findByLabelText('What should change');
  expect(current()).toBe(other.id);
  expect(runs.controller.view().confirmation).toBeNull();
  expect(runs.controller.view().packetLabel).toBeNull();
  expect(writes()).toEqual([]);
});

it('drops an interrupted handoff and never offers an earlier destination for an unassigned packet', async () => {
  const { first, other, runs, env, page } = await fixture(true);
  other.session.edit({ type: 'set-destination', destination: { kind: 'unassigned' } });
  const unassigned = await runs.pipeline.freeze(other.session);
  if (!unassigned) throw Error('Expected an unassigned packet');
  const view = await openPage(page('requests', first.id));
  fireEvent.click((await screen.findAllByRole('button', { name: 'Open packet' }))[0]!);
  cancelRequestNavigation(env, 'review/canvas');
  await view.show(page('connector', other.id));
  await screen.findByText('No frozen request selected');
  expect(current()).toBe(other.id);
  fireEvent.click(row(first.id));
  await screen.findByText('No frozen request selected');
  fireEvent.click(screen.getByRole('button', { name: 'Open packet #2' }));
  await screen.findByText('Open in the connector below.');
  fireEvent.click(screen.getByRole('button', { name: 'Send…' }));
  fireEvent.click(row(other.id));
  await screen.findByText('No frozen request selected');
  fireEvent.click(screen.getByRole('button', { name: 'Open packet #2' }));
  await screen.findByText('This packet has no destination.');
  expect(runs.controller.view().packetLabel).toContain(unassigned.packetId);
  expect(runs.controller.view().confirmation).toBeNull();
  expect(screen.queryByRole('button', { name: 'Send…' })).toBeNull();
  expect(other.session.state.sends).toEqual([]);
});

it('discards a late connector selection after the request changes', async () => {
  const { first, other, runs, page } = await fixture();
  const select = runs.pipeline.selectPacket.bind(runs.pipeline);
  const gate = Promise.withResolvers<void>();
  const open = vi.spyOn(runs.pipeline, 'selectPacket').mockImplementationOnce(async (session, id) => {
    await gate.promise;
    await select(session, id);
  });
  const view = await openPage(page('requests', first.id));
  fireEvent.click((await screen.findAllByRole('button', { name: 'Open packet' }))[1]!);
  await view.show(page('connector'));
  await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  fireEvent.click(row(other.id));
  await act(async () => { gate.resolve(); });
  await screen.findByText('No frozen request selected');
  expect(current()).toBe(other.id);
  expect(document.querySelector('[data-opened="true"]')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open packet #1' }));
  await screen.findByText('Open in the connector below.');
  expect(runs.controller.view().packetLabel).toContain(other.packet.packetId);
});

it('ignores foreign or stale events and never substitutes a different project for a pending packet', async () => {
  const { first, other, props, navigate, workspace, page, freeze } = await fixture();
  const foreign = await freeze(source('old', beta));
  let port!: NavigationPort;
  const Requests = mountRequests(({ navigation }) => { port = navigation!; return <p>Ready</p>; });
  const view = render(<DesignWorkspaceContext.Provider value={workspace}><Requests {...props} /></DesignWorkspaceContext.Provider>);
  await screen.findByText('Ready');
  const stale = port;
  port.navigate({ type: 'open-runs', requestId: other.id });
  port.navigate({ type: 'open-packet', requestId: first.id, packetId: other.packet.packetId });
  fireEvent.click(row(other.id));
  fireEvent.click(row(first.id));
  stale.navigate({ type: 'open-runs', requestId: first.id });
  expect(navigate).not.toHaveBeenCalled();
  port.navigate({ type: 'open-packet', requestId: first.id, packetId: first.packet.packetId });
  expect(navigate).toHaveBeenCalledTimes(1);
  view.unmount();
  workspace.activeProject.set(beta);
  await openPage(page('connector', foreign.id));
  await screen.findByText('This frozen packet is unavailable');
  expect(current()).toBeUndefined();
  expect(screen.queryByRole('button', { name: 'Open packet #1' })).toBeNull();
});

it('lets Work and annotation links take precedence over Back and consumes the displaced selection', async () => {
  const { first, other, page, env } = await fixture();
  const view = await openPage(page('connector', first.id));
  fireEvent.click(await screen.findByRole('button', { name: 'Back to request' }));
  const acknowledge = vi.fn();
  selectReviewRequest(env, alpha.id, first.id);
  await view.show(page('requests', first.id, { projectId: alpha.id, resolve: vi.fn(), openCapture: vi.fn(), acknowledge,
    incoming: { version: 1, domain: 'design', kind: 'request', projectId: alpha.id, entityId: other.id,
      title: 'Design request', returnDestination: { domain: 'design', destination: 'requests/requests' } } }));
  await waitFor(() => expect(acknowledge).toHaveBeenCalledTimes(1));
  expect(current()).toBe(other.id);
  expect(readReviewRequest(env, alpha.id)).toBe(first.id);
  await view.show(page('connector', other.id));
  fireEvent.click(await screen.findByRole('button', { name: 'Back to request' }));
  await view.show(page('requests', other.id));
  await waitFor(() => expect(readReviewRequest(env, alpha.id)).toBeNull());
  expect(current()).toBe(first.id);
  view.unmount();
  await openPage(page('requests', first.id));
  await screen.findByLabelText('What should change');
  expect(current()).toBe(first.id);
});
