// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReferenceEnvelope } from '@hq/contracts';
import { brandId } from '../../../requests/src/validate.ts';
import { RequestsSection } from '../../sections/requests/View.tsx';
import { RequestsWorkbench, type WorkbenchPorts } from '../../sections/requests/Workbench.tsx';
import { createDesignReferenceProvider } from '../../references-provider/index.ts';
import { createDesignReferenceReads } from '../reference-reads.ts';
import { ReviewPlanContext, reviewTarget, type ReviewPlanPort } from '../review-plan.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { alpha, beta, durableFixture } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

async function fixture() {
  const f = durableFixture();
  f.fail(route => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  const env = createDesignWorkspace(f.documents).closure.requests;
  const create = () => env.create({ title: 'Private annotation', sources: [
    { projectId: brandId(alpha.id), viewId: brandId('private-view'), versionId: brandId('older'), sourceRevision: 'private-source' },
  ] });
  const session = await create();
  const other = await create();
  const provider = createDesignReferenceProvider(createDesignReferenceReads(f.documents), env.clock.now);
  const openCapture = vi.fn<(target: ReferenceEnvelope) => void>();
  const host = { projectId: alpha.id, resolve: vi.fn(provider.resolve), openCapture };
  const ports: WorkbenchPorts = {
    loadRequests: async () => [other, session], loadVersions: async () => [], createRequest: vi.fn(create),
    readSelected: () => other.state.requestId, writeSelected: vi.fn(), openProjects: vi.fn(), openRequests: vi.fn(), openRuns: vi.fn(),
  };
  const renderRequests = (port: ReviewPlanPort, sessionOnly = false) => render(
    <ReviewPlanContext.Provider value={port}>
      <RequestsWorkbench mode="requests" ports={{ ...ports, sessionOnly }} compareSlot={env.compareSlot}>
        {current => <RequestsSection env={env} session={current} />}
      </RequestsWorkbench>
    </ReviewPlanContext.Provider>,
  );
  return { env, session, other, host, ports, renderRequests };
}

it('plans the selected saved request once without exposing private text, then returns by identity despite equal titles', async () => {
  const { session, other, host, ports, renderRequests } = await fixture();
  const view = renderRequests(host);
  const plan = await screen.findByRole('button', { name: 'Plan review' });
  expect(host.resolve).not.toHaveBeenCalled();
  fireEvent.click(plan);
  fireEvent.click(plan);
  await waitFor(() => expect(host.openCapture).toHaveBeenCalledTimes(1));
  const target = host.openCapture.mock.calls[0]![0];
  expect(target).toEqual({
    version: 1, domain: 'design', kind: 'request', projectId: alpha.id, entityId: other.state.requestId,
    sourceRevision: expect.stringMatching(/^request-draft:v1:sha256:[0-9a-f]{64}$/u), title: 'Design request',
    returnDestination: { domain: 'design', destination: 'requests/requests' },
  });
  expect(host.resolve).toHaveBeenCalledExactlyOnceWith(target);
  expect(other.state.packets).toEqual([]);
  expect(other.state.sends).toEqual([]);
  view.unmount();
  ports.readSelected = () => session.state.requestId;
  renderRequests({ ...host, incoming: target });
  await waitFor(() => expect(ports.writeSelected).toHaveBeenCalledExactlyOnceWith(other.state.requestId));
  expect(document.querySelector('.hqr-request-row[aria-current="true"]')?.closest('li')?.getAttribute('data-hq-motion-key')).toBe(other.state.requestId);
  expect(ports.createRequest).not.toHaveBeenCalled();
});

it('pairs review actions with the exact source while keeping local freeze separate and the sample isolated', async () => {
  const { env, session, host } = await fixture();
  session.edit({ type: 'set-intent', intent: 'Move the heading.' });
  await session.flush();
  const port = { call: vi.fn(async () => { throw Error('Unexpected target lookup'); }), copy: vi.fn(async () => {}) };
  const handoff = { name: alpha.name, port, content: vi.fn(async () => { throw Error('Unexpected content read'); }) };
  const section = (example: boolean) => <ReviewPlanContext.Provider value={host}>
    <RequestsSection env={env} session={session} example={example} handoff={handoff}
      sourceLabel={id => id === 'older' ? 'Saved view · v1' : null} />
  </ReviewPlanContext.Provider>;
  const view = render(section(false));
  const group = screen.getByRole('group', { name: 'Draft actions' });
  expect(group.parentElement?.textContent).toContain('Saved view · v1');
  const review = within(group).getByRole('button', { name: 'Review handoff' });
  expect(review.getAttribute('aria-haspopup')).toBe('dialog');
  expect(within(group).getByRole('button', { name: 'Plan review' })).toBeTruthy();
  expect(within(group).queryByRole('button', { name: 'Freeze request' })).toBeNull();
  const footer = screen.getByRole('button', { name: 'Freeze request' }).closest('footer')!;
  expect(within(footer).getByRole('list', { name: 'Request progress' })).toBeTruthy();
  expect(footer.textContent).toContain('Nothing is sent');
  act(() => { session.edit({ type: 'set-title', title: '' }); });
  expect(review.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(review.getAttribute('aria-describedby')!)?.textContent).toBe(session.state.blockers[0]);
  fireEvent.click(review);
  expect(screen.queryByRole('dialog')).toBeNull();
  await act(async () => { await session.flush(); });
  view.rerender(section(true));
  expect(screen.queryByRole('group', { name: 'Draft actions' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Review handoff' })).toBeNull();
  expect(port.call).not.toHaveBeenCalled();
  expect(port.copy).not.toHaveBeenCalled();
  expect(host.openCapture).not.toHaveBeenCalled();
  expect(session.state.packets).toHaveLength(0);
});

it('holds unsaved or mismatched requests, and drops a late resolution after an edit', async () => {
  const { env, session, host } = await fixture();
  expect(await reviewTarget(session.state, { ...host, projectId: beta.id })).toBeNull();
  expect(host.resolve).not.toHaveBeenCalled();
  render(<ReviewPlanContext.Provider value={host}><RequestsSection env={env} session={session} /></ReviewPlanContext.Provider>);
  const plan = screen.getByRole('button', { name: 'Plan review' });
  fireEvent.click(plan);
  act(() => { session.edit({ type: 'set-intent', intent: 'New private text' }); });
  fireEvent.click(plan);
  expect(plan.getAttribute('aria-disabled')).toBe('true');
  await act(async () => { await session.flush(); });
  await screen.findByText(/Couldn’t verify the saved request/u);
  expect(host.openCapture).not.toHaveBeenCalled();
});

it('never substitutes a different request on return or exposes planning in the fictional sample', async () => {
  const { session, host, ports, renderRequests } = await fixture();
  const target = await reviewTarget(session.state, host);
  if (!target) throw new Error('Expected a saved request');
  const view = renderRequests({ ...host, incoming: { ...target, entityId: 'missing' } });
  await screen.findByText('This draft isn’t available in this project');
  expect(screen.queryByRole('button', { name: 'Plan review' })).toBeNull();
  expect(ports.writeSelected).not.toHaveBeenCalled();
  view.unmount();
  renderRequests({ ...host, incoming: target }, true);
  await screen.findByRole('region', { name: 'Requests' });
  expect(screen.queryByRole('button', { name: 'Plan review' })).toBeNull();
  expect(ports.writeSelected).not.toHaveBeenCalled();
});
