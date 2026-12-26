import { afterEach, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import {
  createFixturePlanner, createWorkStore, DURABLE_SCOPE_NOTE, MAX_REMEMBERED_REQUESTS, REPLAY_FEATURE,
  resetWorkDurability, UNCONFIRMED_SCOPE_NOTE, type WorkPersistence,
} from '../../core';
import { memoryPersistence } from '../../core/test/queue-support';
import { createPlannerLive } from '../../live';
import { fixtureTransport } from '../../live/test/support';
import { createFeedback } from '../feedback';
import { APPLY_LABEL, SyncBanners, SyncIndicator, TopBarStatus } from '../SyncStatus';
import { boardItems, clock, counter } from './fixtures';
import { Host } from './host';

// Recovery controls for unknown writes over the live adapter and the fixture Planner (all synthetic). Check now is a
// lookup that applies nothing; Apply appears only after a lookup proved the write never landed, and it goes through
// the replay route. Nothing is re-sent on its own.

afterEach(cleanup);

async function setupStore(persistence?: WorkPersistence) {
  const now = clock();
  const fixture = createFixturePlanner({ items: boardItems(), now, newId: counter('item-'), features: [REPLAY_FEATURE] });
  const wire = fixtureTransport(fixture);
  const planner = createPlannerLive(wire.transport);
  const store = createWorkStore(planner.port, { now, newRequestId: counter('req-'), recovery: planner.recovery, persistence });
  await store.load();
  const modes = () => wire.calls.filter((c) => c.route === 'replay').map((c) => (c.params as { mode: string }).mode);
  return { fixture, wire, store, modes, device: fixture.port };
}

async function setup() {
  const context = await setupStore();
  render(<Host store={context.store} feedback={createFeedback()} />);
  return context;
}

const card = (id: string) => document.querySelector<HTMLElement>(`[data-card-id="${id}"]`)!;
const unconfirmed = () => screen.getByRole('region', { name: 'Unconfirmed changes' });
const checkNow = () => act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Check now' })); });

describe('Check now and Apply', () => {
  it.each([
    { durable: 'ok', note: DURABLE_SCOPE_NOTE },
    { durable: 'off', note: UNCONFIRMED_SCOPE_NOTE },
    { durable: 'failed', note: 'Changes may not be saved on this device. Copy your edits before closing HQ.' },
  ])('shows the $durable storage notice after a lost response and leaves Check in the top bar', async ({ durable, note }) => {
    const storage = memoryPersistence();
    storage.control.failSave = durable === 'failed';
    const { store, wire, modes } = await setupStore(durable === 'off' ? undefined : storage.persistence);
    wire.next('create', 'lose-response');
    await store.create({ title: 'Oil the gate' });
    const state = store.getState();
    expect(state.durable).toBe(durable);
    render(
      <TopBarStatus>
        <SyncIndicator store={store} state={state} />
        <SyncBanners store={store} state={state} />
      </TopBarStatus>,
    );
    const banner = unconfirmed();
    expect(within(banner).getByText(note)).toBeTruthy();
    if (durable !== 'ok') expect(banner.textContent).not.toContain(DURABLE_SCOPE_NOTE);
    if (durable !== 'off') expect(banner.textContent).not.toContain(UNCONFIRMED_SCOPE_NOTE);
    expect(screen.queryByRole('button', { name: 'Check now' })).toBeNull();
    expect(modes()).toEqual([]);
    const check = screen.getByRole('button', { name: 'Check' });
    expect(screen.getByRole('status').contains(check)).toBe(true);
    await act(async () => { fireEvent.click(check); });
    expect(modes()).toEqual(['lookup']);
    expect(wire.calls.filter((c) => c.route === 'create')).toHaveLength(1);
  });

  it('Check confirms a write that had landed by lookup alone; nothing is re-sent', async () => {
    const { wire, store, modes } = await setup();
    wire.next('move', 'lose-response');
    await act(async () => { await store.move('it-kite', 'considering', { place: 'top' }); });
    expect(within(card('it-kite')).getByText('Unconfirmed')).toBeTruthy();
    expect(within(unconfirmed()).getByText(/Check asks the Planner whether it was saved; nothing is re-sent/)).toBeTruthy();
    expect(within(unconfirmed()).getByRole('button', { name: 'Check now' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Check' })).toBeNull();
    expect(screen.queryByRole('button', { name: APPLY_LABEL })).toBeNull();
    await checkNow();
    expect(modes()).toEqual(['lookup']);
    expect(wire.calls.filter((c) => c.route === 'move')).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Unconfirmed changes' })).toBeNull();
    expect(within(card('it-kite')).queryByText('Unconfirmed')).toBeNull();
  });

  it('Apply appears only after Check proved the write never landed, and saves it once', async () => {
    const { wire, store, modes, fixture } = await setup();
    wire.next('create', 'drop');
    await act(async () => { await store.create({ title: 'Oil the gate' }); });
    expect(screen.queryByRole('button', { name: APPLY_LABEL })).toBeNull();
    await checkNow();
    expect(within(unconfirmed()).getByText(/Checked · not saved\. Apply saves it now; the Planner applies it at most once/)).toBeTruthy();
    expect(fixture.control.stored().filter((i) => i.title === 'Oil the gate')).toHaveLength(0);
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: APPLY_LABEL })); });
    expect(modes()).toEqual(['lookup', 'resend']);
    expect(fixture.control.stored().filter((i) => i.title === 'Oil the gate')).toHaveLength(1);
    expect(screen.queryByRole('region', { name: 'Unconfirmed changes' })).toBeNull();
    expect(wire.calls.filter((c) => c.route === 'create')).toHaveLength(1);
  });

  it('an indeterminate Check offers no Apply and asks for a read-back; nothing is applied', async () => {
    const { wire, store, modes, fixture, device } = await setup();
    wire.next('create', 'drop');
    await act(async () => { await store.create({ title: 'Book the hall' }); });
    let item = fixture.control.stored().find((i) => i.id === 'it-pond')!;
    for (let i = 0; i < MAX_REMEMBERED_REQUESTS + 1; i += 1) item = (await device.markReviewed(item.id, item.revision, `other-${String(i).padStart(6, '0')}`)).item!;
    await checkNow();
    expect(within(unconfirmed()).getByText(/Cannot be checked · the Planner no longer keeps its record\. Read the board back/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: APPLY_LABEL })).toBeNull();
    await checkNow();
    expect(modes()).toEqual(['lookup']);
    expect(fixture.control.stored().filter((i) => i.title === 'Book the hall')).toHaveLength(0);
    expect(within(unconfirmed()).getByRole('button', { name: 'Stop tracking' })).toBeTruthy();
  });

  it('never shows the retired re-send wording', async () => {
    const { wire, store } = await setup();
    wire.next('patch', 'drop');
    await act(async () => { await store.patch('it-shed', { notes: 'Sanded.' }); });
    await checkNow();
    expect(screen.queryByText(/re-sending the same request/u)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Re-send same request' })).toBeNull();
  });
});

describe('changes that waited when HQ was closed', () => {
  afterEach(() => resetWorkDurability());

  /** HQ opened again after a move, a priority and a note were made while the Planner could not be reached. */
  async function reopened() {
    const { persistence } = memoryPersistence();
    const before = await setupStore(persistence);
    before.wire.next('move', 'unavailable');
    await before.store.move('it-kite', 'next', { place: 'top' });
    void before.store.patch('it-shed', { priority: 'low' });
    before.store.typeText('it-lamp', 'notes', 'Needs a new bulb');
    await before.store.settled();
    expect(before.fixture.control.stored().find(({ id }) => id === 'it-kite')).toMatchObject({ status: 'inbox' });
    resetWorkDurability();
    const after = await setupStore(persistence);
    await act(async () => { render(<Host store={after.store} feedback={createFeedback()} />); });
    const stored = (id: string) => after.fixture.control.stored().find((item) => item.id === id)!;
    const writes = () => after.wire.calls.filter(({ route }) => route !== 'state' && route !== 'version').map(({ route }) => route);
    const notice = (text: RegExp) => screen.getByText(text).closest<HTMLElement>('.hq-notice')!;
    const press = (text: RegExp, name: string) => act(async () => { fireEvent.click(within(notice(text)).getByRole('button', { name })); });
    return { ...after, notice, press, stored, writes };
  }

  it('lists each of them, sends none, and shows the board as the Planner has it', async () => {
    const { store, writes } = await reopened();
    await act(async () => { await store.poll(); });
    expect(writes()).toEqual([]);
    expect(screen.getAllByText('Not confirmed before HQ closed')).toHaveLength(3);
    expect(screen.getByText('3 changes not confirmed before HQ closed')).toBeTruthy();
    expect(within(document.querySelector<HTMLElement>('[data-drop-status="inbox"]')!).getByText('Sketch a kite frame')).toBeTruthy();
  });

  it('sends the one the person sends and drops the one they discard', async () => {
    const { press, stored, writes } = await reopened();
    await press(/Move of “Sketch a kite frame” to Next/, 'Send');
    await press(/Edit to “Repaint the shed”/, 'Discard');
    await press(/Edit to “Fix the porch lamp”/, 'Send');
    expect(writes()).toEqual(['move', 'patch']);
    expect(stored('it-kite').status).toBe('next');
    expect(stored('it-shed').priority).toBe('high');
    expect(stored('it-lamp').notes).toBe('Needs a new bulb');
    expect(screen.queryByText(/before HQ closed/)).toBeNull();
  });

  it('Send all sends every one of them once', async () => {
    const { stored, writes } = await reopened();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Send all' })); });
    expect(writes().sort()).toEqual(['move', 'patch', 'patch']);
    expect(stored('it-kite').status).toBe('next');
    expect(stored('it-shed').priority).toBe('low');
    expect(stored('it-lamp').notes).toBe('Needs a new bulb');
    expect(screen.queryByText(/before HQ closed/)).toBeNull();
  });

  it('shows the ones of an open card on that card only', async () => {
    const { notice } = await reopened();
    await act(async () => { fireEvent.click(within(card('it-shed')).getByText('Repaint the shed')); });
    expect(notice(/Edit to “Repaint the shed”/).closest('.work-detail')).toBeTruthy();
    expect(screen.getAllByText(/Edit to “Repaint the shed”/)).toHaveLength(1);
  });
});
