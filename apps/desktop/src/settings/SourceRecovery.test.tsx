import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastStoreProvider, createToastStore } from '@hq/ui';
import type { ServiceConfigTransport } from '@hq/contracts/services';
import { ServiceSettings } from '../ServiceSettings';
import { createObservedStatusStore } from '../services/observed-status';
import { DataSourcesProvider } from './DataSources';

afterEach(() => { cleanup(); vi.useRealTimers(); Reflect.deleteProperty(window, 'hqServices'); });

const configured = { configured: true, policy: 'ok', transport: 'https' } as const;
function setup(services: Record<string, unknown> = {}, target: 'work' | 'social' | null = null) {
  const config: ServiceConfigTransport = { status: vi.fn(async () => configured), set: vi.fn(async () => configured) };
  const store = createObservedStatusStore();
  const toasts = createToastStore();
  Object.defineProperty(window, 'hqServices', { configurable: true, value: { config, ...services } });
  render(<ToastStoreProvider store={toasts}><DataSourcesProvider store={store} config={config}>
    <ServiceSettings config={config} target={target} onClose={vi.fn()} />
  </DataSourcesProvider></ToastStoreProvider>);
  return { config, store, toasts };
}

const FAST = { interval: 5 };
it('moves focus to the requested source on every visit, including the second row of a category', async () => {
  setup();
  const nav = within(document.querySelector<HTMLElement>('nav[aria-label="Settings categories"]')!);
  for (const [source, heading] of [['Work', 'Work'], ['Jones requests', 'Connection'], ['Project sources', 'Local projects folder'], ['Work', 'Work']]) {
    fireEvent.click(screen.getByRole('button', { name: `Manage ${source}` }));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { name: heading })), FAST);
    fireEvent.click(nav.getByRole('button', { name: 'Overview' }));
  }
});

it('does not clear a saved address on invalid input or present the previous observation as proof of a replacement', async () => {
  const call = vi.fn(async () => ({ ok: true, status: 200 }));
  const { config, store } = setup({ social: { call } }, 'social');
  const row = within(screen.getByRole('region', { name: 'Social data source' }));
  await row.findByText('Set up · not checked');
  act(() => { store.record('social', 'reachable'); store.record('work', 'reachable'); });
  expect(row.getByText('Reachable')).toBeTruthy();
  fireEvent.click(row.getByRole('button', { name: 'Change Social address' }));
  const input = row.getByLabelText('New social base URL');
  fireEvent.change(input, { target: { value: 'https://example.test/not-an-origin' } });
  fireEvent.submit(input.closest('form')!);
  expect(config.set).not.toHaveBeenCalled();
  expect(input.getAttribute('aria-invalid')).toBe('true');
  fireEvent.change(input, { target: { value: 'https://example.test' } });
  fireEvent.submit(input.closest('form')!);
  await row.findByText('Set up · not checked');
  expect(config.set).toHaveBeenCalledOnce();
  expect(screen.getByRole('region', { name: 'Work data source' }).textContent).toContain('Reachable');
  expect(call).not.toHaveBeenCalled();
  fireEvent.click(row.getByRole('button', { name: 'Check connection for Social' }));
  await row.findByText('Reachable');
  expect(call).toHaveBeenCalledOnce();
});

it('offers another check for an incompatible Planner and never confirms success for an HTTP error', async () => {
  const work = { call: vi.fn(async () => ({ ok: true, status: 500, body: {}, replayed: false })) };
  const { toasts } = setup({ work }, 'work');
  const row = within(screen.getByRole('region', { name: 'Work data source' }));
  await row.findByText('Set up · not checked');
  fireEvent.click(row.getByRole('button', { name: 'Check connection for Work' }));
  await row.findByText('Planner error');
  expect(await row.findByRole('button', { name: 'Retry' })).toBeTruthy();
  expect(toasts.getSnapshot()).toEqual([]);
});

it('releases the initiating Settings button on timeout and ignores a late reply after a successful retry', async () => {
  let finish!: (answer: unknown) => void;
  const call = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValue({ ok: true, status: 200 });
  setup({ social: { call } }, 'social');
  const row = within(screen.getByRole('region', { name: 'Social data source' }));
  await row.findByText('Set up · not checked');
  vi.useFakeTimers();
  const button = row.getByRole('button', { name: 'Check connection for Social' });
  fireEvent.click(button);
  await act(async () => { await vi.advanceTimersByTimeAsync(10_000); });
  expect(button.hasAttribute('aria-busy')).toBe(false);
  fireEvent.click(row.getByRole('button', { name: 'Retry' }));
  await act(async () => { await vi.advanceTimersByTimeAsync(0); });
  await act(async () => { finish({ ok: false, kind: 'unavailable' }); await vi.advanceTimersByTimeAsync(0); });
  expect(row.getByText('Reachable')).toBeTruthy();
  expect(call).toHaveBeenCalledTimes(2);
});
