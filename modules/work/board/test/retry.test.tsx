import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WorkState, WorkStore } from '../../core';
import { Freshness, syncIndicator, SyncIndicator, UnavailableState } from '../SyncStatus';

afterEach(cleanup);

// One Try again, and it says it is working: flow walk #12. A Planner that never answered has its Try again on the page;
// once a snapshot exists the top bar carries the only one. Either way a press reads once and shows "Checking…".

const partial = (patch: Partial<WorkState>) => patch as WorkState;
const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
};

describe('syncIndicator offline', () => {
  it('has no action of its own while no snapshot has loaded, because the page speaks', () => {
    const model = syncIndicator(partial({ load: 'unavailable', confirmed: null, save: { kind: 'offline' } as WorkState['save'], lastSyncedAt: null }), 'UTC');
    expect(model?.label).toBe('Offline');
    expect(model?.detail).toBe('changes paused');
    expect(model?.action).toBeUndefined();
  });

  it('offers the one Try again once a snapshot is on screen, with the last synced time', () => {
    const model = syncIndicator(partial({ load: 'ready', confirmed: { settings: { default_tz: 'UTC' } } as unknown as WorkState['confirmed'], save: { kind: 'offline' } as WorkState['save'], lastSyncedAt: '2026-10-21T10:42:00.000Z' }), 'UTC');
    expect(model?.action).toEqual({ kind: 'retry', label: 'Try again' });
    expect(model?.detail).toMatch(/^last synced .+ · changes paused$/u);
  });
});

describe('syncIndicator copy matches what the store does offline', () => {
  const offline = (durable: WorkState['durable']) => syncIndicator(partial({
    load: 'ready', durable, confirmed: { settings: { default_tz: 'UTC' } } as unknown as WorkState['confirmed'],
    save: { kind: 'offline', queued: 1 } as WorkState['save'], lastSyncedAt: '2026-10-21T10:42:00.000Z',
  }), 'UTC');

  it('says changes are kept on this device when a durable copy is saving them, and paused when none is', () => {
    expect(offline('ok')?.detail).toMatch(/· changes kept on this device$/u);
    expect(offline('off')?.detail).toMatch(/· changes paused$/u);
  });
});

describe('a time that is not today’s names its day', () => {
  const zone = 'America/New_York';
  const settings = { settings: { default_tz: zone } } as unknown as WorkState['confirmed'];
  const evening = '2026-10-21T22:36:00.000Z';
  afterEach(() => { vi.useRealTimers(); });

  it('keeps the clock alone on the day itself, in the Planner’s zone', () => {
    // 11 PM in New York is already the next day in UTC.
    vi.useFakeTimers({ now: new Date('2026-10-22T03:00:00.000Z') });
    expect(syncIndicator(partial({ load: 'ready', confirmed: settings, save: { kind: 'saved', at: evening }, lastSyncedAt: evening }))?.detail).toBe('6:36 PM EDT');
  });

  it('adds the day once midnight has passed', () => {
    vi.useFakeTimers({ now: new Date('2026-10-22T13:00:00.000Z') });
    expect(syncIndicator(partial({ load: 'ready', confirmed: settings, save: { kind: 'saved', at: evening }, lastSyncedAt: evening }))?.detail).toBe('Oct 21, 6:36 PM EDT');
    expect(syncIndicator(partial({ load: 'unavailable', confirmed: settings, save: { kind: 'offline' }, lastSyncedAt: evening }))?.detail)
      .toBe('last synced Oct 21, 6:36 PM EDT · changes paused');
    render(<Freshness state={partial({ load: 'unavailable', confirmed: settings, save: { kind: 'offline' }, lastSyncedAt: evening })} />);
    expect(screen.getByText('Oct 21, 6:36 PM EDT')).toBeTruthy();
  });
});

describe('Try again shows that it is checking', () => {
  it('the full-page state reads once, says Checking… meanwhile and ignores a second press', async () => {
    const pending = deferred();
    const load = vi.fn(() => pending.promise);
    render(<UnavailableState store={{ load } as unknown as WorkStore} description="Nothing yet." />);
    const button = screen.getByRole('button', { name: 'Try again' });
    fireEvent.click(button);
    expect(screen.getByRole('button', { name: 'Checking…' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Checking…' }));
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => { pending.resolve(); await pending.promise; });
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('the top bar action becomes a busy Checking… and returns when the read ends', async () => {
    const pending = deferred();
    const poll = vi.fn(() => pending.promise);
    const state = partial({ load: 'ready', confirmed: { settings: { default_tz: 'UTC' } } as unknown as WorkState['confirmed'], save: { kind: 'offline' } as WorkState['save'], lastSyncedAt: null });
    render(<SyncIndicator store={{ poll } as unknown as WorkStore} state={state} />);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(screen.getByText('Checking…')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(poll).toHaveBeenCalledTimes(1);
    await act(async () => { pending.resolve(); await pending.promise; });
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });
});
