import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { HqServices, ServiceResponse } from '@hq/contracts/services';
import { DataSourcesProvider, useDataSources } from './DataSources';
import { subscribeWikiChanges } from './wiki-changes';
import { createObservedStatusStore } from '../services/observed-status';

function Consumer() {
  const { statuses, check } = useDataSources();
  return <><output aria-label="Work observation">{statuses.work.text}</output><button onClick={() => void check('work')}>Probe Work</button></>;
}
afterEach(() => { cleanup(); Reflect.deleteProperty(window, 'hqServices'); });

it('refreshes a hidden Wiki reader on an Overview source swap without repeating status reads', async () => {
  let revision = 'a'.repeat(64);
  let offline = false;
  const call = vi.fn(async (_method: string) => {
    if (offline) return { ok: false, kind: 'unavailable' };
    return { ok: true, value: { revision, sources: [
      { namespace: 'bl', state: 'ready' }, { namespace: 'appdev', state: 'not-configured' },
    ] } };
  });
  const store = createObservedStatusStore();
  const changed = vi.fn();
  const unsubscribe = subscribeWikiChanges(changed);
  let check!: ReturnType<typeof useDataSources>['check'];
  function ReadSettings() { check = useDataSources().check; return null; }
  Object.defineProperty(window, 'hqServices', { configurable: true, value: { wikiAdmin: { call } } });
  try {
    render(<DataSourcesProvider store={store}><ReadSettings /></DataSourcesProvider>);
    await waitFor(() => expect(store.getSnapshot().wiki?.states).toEqual(['ready', 'not-configured']));
    const recheck = () => act(async () => { await check('wiki'); });
    await recheck();
    offline = true;
    await recheck();
    expect(changed).not.toHaveBeenCalled();
    offline = false;
    revision = 'b'.repeat(64);
    await recheck();
    await recheck();
    expect(changed.mock.calls).toEqual([[{ changed: ['bl', 'appdev'], configured: ['bl'] }]]);
    expect(call.mock.calls.map(([method]) => method)).toEqual(['status', 'recheck', 'recheck', 'recheck', 'recheck']);
  } finally {
    unsubscribe();
  }
});

it.each([
  [{ ok: true, status: 403, body: null, replayed: false }, 'Refused'],
  [{ ok: true, status: 200, body: { api: 2, state_version: 7, features: [] }, replayed: false }, 'Reachable · limited (no replay, no HQ links, no batch create)'],
  [{ ok: false, kind: 'unavailable' }, 'Unreachable'],
] as const)('checks Planner health once and shares its wording and observation time: %s', async (answer, label) => {
  const call = vi.fn(async () => answer as ServiceResponse);
  const config = { status: async () => ({ configured: true, policy: 'ok', transport: 'loopback-http' }) };
  Object.defineProperty(window, 'hqServices', { configurable: true, value: { config, work: { call } } as unknown as HqServices });
  const store = createObservedStatusStore({ now: () => new Date(2026, 10, 12, 9, 30).getTime() });
  render(<DataSourcesProvider store={store}><Consumer /></DataSourcesProvider>);
  await screen.findByText('Set up · not checked');
  fireEvent.click(screen.getByRole('button', { name: 'Probe Work' }));
  await vi.waitFor(() => expect(screen.getByLabelText('Work observation').textContent).toContain(label));
  expect(screen.getByLabelText('Work observation').textContent).toContain('09:30');
  expect(call.mock.calls).toEqual([['version', {}]]);
  expect(store.getSnapshot().work?.status?.text).toBe(label === 'Refused' ? 'Refused · start the Planner with --allowed-host for this address' : label);
});
