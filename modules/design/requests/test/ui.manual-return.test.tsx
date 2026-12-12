// @vitest-environment happy-dom
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { act, cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import type { RequestSession } from '../src/session.ts';
import { ManualReturn } from '../ui/ManualReturn.tsx';
import { CompareSlotFake, RequestsView } from '../ui/RequestsView.tsx';
import { env, frozenWithDestination, readyDraft, source } from './fixtures.ts';

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

function openForm(session: RequestSession, ...others: RequestSession[]) {
  const store = createToastStore();
  const recorded = vi.fn();
  const form = (sessions: RequestSession[], preferred = session) => <ToastStoreProvider store={store}>
    <ManualReturn targets={sessions.map((item) => ({ id: item.state.requestId, session: item }))}
      preferredId={preferred.state.requestId} onRecorded={recorded} />
  </ToastStoreProvider>;
  const view = render(form([session, ...others]));
  const trigger = view.getByRole('button', { name: 'Record a manual return' });
  fireEvent.click(trigger);
  const body = view.getByRole('form', { name: 'Manual return' });
  const text = within(body).getByRole('textbox', { name: /What came back/u }) as HTMLTextAreaElement;
  const note = within(body).getByRole('textbox', { name: /Artifact note/u }) as HTMLInputElement;
  return {
    body, trigger, text, note, store, recorded,
    choose: (name: RegExp) => fireEvent.click(within(body).getByRole('radio', { name })),
    change: (value: string) => fireEvent.change(text, { target: { value } }),
    replace: (sessions: RequestSession[], preferred?: RequestSession) => view.rerender(form(sessions, preferred)),
  };
}

test('multiple revisions require a choice and one submission answers the exact earlier packet', async () => {
  const { session, packet, e } = await frozenWithDestination();
  session.edit({ type: 'set-title', title: 'Change the footer' });
  session.edit({ type: 'set-intent', intent: 'Give the footer more space.' });
  const latest = (await session.freeze())!;
  const { body, choose, text, note, change, recorded, trigger, store } = openForm(session);
  const ui = within(body);
  expect(ui.getAllByRole('radio', { checked: false })).toHaveLength(2);
  expect(body.textContent).toContain('Reduce the gap above the second heading.');
  expect(body.textContent).toContain('Version v-a1');
  expect(body.textContent).toContain('1 mark');
  expect(body.querySelector('time')?.getAttribute('datetime')).toBe(latest.frozenAt);
  expect(body.textContent).not.toContain(packet.packetId);
  expect(body.textContent).not.toContain(packet.authoringDigest);
  expect(text.disabled).toBe(true);
  const blocked = ui.getByRole('button', { name: 'Save return' });
  expect(blocked.getAttribute('aria-disabled')).toBe('true');
  expect(blocked.getAttribute('aria-describedby')).toBe(ui.getByRole('status').id);
  const report = vi.spyOn(session, 'reportReturn');
  fireEvent.submit(body);
  expect(report).not.toHaveBeenCalled();

  choose(/Tighten home heading · Packet #1/u);
  change('  Spacing resolved.\n\nCheck the footer.  ');
  fireEvent.change(note, { target: { value: '  Screenshot  ' } });
  await act(async () => {
    fireEvent.submit(body);
    fireEvent.submit(body);
    await session.flush();
  });
  expect(report).toHaveBeenCalledTimes(1);
  expect(session.state.candidates).toMatchObject([{
    packet: { packetId: packet.packetId, authoringDigest: packet.authoringDigest },
    claims: [{ text: 'Spacing resolved.' }, { text: 'Check the footer.' }],
    evidence: [{ kind: 'note', label: 'Screenshot' }], provenance: { origin: 'owner-reported' },
  }]);
  expect(recorded).toHaveBeenCalledTimes(1);
  expect(recorded).toHaveBeenCalledWith({ id: session.state.requestId, session });
  expect(store.getSnapshot()[0]?.description).toContain('“Tighten home heading” · Packet #1');
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(trigger);
  expect(session.handoffView(latest.packetId, latest.frozenAt)?.canSend).toBe(true);
  expect(e.connector.sends).toHaveLength(0);
});

test('selection changes keep separate text, and a replacement session with identical IDs cannot inherit it', async () => {
  const { session, e } = await frozenWithDestination();
  const other = (await readyDraft(e)).session;
  other.edit({ type: 'set-title', title: 'Edit the menu' });
  await other.freeze();
  const { text, note, choose, change, replace, body } = openForm(session, other);
  choose(/Tighten home heading/u);
  change('Only for home.');
  fireEvent.change(note, { target: { value: 'Home screenshot' } });
  replace([other, session], other);
  expect(text.value).toBe('Only for home.');
  choose(/Edit the menu/u);
  expect([text.value, note.value]).toEqual(['', '']);
  change('Only for the menu.');
  choose(/Tighten home heading/u);
  expect([text.value, note.value]).toEqual(['Only for home.', 'Home screenshot']);
  const replacement = (await frozenWithDestination()).session;
  expect(replacement.state.requestId).toBe(session.state.requestId);
  replace([replacement]);
  expect(text.disabled).toBe(true);
  expect(text.value).toBe('');
  expect(body.textContent).toContain('no longer available');
  fireEvent.submit(body);
  choose(/Tighten home heading/u);
  expect([text.value, note.value]).toEqual(['', '']);
  expect(replacement.state.candidates).toHaveLength(0);
  expect(other.state.candidates).toHaveLength(0);
});

test('a new freeze while typing requires an explicit choice and keeps the original text with its packet', async () => {
  const { session } = await frozenWithDestination();
  const { body, choose, text, change } = openForm(session);
  change('For the original.');
  await act(async () => {
    session.edit({ type: 'set-title', title: 'New heading' });
    await session.freeze();
  });
  expect(text.disabled).toBe(true);
  expect(body.textContent).toContain('Another packet is available');
  expect(within(body).queryByRole('radio', { checked: true })).toBeNull();
  choose(/Packet #2/u);
  expect(text.value).toBe('');
  choose(/Packet #1/u);
  expect(text.value).toBe('For the original.');
  expect(session.state.candidates).toHaveLength(0);
});

test('a pending save cannot edit, retarget or close the form for a replacement session', async () => {
  const { session } = await frozenWithDestination();
  const replacement = (await frozenWithDestination()).session;
  const { body, trigger, text, change, replace, recorded } = openForm(session);
  change('Original session only.');
  fireEvent.submit(body);
  expect(text.disabled).toBe(true);
  expect(body.getAttribute('aria-busy')).toBe('true');
  replace([replacement]);
  await act(async () => { await session.flush(); });
  expect(session.state.candidates).toHaveLength(1);
  expect(replacement.state.candidates).toHaveLength(0);
  expect(recorded).not.toHaveBeenCalled();
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  expect(text.value).toBe('');
});

test('an unknown write retains text and reconciliation prevents a duplicate without blocking different feedback', async () => {
  const { e, session } = await frozenWithDestination();
  const { body, text, change, recorded } = openForm(session);
  change('Done.');
  e.storage.crashAt({ op: 'create', stage: 'ack' });
  const report = vi.spyOn(session, 'reportReturn');
  await act(async () => { fireEvent.submit(body); await session.flush(); });
  expect(session.state.unknown).toBe(true);
  expect(text.value).toBe('Done.');
  expect(text.disabled).toBe(true);
  expect(recorded).not.toHaveBeenCalled();
  e.storage.restart();
  await act(async () => {
    fireEvent.click(within(body).getByRole('button', { name: 'Reconcile' }));
    await session.flush();
  });
  expect(body.textContent).toContain('already saved for this packet');
  fireEvent.submit(body);
  expect(report).toHaveBeenCalledTimes(1);
  change('A follow-up.');
  await act(async () => { fireEvent.submit(body); await session.flush(); });
  expect(session.state.candidates.map((item) => item.claims[0]?.text)).toEqual(['Done.', 'A follow-up.']);
  expect(recorded).toHaveBeenCalledTimes(1);
});

test('review identifies the frozen scope, keeps version IDs compact and explains why only the current packet can be revised', async () => {
  const e = env();
  const version = `capture-${'a'.repeat(64)}`;
  const request = await e.store.createRequest({ title: 'Original request', sources: [source(version)] });
  const session = await e.open(request.requestId);
  session.edit({ type: 'set-intent', intent: 'Fix the spacing.' });
  const packet = (await session.freeze())!;
  const candidate = (await session.reportReturn({ packetId: packet.packetId, claims: ['Fixed.'] }))!;
  session.edit({ type: 'set-title', title: 'Later title' });
  await session.freeze();
  const renderRequest = (sourceLabel?: (id: string) => string | null) => <RequestsView session={session} candidate={candidate}
    CompareSlot={CompareSlotFake} newId={() => 'unused'} sourceLabel={sourceLabel} />;
  const view = render(renderRequest());
  const review = view.getByRole('region', { name: 'Review returned candidate' });
  expect(review.textContent).toContain('Original request · Packet #1');
  expect(review.textContent).not.toContain('Later title');
  expect(review.textContent).not.toContain(version);
  expect(within(review).getByRole('button', { name: 'Revise' }).getAttribute('aria-disabled')).toBe('true');
  expect(within(review).getByRole('button', { name: 'Accept' }).getAttribute('aria-disabled')).toBeNull();
  view.rerender(renderRequest((id) => id === version ? 'Home · v2' : null));
  expect(review.textContent).toContain('Home · v2');
});
