// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { ToastStoreProvider, createToastStore } from '@hq/ui';
import { useSettingsActions, type Job, type Outcome, type SettingsActions } from './actions';

afterEach(cleanup);

function setup() {
  const store = createToastStore();
  const unsubscribe = store.subscribe(() => undefined);
  const seen: { actions: SettingsActions | null } = { actions: null };
  function Probe() { seen.actions = useSettingsActions(); return null; }
  const view = render(<ToastStoreProvider store={store}><Probe /></ToastStoreProvider>);
  return { store, seen, view, unsubscribe };
}
const failing = (outcome: Extract<Outcome, { ok: false }>, work?: () => Promise<Outcome>): Job => ({ id: 'save', row: 'row', lost: 'Lost it', work: work ?? (async () => outcome) });
const toasts = (store: ReturnType<typeof createToastStore>) => store.getSnapshot().map(record => record.title);

describe('a failed Settings action', () => {
  it('shows once, inline on its row, while the panel is open: no toast beside it', async () => {
    const { store, seen, unsubscribe } = setup();
    await act(async () => { await seen.actions!.run(failing({ ok: false, title: 'Could not save', detail: 'Nothing changed.', retry: true })); });
    expect(seen.actions!.failures.row).toMatchObject({ title: 'Could not save', tone: 'danger' });
    expect(toasts(store)).toEqual([]);
    unsubscribe();
  });

  it('is the same for a result that was not confirmed: the row carries it', async () => {
    const { store, seen, unsubscribe } = setup();
    await act(async () => { await seen.actions!.run({ id: 'save', row: 'row', lost: 'Couldn’t confirm the change', check: () => undefined, work: async () => { throw new Error('socket closed'); } }); });
    expect(seen.actions!.failures.row).toMatchObject({ title: 'Couldn’t confirm the change', tone: 'unknown' });
    expect(toasts(store)).toEqual([]);
    unsubscribe();
  });

  it('becomes a toast only when the panel closed before the result arrived, because no row is left to show it', async () => {
    const { store, seen, view, unsubscribe } = setup();
    let finish: (outcome: Outcome) => void = () => undefined;
    const pending = seen.actions!.run({ id: 'save', row: 'row', lost: 'Lost it', work: () => new Promise<Outcome>(resolve => { finish = resolve; }) });
    view.unmount();
    await act(async () => { finish({ ok: false, title: 'Could not save', detail: 'Nothing changed.' }); await pending; });
    expect(toasts(store)).toEqual(['Could not save']);
    unsubscribe();
  });

  it('still confirms a success with a toast', async () => {
    const { store, seen, unsubscribe } = setup();
    await act(async () => { await seen.actions!.run({ id: 'save', row: 'row', lost: 'Lost it', work: async () => ({ ok: true, toast: { title: 'Saved' } }) }); });
    expect(toasts(store)).toEqual(['Saved']);
    expect(seen.actions!.flashes.row).toBe(1);
    unsubscribe();
  });
});
