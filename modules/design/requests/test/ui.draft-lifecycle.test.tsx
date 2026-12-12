// @vitest-environment happy-dom
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { RequestsSection, type RequestsSectionProps } from '../../app/sections/requests/View.tsx';
import { RequestsWorkbench, type WorkbenchPorts } from '../../app/sections/requests/Workbench.tsx';
import type { RequestsEnvironment } from '../../app/sections/requests/env.ts';
import type { DraftDocumentPort } from '../src/contract.ts';
import { linkOf } from '../src/draft.ts';
import { CompareSlotFake } from '../ui/RequestsView.tsx';
import { candidate, draftKeyOf, env, readyDraft } from './fixtures.ts';

afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

function closePrevented() {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

async function editor(sessionOnly = false, handoff?: RequestsSectionProps['handoff'], e = env()) {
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
    const view = await act(async () => render(<ToastStoreProvider store={notices}>
      <RequestsWorkbench mode="requests" ports={ports} compareSlot={CompareSlotFake}>
        {current => <RequestsSection env={requests} session={current} {...(handoff ? { handoff } : {})} />}
      </RequestsWorkbench>
    </ToastStoreProvider>));
    const field = view.queryByRole('textbox', { name: 'What should change' })
      ?? await view.findByRole('textbox', { name: 'What should change' });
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

test('a later edit after a lost reply is a choice, never a successful acknowledgement or a retry', async () => {
  const { e, session, type, view, mount, stored } = await editor();
  e.storage.crashAt({ op: 'write', stage: 'ack' });
  type('Unacknowledged local edit');
  view.unmount();
  await session.flushPending();
  e.storage.restart();
  const other = await e.open(session.state.requestId);
  other.edit({ type: 'set-intent', intent: 'Stored after the lost reply' });
  await other.flushPending();
  const save = vi.spyOn(e.store, 'saveDraft');
  const again = await mount();
  fireEvent.click(again.view.getByRole('button', { name: 'Reconcile' }));
  fireEvent.click(await again.view.findByRole('button', { name: 'Review saved version' }));
  const dialog = again.view.getByRole('dialog');
  expect(dialog.textContent).toContain('original save is still unconfirmed');
  expect(dialog.textContent).toContain('Unacknowledged local edit');
  expect(dialog.textContent).toContain('Stored after the lost reply');
  expect(session.state.unknown).toBe(true);
  expect(closePrevented()).toBe(true);
  await act(async () => {
    fireEvent.click(again.view.getByRole('button', { name: 'Discard my edits and use saved version' }));
    await session.flushPending();
  });
  expect(closePrevented()).toBe(false);
  expect(session.state.savedAt).toBeNull();
  expect(stored()).toEqual(session.draftBytes());
  expect(save).not.toHaveBeenCalled();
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
  expect(view.queryByRole('button', { name: 'Copy local draft' })).toBeNull();
  fireEvent.click(view.getByRole('button', { name: 'Select local draft' }));
  const selected = view.getByRole('textbox', { name: 'Full local draft' }) as HTMLTextAreaElement;
  expect(document.activeElement).toBe(selected);
  expect(selected.value.slice(selected.selectionStart, selected.selectionEnd)).toBe(new TextDecoder().decode(session.draftBytes()!));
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

test('Quit can recover edits to the continuation replaced by Revise and then frozen by another editor', async () => {
  const { e, session, view } = await editor();
  await act(async () => { await session.freeze(); });
  const other = await e.open(session.state.requestId);
  fireEvent.change(view.getByRole('textbox', { name: 'What should change' }), { target: { value: 'Only in the first continuation' } });
  const local = session.draftBytes();
  const event = await other.review(candidate(linkOf(other.state.packets[0]!)), 'revise');
  const second = await other.freeze();
  expect(second?.lineage.draft.draftId).toBe(event!.revisionDraftId);
  const write = vi.spyOn(e.storage, 'writeDocument');
  await act(async () => { await session.flushPending(); });
  expect(closePrevented()).toBe(true);
  fireEvent.click(view.getByRole('button', { name: 'Reconcile' }));
  fireEvent.click(await view.findByRole('button', { name: 'Review saved version' }));
  expect(view.getByRole('dialog').textContent).toContain('Only in the first continuation');
  expect(session.draftBytes()).toEqual(local);
  expect(closePrevented()).toBe(true);
  await act(async () => {
    fireEvent.click(view.getByRole('button', { name: 'Discard my edits and use saved version' }));
    await session.flushPending();
  });
  expect(closePrevented()).toBe(false);
  expect(session.draftBytes()).toEqual(other.draftBytes());
  expect(write).not.toHaveBeenCalled();
  expect(e.dispatch.calls).toEqual([]);
});

test.each([
  { role: 'freezer', priorRevision: false, race: 'normal' },
  { role: 'reviser', priorRevision: false, race: 'normal' },
  { role: 'freezer', priorRevision: true, race: 'normal' },
  { role: 'reviser', priorRevision: true, race: 'normal' },
  { role: 'reviser', priorRevision: true, race: 'lost receipt' },
  { role: 'freezer', priorRevision: true, race: 'later edit' },
])('Quit stays guarded for the $role after Freeze and Revise ($race, prior revision $priorRevision)', async ({ role, priorRevision, race }) => {
  const e = env();
  // This single request starts at document revision one on create.
  let revision = 1;
  const winningRevision = priorRevision ? 6 : 5;
  let arrive!: () => void, release!: () => void;
  const arrived = new Promise<void>(resolve => { arrive = resolve; });
  const released = new Promise<void>(resolve => { release = resolve; });
  let laterSave: Promise<void> | undefined;
  const draftDocuments: DraftDocumentPort = {
    async read(key) {
      const bytes = e.storage.peek('workspace', key);
      return bytes && { bytes, revision };
    },
    async write(key, bytes, expected) {
      if (race === 'later edit' && expected === winningRevision) {
        arrive();
        await released;
      }
      if (expected !== revision) throw Object.assign(new Error('Stale draft'), { kind: 'conflict' });
      await e.storage.writeDocument('workspace', key, bytes);
      revision++;
      if (race === 'lost receipt' && revision === winningRevision) throw new Error('Lost reply after commit');
      return revision;
    },
  };
  Object.assign(e.storage, { draftDocuments });
  const copy = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
  const call = vi.fn(async () => { throw new Error('No handoff during draft recovery'); });
  const { session, view, mount, stored, type } = await editor(false, {
    name: 'Fixture', content: vi.fn(), port: { copy, call },
  }, e);
  await act(async () => {
    const first = (await session.freeze())!;
    if (priorRevision) expect(await session.review(candidate(linkOf(first)), 'revise')).toBeTruthy();
    session.edit({ type: 'set-intent', intent: 'Shared continuation edit' });
    await session.flush();
  });
  const other = (await e.restart(session.state.requestId)).session;
  const freezer = role === 'freezer' ? session : other;
  const reviser = role === 'reviser' ? session : other;
  const create = e.storage.createDocument.bind(e.storage);
  vi.spyOn(e.storage, 'createDocument').mockImplementationOnce(async (ns, key, bytes) => {
    await reviser.review(candidate(linkOf(reviser.state.packets[0]!)), 'revise');
    if (race === 'later edit') {
      reviser.edit({ type: 'set-intent', intent: 'Later text from the reviser' });
      laterSave = reviser.flushPending();
      await Promise.race([arrived, laterSave]);
      expect(reviser.state.save).toBe('saving');
    }
    return create(ns, key, bytes);
  });
  await act(async () => { await freezer.freeze(); });
  expect(freezer.state.packets).toHaveLength(2);
  let winner = stored()!;
  expect(revision).toBe(winningRevision);
  if (race === 'lost receipt') {
    expect(reviser.state.unknown).toBe(true);
    expect(reviser.draftBytes()).toEqual(winner);
  } else if (role === 'reviser') {
    type('Unsaved edit made by the winning reviser');
    expect(closePrevented()).toBe(true);
    await act(async () => { await session.flushPending(); });
    expect(session.state.unknown).toBe(true);
    expect(session.state.draft?.intent).toBe('Unsaved edit made by the winning reviser');
  }
  const local = new TextDecoder().decode(session.draftBytes()!);
  if (race !== 'lost receipt') expect(session.draftBytes()).not.toEqual(winner);
  expect(closePrevented()).toBe(true);
  view.unmount();
  const again = await mount();
  const review = async () => {
    await act(async () => {
      fireEvent.click(again.view.getByRole('button', { name: 'Reconcile' }));
    });
    const reviewButton = again.view.queryByRole('button', { name: 'Review saved version' })
      ?? await again.view.findByRole('button', { name: 'Review saved version' });
    fireEvent.click(reviewButton);
  };
  const discard = async () => act(async () => {
    fireEvent.click(again.view.getByRole('button', { name: 'Discard my edits and use saved version' }));
    await session.flushPending();
  });
  await review();
  expect(again.view.getByRole('dialog').textContent).toContain('This request will remain read-only');
  fireEvent.click(again.view.getByRole('button', { name: 'Copy local draft' }));
  await again.view.findByText(/Local draft copied/u);
  expect(copy.mock.calls).toEqual([[local]]);
  expect(closePrevented()).toBe(true);
  if (race === 'later edit') {
    // A real conditional save that began before Freeze now completes.
    release();
    await laterSave;
    expect(revision).toBe(winningRevision + 1);
    expect(stored()).not.toEqual(winner);
    winner = reviser.draftBytes()!;
    expect(stored()).toEqual(winner);
  } else {
    // Inspection matches, but the final read reports identical bytes at a later revision.
    const read = draftDocuments.read;
    vi.spyOn(draftDocuments, 'read').mockImplementationOnce(read)
      .mockResolvedValueOnce({ bytes: winner, revision: revision + 1 });
  }
  await discard();
  expect(session.state.draftRecovery).toBeNull();
  expect(new TextDecoder().decode(session.draftBytes()!)).toBe(local);
  expect(closePrevented()).toBe(true);
  await review();
  if (race === 'later edit') expect(session.state.draftRecovery?.saved.intent).toBe('Later text from the reviser');
  await discard();
  expect(closePrevented()).toBe(false);
  expect(session.draftBytes()).toEqual(winner);
  expect(stored()).toEqual(winner);
  again.view.unmount();
  const reopened = await mount();
  expect(reopened.view.getByText('Opened read-only')).toBeTruthy();
  expect((reopened.field as HTMLTextAreaElement).disabled).toBe(true);
  expect(closePrevented()).toBe(false);
  expect(revision).toBe(winningRevision + (race === 'later edit' ? 1 : 0));
  expect(call).not.toHaveBeenCalled();
  expect(e.dispatch.calls).toEqual([]);
});

test('a competing freeze keeps Quit guarded through remount, copying and a stale review until a fresh discard', async () => {
  const writeText = vi.fn<(text: string) => Promise<void>>().mockRejectedValueOnce(new Error('Clipboard unavailable')).mockResolvedValueOnce(undefined);
  const call = vi.fn(async () => { throw new Error('No handoff during draft recovery'); });
  const { e, session, type, view, mount, notices } = await editor(false, {
    name: 'Fixture', content: vi.fn(), port: { copy: writeText, call },
  });
  const other = await e.open(session.state.requestId);
  type('Private text before another freeze');
  act(() => {
    session.edit({ type: 'ask', clarificationId: 'which-version' as never, question: 'Which layout?' });
  });
  const local = new TextDecoder().decode(session.draftBytes()!);
  await other.freeze();
  view.unmount();
  await session.flushPending();
  expect(closePrevented()).toBe(true);
  const again = await mount();
  fireEvent.click(again.view.getByRole('button', { name: 'Reconcile' }));
  fireEvent.click(await again.view.findByRole('button', { name: 'Review saved version' }));
  const dialog = again.view.getByRole('dialog');
  expect(dialog.textContent).toContain('Which layout?');
  expect(dialog.textContent).toContain('fixture-project');
  expect(dialog.textContent).toContain('rev-v-a1');
  expect(dialog.textContent).toContain('continuation');
  const field = again.view.getByRole('textbox', { name: 'Full local draft' }) as HTMLTextAreaElement;
  expect(field.readOnly).toBe(true);
  expect(field.value).toBe(local);
  expect((again.view.getByRole('textbox', { name: 'Full saved draft' }) as HTMLTextAreaElement).value)
    .toBe(new TextDecoder().decode(other.draftBytes()!));
  const copy = again.view.getByRole('button', { name: 'Copy local draft' });
  fireEvent.click(copy);
  expect(await again.view.findByText(/copy it manually/u)).toBeTruthy();
  expect(closePrevented()).toBe(true);
  fireEvent.click(copy);
  expect(await again.view.findByText(/Local draft copied/u)).toBeTruthy();
  expect(writeText.mock.calls).toEqual([[local], [local]]);
  expect(call).not.toHaveBeenCalled();
  expect(closePrevented()).toBe(true);
  again.view.unmount();
  expect(closePrevented()).toBe(true);
  const returned = await mount();
  expect(returned.view.queryByRole('dialog')).toBeNull();
  fireEvent.click(returned.view.getByRole('button', { name: 'Review saved version' }));
  other.edit({ type: 'set-intent', intent: 'Changed during review' });
  await other.flushPending();
  const discard = async () => act(async () => {
    fireEvent.click(returned.view.getByRole('button', { name: 'Discard my edits and use saved version' }));
    await session.flushPending();
  });
  await discard();
  expect(closePrevented()).toBe(true);
  expect(returned.view.queryByRole('dialog')).toBeNull();
  expect(new TextDecoder().decode(session.draftBytes()!)).toBe(local);
  const save = vi.spyOn(e.store, 'saveDraft');
  fireEvent.click(returned.view.getByRole('button', { name: 'Reconcile' }));
  fireEvent.click(await returned.view.findByRole('button', { name: 'Review saved version' }));
  expect(returned.view.getByRole('dialog').textContent).toContain('Changed during review');
  await discard();
  expect(closePrevented()).toBe(false);
  expect(session.draftBytes()).toEqual(other.draftBytes());
  expect(save).not.toHaveBeenCalled();
  expect(JSON.stringify(notices.getSnapshot())).not.toContain('Private text');
  expect(e.dispatch.calls).toEqual([]);
});
