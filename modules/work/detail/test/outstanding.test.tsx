import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ReferenceEnvelope } from '@hq/contracts';
import { createWorkStore, HQ_REFERENCES_FEATURE, PlannerPortError, REPLAY_FEATURE, useWorkState } from '../../core';
import { fixtureTransport } from '../../live/test/support';
import { createPlannerLive } from '../../live';
import { boardItems, clock, counter, fixedNow, recording, setup as boardSetup, writes } from '../../board/test/fixtures';
import { Host } from '../../board/test/host';
import { SyncBanners } from '../../board/SyncStatus';
import { CardDetail } from '../CardDetail';

// Writes that are still outstanding (sending, queued on this device, or with a lost reply) while the person keeps
// typing and other devices keep writing. Text must never be dropped, sent twice or put over a change nobody saw.

afterEach(cleanup);

const CARD = 'it-shed';
const settle = () => act(async () => { await new Promise((resolve) => setTimeout(resolve)); });

async function setup(options: Parameters<typeof boardSetup>[0] = {}) {
  const env = await boardSetup(options);
  const patch = env.device.patch;
  /** The Planner applies the next patch, but its reply waits for `release`. */
  const delayReply = () => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    vi.spyOn(env.device, 'patch').mockImplementationOnce(async (...args) => {
      const result = await patch(...args);
      await held;
      return result;
    });
    return async () => { release(); await settle(); };
  };
  const { container } = render(<Host store={env.store} feedback={env.feedback} detail={env.detail} initialOpen={CARD} />);
  const panel = container.querySelector<HTMLElement>('aside.work-detail')!;
  const notes = () => within(panel).getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement;
  return {
    ...env, delayReply, panel, notes,
    type: (value: string) => fireEvent.change(notes(), { target: { value } }),
    leave: () => act(async () => { fireEvent.blur(notes()); }),
    press: (name: string) => act(async () => { fireEvent.click(within(panel).getByRole('button', { name })); }),
    // Not awaited: a poll that sends queued changes also waits for their replies.
    poll: async () => { void env.store.poll(); await settle(); },
    goOffline: async () => { env.faults.readsUnavailable(true); await act(async () => { await env.store.poll(); }); },
    fromPhone: async (fields: Parameters<typeof patch>[2]) => {
      const current = env.fixture.control.stored().find((entry) => entry.id === CARD)!;
      await patch(CARD, current.revision, fields, env.otherRid());
    },
    stored: () => env.fixture.control.stored().find((entry) => entry.id === CARD)!,
    sent: () => writes(env.calls).map((call) => (call.args[2] as { notes?: string }).notes),
  };
}

describe('notes edited while an earlier save is outstanding', () => {
  it('a delayed queue reply never lets the next edit overwrite another device’s notes', async () => {
    const h = await setup({ offlineQueue: true });
    await h.goOffline();
    h.type('first');
    await h.leave();
    const release = h.delayReply();
    h.faults.readsUnavailable(false);
    await h.poll();
    expect(h.stored().notes).toBe('first');
    await h.fromPhone({ notes: 'phone' });
    await h.poll();
    expect(h.notes().value).toBe('first');
    h.type('second');
    await h.leave();
    await release();

    expect(h.stored().notes).toBe('phone');
    expect(h.notes().value).toBe('second');
    expect(within(h.panel).getByText('Changed elsewhere', { selector: '.hq-notice-title' })).toBeTruthy();
    await h.press('Keep mine');
    expect(h.stored().notes).toBe('second');
  });

  it('typing the original text back during a save puts the original text back', async () => {
    const h = await setup();
    const release = h.delayReply();
    h.type('mistake');
    await h.leave();
    h.type('Primer first.');
    await h.leave();
    await release();
    expect(h.stored().notes).toBe('Primer first.');
    expect(h.notes().value).toBe('Primer first.');
  });

  it('leaving the field again during a save does not send the same text twice', async () => {
    const h = await setup();
    const release = h.delayReply();
    h.type('Primer first. Two coats.');
    await h.leave();
    await h.leave();
    await release();
    expect(h.sent()).toEqual(['Primer first. Two coats.']);
  });

  it('text typed during a save is kept and sent after it', async () => {
    const h = await setup();
    const release = h.delayReply();
    h.type('one');
    await h.leave();
    h.type('one two');
    await release();
    expect(h.notes().value).toBe('one two');
    await h.leave();
    expect(h.sent()).toEqual(['one', 'one two']);
    expect(within(h.panel).queryByRole('alert')).toBeNull();
  });
});

/** Over the live adapter, so Check can look the lost request up. */
async function lost(fault: 'lose-response' | 'drop' = 'lose-response') {
  const env = await boardSetup({ features: [REPLAY_FEATURE] });
  const wire = fixtureTransport(env.fixture);
  const live = createPlannerLive(wire.transport);
  const rec = recording(live.port);
  const store = createWorkStore(rec.port, { now: clock(), newRequestId: counter('lost-req-'), recovery: live.recovery, offlineQueue: true });
  await store.load();
  render(<Host store={store} feedback={env.feedback} detail={env.detail} initialOpen={CARD} />);
  const panel = screen.getByRole('complementary', { name: /^Card · / });
  const notes = () => within(panel).getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement;
  wire.next('patch', fault);
  fireEvent.change(notes(), { target: { value: 'mine' } });
  await act(async () => { fireEvent.blur(notes()); });
  await settle();
  expect(store.getState().unconfirmed).toHaveLength(1);
  const stored = () => env.fixture.control.stored().find((entry) => entry.id === CARD)!;
  return {
    env, store, panel, notes, stored,
    type: (value: string) => fireEvent.change(notes(), { target: { value } }),
    leave: () => act(async () => { fireEvent.blur(notes()); }),
    check: async () => { await act(async () => { await store.reconcile(); }); await settle(); },
    fromPhone: async (text: string) => { await env.device.patch(CARD, stored().revision, { notes: text }, env.otherRid()); },
    sent: () => writes(rec.calls).map((entry) => (entry.args[2] as { notes?: string }).notes),
  };
}

describe('notes whose save reply was lost', () => {
  it('is not sent a second time before Check answers', async () => {
    const h = await lost();
    await h.leave();
    expect(h.sent()).toEqual(['mine']);
    await h.check();
    expect(h.sent()).toEqual(['mine']);
    expect(h.notes().value).toBe('mine');
    expect(h.store.typed.list()).toEqual([]);
  });

  it('text typed since is kept, and sent once Check has answered', async () => {
    const h = await lost();
    h.type('mine and more');
    await h.leave();
    expect(h.sent()).toEqual(['mine']);
    await h.check();
    expect(h.stored().notes).toBe('mine and more');
    expect(h.sent()).toEqual(['mine', 'mine and more']);
    expect(within(h.panel).queryByRole('alert')).toBeNull();
  });

  it('follows the Planner when another device changed the notes before Check', async () => {
    const h = await lost();
    await h.fromPhone('phone');
    await h.check();
    expect(h.stored().notes).toBe('phone');
    expect(h.notes().value).toBe('phone');
    expect(within(h.panel).queryByRole('alert')).toBeNull();
  });
});

describe('lists edited while an earlier save is outstanding', () => {
  const texts = (h: Awaited<ReturnType<typeof setup>>) => h.stored().next_steps.map((step) => step.text);
  const add = async (h: Awaited<ReturnType<typeof setup>>, text: string) => {
    const field = within(h.panel).getByRole('textbox', { name: /Add a step|New step/u });
    fireEvent.change(field, { target: { value: text } });
    await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }); fireEvent.submit(field); });
  };

  it('a second new step is not mistaken for a change elsewhere', async () => {
    const h = await setup();
    const release = h.delayReply();
    await add(h, 'Buy primer');
    await add(h, 'Buy brushes');
    await release();
    expect(texts(h)).toEqual(['Buy primer', 'Buy brushes']);
    expect(within(h.panel).queryByRole('alert')).toBeNull();
  });

  it('nor when both waited in the offline queue', async () => {
    const h = await setup({ offlineQueue: true });
    await h.goOffline();
    await add(h, 'Buy primer');
    await add(h, 'Buy brushes');
    h.faults.readsUnavailable(false);
    await h.poll();
    await act(async () => { await h.store.flushQueued(); });
    expect(texts(h)).toEqual(['Buy primer', 'Buy brushes']);
    expect(within(h.panel).queryByRole('alert')).toBeNull();
  });
});

describe('notes whose save never arrived', () => {
  it('stay in the field, unsent, after Stop tracking, and can be saved again', async () => {
    const h = await lost('drop');
    await h.check();
    expect(h.stored().notes).toBe('Primer first.');
    await act(async () => { h.store.dismissUnconfirmed(h.store.getState().unconfirmed[0]!.requestId); });
    await settle();
    expect(h.notes().value).toBe('mine');
    expect(h.sent()).toEqual(['mine']);
    await h.leave();
    expect(h.stored().notes).toBe('mine');
    expect(within(h.panel).queryByRole('alert')).toBeNull();
  });

  it('keep the text typed since on this device until the earlier save is settled', async () => {
    const h = await lost('drop');
    h.type('mine and more');
    await h.leave();
    expect(h.store.typed.list()).toMatchObject([{ text: 'mine and more', asked: 'mine and more' }]);
    await act(async () => { await h.store.poll(); await h.store.flushQueued(); });
    expect(h.sent()).toEqual(['mine']);
    // Nothing is left to apply: the lost text is not what the person wants any more.
    await h.check();
    await settle();
    expect(h.sent()).toEqual(['mine', 'mine and more']);
    expect(h.stored().notes).toBe('mine and more');
    expect(h.store.getState()).toMatchObject({ queued: [], unconfirmed: [] });
  });

  it('saves the text typed since once tracking of the earlier save stops', async () => {
    const h = await lost('drop');
    h.type('mine and more');
    await h.leave();
    await act(async () => { h.store.dismissUnconfirmed(h.store.getState().unconfirmed[0]!.requestId); });
    await settle();
    expect(h.stored().notes).toBe('mine and more');
    expect(within(h.panel).queryByRole('alert')).toBeNull();
  });
});

describe('Keep mine on the card', () => {
  it('sends the text typed after the notice appeared', async () => {
    const h = await setup();
    h.type('mine');
    await h.fromPhone({ notes: 'phone' });
    await h.leave();
    h.type('mine, longer');
    const release = h.delayReply();
    await h.press('Keep mine');
    h.type('mine, longer still');
    await release();
    expect(h.stored().notes).toBe('mine, longer');
    expect(h.notes().value).toBe('mine, longer still');
    await h.leave();
    expect(h.stored().notes).toBe('mine, longer still');
    expect(within(h.panel).queryByRole('alert')).toBeNull();
  });

  it('keeps the choice open for every field that changed elsewhere', async () => {
    const h = await setup();
    const title = within(h.panel).getByRole('textbox', { name: 'Card title' });
    h.type('mine');
    fireEvent.change(title, { target: { value: 'My shed' } });
    await h.fromPhone({ notes: 'phone', title: 'Phone shed' });
    await act(async () => { fireEvent.blur(title); });
    await h.leave();
    expect(within(h.panel).getByText(/The title and notes changed in the Planner/u)).toBeTruthy();
    await h.press('Keep mine');
    expect(h.stored()).toMatchObject({ notes: 'mine', title: 'My shed' });
  });
});

describe('a change made offline that the Planner cannot take', () => {
  const pick = async (h: Awaited<ReturnType<typeof setup>>, name: string) => {
    await h.press('Why: Need');
    await act(async () => { fireEvent.click(within(document.querySelector<HTMLElement>('[role="menu"]')!).getByRole('menuitemradio', { name })); });
  };
  async function conflicted() {
    const h = await setup({ offlineQueue: true });
    await h.goOffline();
    await pick(h, 'Want');
    await h.fromPhone({ motivation: 'exploring' });
    h.faults.readsUnavailable(false);
    await h.poll();
    expect(h.store.getState().queued).toMatchObject([{ state: 'conflict' }]);
    return h;
  }

  it('shows on the card, and Keep mine sends it', async () => {
    const h = await conflicted();
    const notice = within(h.panel).getByRole('alert');
    expect(notice.textContent).toContain('Changed in the Planner while offline');
    expect((within(notice).getByRole('textbox', { name: 'Your why' }) as HTMLTextAreaElement).value).toBe('want');
    await h.press('Keep mine');
    await settle();
    expect(h.stored().motivation).toBe('want');
    expect(h.store.getState().queued).toEqual([]);
    expect(within(h.panel).queryByText('Changed in the Planner while offline')).toBeNull();
  });

  it('does not hold back text typed on the same card', async () => {
    const h = await conflicted();
    h.type('later');
    await h.leave();
    expect(h.stored()).toMatchObject({ motivation: 'exploring', notes: 'later' });
    await h.press('Discard');
    await settle();
    expect(h.stored().motivation).toBe('exploring');
    expect(h.store.getState().queued).toEqual([]);
  });

  it('a refused change shows the Planner’s reason with Discard', async () => {
    const h = await setup({ offlineQueue: true });
    await h.goOffline();
    await pick(h, 'Want');
    vi.spyOn(h.device, 'patch').mockRejectedValueOnce(new PlannerPortError({ kind: 'invalid', errors: [{ field: 'motivation', message: 'Synthetic refusal.' }] }));
    h.faults.readsUnavailable(false);
    await h.poll();
    expect(h.store.getState().queued).toMatchObject([{ state: 'rejected' }]);
    expect(within(h.panel).getByRole('alert').textContent).toContain('Synthetic refusal.');
    await h.press('Discard');
    expect(h.store.getState().queued).toEqual([]);
  });

  it.each(['open', 'closed'])('refused text stays on its %s card, with the Planner’s reason', async (card) => {
    const h = await setup({ offlineQueue: true });
    await h.goOffline();
    h.type('mine');
    await h.leave();
    if (card === 'closed') await h.press('Close card');
    vi.spyOn(h.device, 'patch').mockRejectedValueOnce(new PlannerPortError({ kind: 'invalid', errors: [{ field: 'notes', message: 'Synthetic refusal.' }] }));
    h.faults.readsUnavailable(false);
    await h.poll();
    expect(screen.getAllByText('The Planner did not take what you typed as the notes of “Repaint the shed”. Synthetic refusal. It is kept on the card.').length).toBeGreaterThan(0);
    expect(h.stored().notes).toBe('Primer first.');
    expect(h.store.typed.list()).toMatchObject([{ text: 'mine' }]);
  });
});

describe('typed text on a card that is not open', () => {
  async function closedWith(change: (h: Awaited<ReturnType<typeof setup>>) => Promise<void>) {
    const h = await setup({ offlineQueue: true });
    await h.goOffline();
    h.type('mine');
    await h.press('Close card');
    await change(h);
    h.faults.readsUnavailable(false);
    await h.poll();
    return h;
  }

  it('is saved when the Planner is back', async () => {
    const h = await closedWith(async () => {});
    expect(h.stored().notes).toBe('mine');
    expect(h.store.typed.list()).toEqual([]);
  });

  it('asks on the board when the notes changed elsewhere, and Keep mine saves it', async () => {
    const h = await closedWith((env) => env.fromPhone({ notes: 'phone' }));
    expect(h.stored().notes).toBe('phone');
    expect((screen.getByRole('textbox', { name: 'Your notes' }) as HTMLTextAreaElement).value).toBe('mine');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Keep mine' })); });
    expect(h.stored().notes).toBe('mine');
    expect(screen.queryByRole('textbox', { name: 'Your notes' })).toBeNull();
  });

  it('can still be read and discarded when the Planner no longer has the card', async () => {
    const h = await setup({ offlineQueue: true });
    await h.goOffline();
    h.type('mine');
    await h.press('Close card');
    const { snapshot } = h.device;
    vi.spyOn(h.device, 'snapshot').mockImplementation(async () => {
      const read = await snapshot();
      return { ...read, stateVersion: read.stateVersion + 1, items: read.items.filter(({ id }) => id !== CARD) };
    });
    h.faults.readsUnavailable(false);
    await h.poll();
    expect(screen.getByText('That item is no longer in the Planner.')).toBeTruthy();
    expect((screen.getByRole('textbox', { name: 'Your notes' }) as HTMLTextAreaElement).value).toBe('mine');
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Discard' })); });
    expect(h.store.typed.list()).toEqual([]);
    expect(screen.queryByText('That item is no longer in the Planner.')).toBeNull();
  });
});

it('a pick made after a conflict leaves nothing older for Keep mine to send', async () => {
  const h = await setup();
  const pick = async (from: string, to: string) => {
    await h.press(`Why: ${from}`);
    await act(async () => { fireEvent.click(within(document.querySelector<HTMLElement>('[role="menu"]')!).getByRole('menuitemradio', { name: to })); });
  };
  await h.fromPhone({ motivation: 'exploring' });
  await pick('Need', 'Want');
  expect(within(h.panel).getByRole('button', { name: 'Keep mine' })).toBeTruthy();
  await pick('Exploring', 'Need');
  expect(h.stored().motivation).toBe('need');
  expect(within(h.panel).queryByRole('button', { name: 'Keep mine' })).toBeNull();
});

it('a queued change to a card the Planner no longer has can still be read and discarded', async () => {
  const env = await boardSetup({ offlineQueue: true });
  function Page() {
    return <SyncBanners store={env.store} state={useWorkState(env.store, { pollMs: 1e9 })} />;
  }
  render(<Page />);
  env.faults.readsUnavailable(true);
  await act(async () => { await env.store.poll(); });
  await act(async () => { await env.store.patch(CARD, { next_steps: [{ text: 'Buy primer', done: false }] }); });
  vi.spyOn(env.device, 'patch').mockRejectedValueOnce(new PlannerPortError({ kind: 'not_found' }));
  env.faults.readsUnavailable(false);
  await act(async () => { await env.store.flushQueued(); });
  expect(screen.getByText('That item is no longer in the Planner.')).toBeTruthy();
  expect(screen.getByText(/Edit to “Repaint the shed”/u)).toBeTruthy();
  expect((screen.getByRole('textbox', { name: 'Your checklist' }) as HTMLTextAreaElement).value).toBe('Buy primer');
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Discard' })); });
  expect(env.store.getState().queued).toEqual([]);
  expect(screen.queryByText('That item is no longer in the Planner.')).toBeNull();
});

it('unlinking while offline can be undone before it is sent', async () => {
  const target: ReferenceEnvelope = { version: 1, domain: 'design', projectId: 'project-1', kind: 'view', entityId: 'view-1', title: 'Synthetic view', returnDestination: { domain: 'design', destination: 'views/view-1' } };
  const items = boardItems().map((entry) => entry.id === CARD ? { ...entry, references: [{ id: 'ref-1', kind: 'hq' as const, label: 'Synthetic view', target }] } : entry);
  const env = await boardSetup({ offlineQueue: true, features: [HQ_REFERENCES_FEATURE], items });
  function Mount() {
    return <CardDetail store={env.store} state={useWorkState(env.store, { pollMs: 1e9 })} feedback={env.feedback} detail={env.detail} itemId={CARD} onClose={() => {}} now={fixedNow} projectId="project-1" />;
  }
  render(<Mount />);
  env.faults.readsUnavailable(true);
  await act(async () => { await env.store.poll(); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Unlink / })); });
  expect(env.store.getState().queued).toHaveLength(1);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /^Undo/ })); });
  expect(env.store.getState().queued).toEqual([]);
  expect(screen.getByRole('button', { name: /^Unlink / })).toBeTruthy();
});

it('the HQ link picker accepts a link that was kept in the offline queue', async () => {
  const env = await boardSetup({ offlineQueue: true, features: [HQ_REFERENCES_FEATURE] });
  function Mount() {
    const [store] = useState(env.store);
    const state = useWorkState(store, { pollMs: 1e9 });
    return <CardDetail store={store} state={state} feedback={env.feedback} detail={env.detail} itemId={CARD} onClose={() => {}} now={fixedNow} projectId="project-1" />;
  }
  render(<Mount />);
  env.faults.readsUnavailable(true);
  await act(async () => { await env.store.poll(); });
  const paste = () => screen.getByRole('textbox', { name: 'Paste reference JSON', hidden: true }) as HTMLTextAreaElement;
  for (const entityId of ['view-1', 'view-2']) {
    fireEvent.change(paste(), { target: { value: JSON.stringify({ version: 1, domain: 'design', projectId: 'project-1', kind: 'view', entityId, title: `Synthetic ${entityId}`, returnDestination: { domain: 'design', destination: `views/${entityId}` } }) } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Add reference', hidden: true })); });
    await settle();
    expect(screen.queryByText(/Change was not confirmed/u)).toBeNull();
    expect(paste().value).toBe('');
  }
  env.faults.readsUnavailable(false);
  await act(async () => { await env.store.flushQueued(); });
  expect(env.byId(CARD).references.map((ref) => ref.label)).toEqual(['Synthetic view-1', 'Synthetic view-2']);
});
