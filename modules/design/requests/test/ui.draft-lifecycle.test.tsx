// @vitest-environment happy-dom
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { RequestsSection } from '../../app/sections/requests/View.tsx';
import { RequestsWorkbench, type WorkbenchPorts } from '../../app/sections/requests/Workbench.tsx';
import type { RequestsEnvironment } from '../../app/sections/requests/env.ts';
import { CompareSlotFake } from '../ui/RequestsView.tsx';
import { draftKeyOf, env, readyDraft } from './fixtures.ts';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

function closePrevented() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

async function editor(sessionOnly = false) {
  const e = env();
  const { session, requestId } = await readyDraft(e);
  const requests: RequestsEnvironment = {
    store: e.store, clock: e.clock, compareSlot: CompareSlotFake,
    newId: kind => e.ids.next(kind), open: vi.fn(), create: vi.fn(),
  };
  const ports: WorkbenchPorts = {
    sessionOnly, projectId: session.state.draft!.sources[0]!.projectId,
    loadRequests: async () => [session], loadVersions: async () => [], createRequest: vi.fn(),
    readSelected: () => requestId, writeSelected: vi.fn(), openProjects: vi.fn(), openRequests: vi.fn(), openRuns: vi.fn(),
  };
  const notices = createToastStore();
  const mount = async () => {
    const view = render(<ToastStoreProvider store={notices}>
      <RequestsWorkbench mode="requests" ports={ports} compareSlot={CompareSlotFake}>
        {current => <RequestsSection env={requests} session={current} />}
      </RequestsWorkbench>
    </ToastStoreProvider>);
    const field = await view.findByRole('textbox', { name: 'What should change' });
    return { view, field, type: (value: string) => fireEvent.change(field, { target: { value } }) };
  };
  return { e, session, notices, mount, stored: () => e.storage.peek('workspace', draftKeyOf(requestId)), ...await mount() };
}

test('closing inside the debounce vetoes synchronously, flushes once and permits a later close', async () => {
  const { e, session, type, notices, stored } = await editor();
  const save = vi.spyOn(e.store, 'saveDraft');
  expect(closePrevented()).toBe(false);
  type('Private edit during the debounce');
  e.scheduler.advance(399);
  expect(closePrevented()).toBe(true);
  expect(closePrevented()).toBe(true);
  expect(e.scheduler.pending).toBe(0);
  await act(async () => { await session.flushPending(); });
  expect(save).toHaveBeenCalledTimes(1);
  expect(stored()).toEqual(session.draftBytes());
  expect(closePrevented()).toBe(false);
  expect(JSON.stringify(notices.getSnapshot())).not.toContain('Private edit');
  expect(e.dispatch.calls).toEqual([]);
});

test('a slow save stays guarded beyond the timeout and a project remount with identical IDs', async () => {
  const original = await editor();
  const write = original.e.store.saveDraft.bind(original.e.store);
  let release!: () => void;
  const pending = new Promise<void>(resolve => { release = resolve; });
  const save = vi.spyOn(original.e.store, 'saveDraft').mockImplementation(async draft => {
    await pending;
    return write(draft);
  });
  original.type('Only in the original workspace');
  vi.useFakeTimers();
  original.view.unmount();
  expect(original.e.scheduler.pending).toBe(0);
  await vi.advanceTimersByTimeAsync(4_000);
  expect(save).toHaveBeenCalledTimes(1);
  expect(original.notices.getSnapshot().some(item => item.tone === 'unknown')).toBe(true);
  vi.useRealTimers();
  const next = await editor(true);
  expect(next.session.state.requestId).toBe(original.session.state.requestId);
  const sample = next.stored();
  next.type('Only in the sample');
  expect(closePrevented()).toBe(true);
  release();
  await original.session.flushPending();
  expect(save).toHaveBeenCalledTimes(1);
  expect(original.stored()).toEqual(original.session.draftBytes());
  expect(closePrevented()).toBe(false);
  expect(next.stored()).toEqual(sample);
  expect(next.notices.getSnapshot()).toHaveLength(0);
});

test('a lost save reply stays guarded off screen and is reconciled without writing again', async () => {
  const { e, session, type, view, mount, stored } = await editor();
  const save = vi.spyOn(e.store, 'saveDraft');
  e.storage.crashAt({ op: 'write', stage: 'ack' });
  type('Recover this exact edit');
  view.unmount();
  await session.flushPending();
  expect(session.state.unknown).toBe(true);
  expect(closePrevented()).toBe(true);
  e.storage.restart();
  const again = await mount();
  expect((again.field as HTMLTextAreaElement).value).toBe('Recover this exact edit');
  expect(again.view.queryByRole('button', { name: 'Retry save' })).toBeNull();
  await act(async () => {
    fireEvent.click(again.view.getByRole('button', { name: 'Reconcile' }));
    await session.flushPending();
  });
  expect(closePrevented()).toBe(false);
  expect(stored()).toEqual(session.draftBytes());
  expect(save).toHaveBeenCalledTimes(1);
});

test('reviewing a conflict keeps local edits until the saved version is explicitly chosen', async () => {
  const { e, session, type, view, field } = await editor();
  const other = await e.open(session.state.requestId);
  other.edit({ type: 'set-intent', intent: 'Competing text' });
  await other.flush();
  const save = vi.spyOn(e.store, 'saveDraft');
  type('Keep until confirmed');
  await act(async () => { await session.flushPending(); });
  fireEvent.click(view.getByRole('button', { name: 'Reconcile' }));
  const review = await view.findByRole('button', { name: 'Review saved version' });
  fireEvent.click(review);
  expect(view.getByRole('dialog').textContent).toContain('Competing text');
  fireEvent.click(view.getByRole('button', { name: 'Keep my edits' }));
  expect((field as HTMLTextAreaElement).value).toBe('Keep until confirmed');
  expect(closePrevented()).toBe(true);
  fireEvent.click(review);
  await act(async () => {
    fireEvent.click(view.getByRole('button', { name: 'Discard my edits and use saved version' }));
    await session.flushPending();
  });
  expect((field as HTMLTextAreaElement).value).toBe('Competing text');
  expect(closePrevented()).toBe(false);
  expect(save).not.toHaveBeenCalled();
});
