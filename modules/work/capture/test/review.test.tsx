import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReferenceEnvelope, ReferenceResolution } from '@hq/contracts';
import { fixedNow, item, NOW, setup, writes } from '../../board/test/fixtures';
import { HQ_REFERENCES_FEATURE, useWorkState } from '../../core';
import { WorkLinks } from '../../references/WorkLinks';
import { WorkReviewContext, type WorkReviewPort } from '../../references/review';
import { QuickCapture } from '../QuickCapture';

afterEach(cleanup);

const features = [HQ_REFERENCES_FEATURE];
const project = { id: 'project-a', name: 'Synthetic project' };
const request: ReferenceEnvelope = {
  version: 1, domain: 'design', kind: 'request', projectId: project.id, entityId: 'request-1',
  title: 'Design request', sourceRevision: `request-draft:v1:sha256:${'a'.repeat(64)}`,
  returnDestination: { domain: 'design', destination: 'requests/requests' },
};
const resolution: ReferenceResolution = {
  status: 'changed', latestTitle: 'Private annotation', latestRevision: request.sourceRevision,
  targetProjectId: project.id, observedAt: NOW, destination: 'requests/requests',
};
const link = { id: 'ref-001', kind: 'hq' as const, label: request.title, target: request };

function capture(env: Awaited<ReturnType<typeof setup>>, overrides: Partial<WorkReviewPort> = {}, example = false) {
  const openItem = vi.fn();
  const close = vi.fn();
  const consumed = vi.fn();
  const host = { project, request, resolve: vi.fn(async () => resolution), snapshot: env.device.snapshot, close, ...overrides };
  function Mounted() {
    const state = useWorkState(env.store);
    return <WorkReviewContext.Provider value={host}>
      <QuickCapture open={false} onClose={vi.fn()} onConsumed={consumed} seed={{ text: 'Unrelated toolbar draft', date: null }}
        store={env.store} state={state} feedback={env.feedback} drafts={env.drafts} now={fixedNow} reviewHost={{ example, openItem }} />
    </WorkReviewContext.Provider>;
  }
  return { ...render(<Mounted />), host, close, openItem, consumed };
}

it('requires the explicit Create button and opens only a confirmed linked card, preserving the toolbar draft', async () => {
  const env = await setup({ items: [], features });
  const { openItem, consumed, close, host } = capture(env);
  const title = screen.getByRole('textbox', { name: 'Title' }) as HTMLInputElement;
  expect(title.value).toBe('Review design request');
  const details = screen.getByText(project.name).closest('details')!;
  expect(details.open).toBe(false);
  expect(details.querySelector('summary')!.textContent).not.toContain(request.entityId);
  expect(Array.from(details.querySelectorAll('dd'), node => node.textContent)).toEqual([request.entityId, request.sourceRevision]);
  expect(details.textContent).not.toContain(resolution.latestTitle);
  fireEvent.change(title, { target: { value: 'Review checkout on Friday' } });
  fireEvent.keyDown(title, { key: 'Enter' });
  fireEvent.keyDown(title, { key: 'Enter', shiftKey: true });
  fireEvent.submit(title.form!);
  expect(host.resolve).not.toHaveBeenCalled();
  expect(writes(env.calls)).toEqual([]);
  const confirm = screen.getByRole('button', { name: 'Create in Work' });
  fireEvent.click(confirm);
  fireEvent.click(confirm);
  await waitFor(() => expect(close).toHaveBeenCalledTimes(1));
  const [saved] = env.fixture.control.stored();
  expect(saved).toMatchObject({ title: 'Review checkout on Friday', status: 'inbox', dates: [],
    references: [{ kind: 'hq', target: request, label: request.title }] });
  expect(writes(env.calls).map(call => call.method)).toEqual(['create']);
  expect(writes(env.calls)[0]!.args[1]).not.toBe(request.entityId);
  expect(saved!.references[0]!.id).not.toBe(request.entityId);
  expect(JSON.stringify(writes(env.calls))).not.toContain('Private annotation');
  expect(openItem).toHaveBeenCalledExactlyOnceWith(saved!.id);
  expect(consumed).not.toHaveBeenCalled();
});

it('finds existing links by project and request across revisions, and keeps unrelated cards separate', async () => {
  const env = await setup({ features, items: [
    item('first', 'Also a review', 'next', 1, { references: [{ ...link, target: { ...request, projectId: 'project-b' } }] }),
    item('second', 'Linked review', 'done', 2, { references: [{ ...link, target: { ...request, sourceRevision: 'older' } }] }),
  ] });
  const { openItem } = capture(env);
  expect(screen.queryByText('Create in Work')).toBeNull();
  expect(screen.queryByText(/Also a review/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open Linked review' }));
  expect(openItem).toHaveBeenCalledExactlyOnceWith('second');
  expect(writes(env.calls)).toEqual([]);
});

it('blocks example, wrong-project and unsupported Planners, and never converts linked captures to offline drafts', async () => {
  const env = await setup({ features: [] });
  const example = capture(env, {}, true);
  expect(screen.getByText(/Example cards stay separate/)).toBeTruthy();
  example.unmount();
  const other = capture(env, { project: { ...project, id: 'other' } });
  expect(screen.getByText(/Reopen the request in its Design project/)).toBeTruthy();
  expect(screen.queryByText('Create in Work')).toBeNull();
  other.unmount();
  const { close, unmount } = capture(env);
  expect(screen.getByText('This Planner cannot save HQ links.')).toBeTruthy();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(close).toHaveBeenCalledTimes(1);
  unmount();
  const live = await setup({ features });
  live.faults.next('unavailable');
  capture(live);
  fireEvent.click(screen.getByText('Create in Work'));
  await screen.findByText(/Reconnect to Planner/);
  expect(screen.queryByText('Keep as HQ draft')).toBeNull();
  expect(live.drafts.getState().drafts).toEqual([]);
  expect(writes(live.calls)).toHaveLength(1);
  expect(writes(env.calls)).toEqual([]);
  expect(env.drafts.getState().drafts).toEqual([]);
});

it('checks for a newly linked card at confirmation, even before the next Work poll', async () => {
  const env = await setup({ items: [], features });
  const { openItem } = capture(env);
  await env.device.create({ title: 'Another review', references: [link] }, env.otherRid());
  fireEvent.click(screen.getByText('Create in Work'));
  await screen.findByText(/A card already links to this request/);
  expect(openItem).not.toHaveBeenCalled();
  expect(writes(env.calls)).toEqual([]);
});

it('rechecks the saved revision and abandons a pending check if the view has closed', async () => {
  const env = await setup({ items: [], features });
  const first = capture(env, { resolve: async () => ({ ...resolution, latestRevision: 'changed' }) });
  fireEvent.click(screen.getByText('Create in Work'));
  await screen.findByText(/saved request changed/);
  first.unmount();
  const pending = capture(env);
  await act(async () => {
    fireEvent.click(screen.getByText('Create in Work'));
    pending.unmount();
  });
  expect(writes(env.calls)).toEqual([]);
});

it('keeps a lost reply unconfirmed and blocks a second create even on remount', async () => {
  const env = await setup({ items: [], features });
  env.faults.next('lose-response');
  const first = capture(env);
  fireEvent.click(screen.getByText('Create in Work'));
  await waitFor(() => expect(first.close).toHaveBeenCalledTimes(1));
  expect(first.openItem).not.toHaveBeenCalled();
  expect(env.store.getState().unconfirmed).toHaveLength(1);
  first.unmount();
  capture(env);
  expect(screen.getByText(/save is pending or unconfirmed/)).toBeTruthy();
  expect(screen.queryByText('Create in Work')).toBeNull();
  expect(writes(env.calls)).toHaveLength(1);
});

it('offers the original reference only in its Design project and never reveals the resolved private title', async () => {
  const env = await setup({ features });
  const onOpen = vi.fn();
  const list = (id: string) => <WorkReviewContext.Provider value={{
    project: { ...project, id }, close: vi.fn(), resolve: async () => resolution, snapshot: env.device.snapshot,
  }}>
    <WorkLinks entries={[{ envelope: request, resolution }]} projectId="hq-local" now={fixedNow().getTime()}
      onOpen={onOpen} onUpdateSnapshot={vi.fn()} />
  </WorkReviewContext.Provider>;
  const view = render(list('other'));
  expect(screen.queryByRole('button', { name: /Open/ })).toBeNull();
  view.rerender(list(project.id));
  expect(screen.queryByText(/Private annotation/)).toBeNull();
  expect(screen.queryByText('Update snapshot')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open Design request' }));
  expect(onOpen).toHaveBeenCalledExactlyOnceWith(request);
  expect(writes(env.calls)).toEqual([]);
});
