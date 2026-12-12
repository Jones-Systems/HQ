import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { createFixturePlanner } from '../fixtures/adapter';
import { withFaults } from '../fixtures/faults';
import { exampleItems } from '../fixtures/examples';
import { useWorkState } from '../hook';
import { createWorkStore, sharedWorkStore, type WorkStore } from '../store';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function Probe({ store, pollMs }: { store: WorkStore; pollMs?: number }) {
  const state = useWorkState(store, { pollMs });
  return <p data-testid="probe">{`${state.load}|${state.items.length}|${state.undo.length}`}</p>;
}

describe('useWorkState', () => {
  it('keeps the undo stack and items across an unmount and remount (domain switch)', async () => {
    const { port } = createFixturePlanner({ items: exampleItems('2026-10-21') });
    const store = () => sharedWorkStore('hook-remount', () => createWorkStore(port));
    const first = render(<Probe store={store()} />);
    await waitFor(() => expect(screen.getByTestId('probe').textContent).toBe('ready|7|0'));
    await act(async () => {
      await store().patch('ex-bread', { notes: 'Try a rye loaf' });
    });
    expect(screen.getByTestId('probe').textContent).toBe('ready|7|1');
    first.unmount();
    render(<Probe store={store()} />);
    expect(screen.getByTestId('probe').textContent).toBe('ready|7|1');
    let outcome;
    await act(async () => {
      outcome = await store().undo();
    });
    expect(outcome).toEqual({ status: 'undone' });
    expect(screen.getByTestId('probe').textContent).toBe('ready|7|0');
  });

  it('polling while mounted, and remounting, never re-send an unconfirmed write', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const { port } = createFixturePlanner({ items: exampleItems('2026-10-21') });
    const faulty = withFaults(port);
    const writes: string[] = [];
    const recorded = { ...faulty.port, patch: (...args: Parameters<typeof port.patch>) => { writes.push(args[3]); return faulty.port.patch(...args); } };
    const store = createWorkStore(recorded);
    const first = render(<Probe store={store} pollMs={10} />);
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByTestId('probe').textContent).toBe('ready|7|0');
    faulty.faults.next('lose-response');
    await act(async () => {
      await store.patch('ex-bread', { notes: 'Try a rye loaf' });
    });
    expect(store.getState().unconfirmed).toHaveLength(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(60); });
    first.unmount();
    render(<Probe store={store} pollMs={10} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(60); });
    expect(writes).toHaveLength(1);
    expect(store.getState().unconfirmed).toHaveLength(1);
  });

  it('polls the version only while mounted and visible', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] });
    const { port } = createFixturePlanner();
    const version = vi.spyOn(port, 'version');
    const store = createWorkStore(port);
    const view = render(<Probe store={store} pollMs={15} />);
    await act(async () => { await vi.advanceTimersByTimeAsync(20); });
    expect(version).toHaveBeenCalled();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    await act(async () => { await vi.advanceTimersByTimeAsync(20); });
    const hiddenCount = version.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(60); });
    expect(version.mock.calls.length).toBe(hiddenCount);
    visibility.mockReturnValue('visible');
    await act(async () => { await vi.advanceTimersByTimeAsync(20); });
    expect(version.mock.calls.length).toBeGreaterThan(hiddenCount);
    view.unmount();
    const unmountedCount = version.mock.calls.length;
    await act(async () => { await vi.advanceTimersByTimeAsync(60); });
    expect(version.mock.calls.length).toBe(unmountedCount);
    expect(store.getState().load).toBe('ready');
  });
});
