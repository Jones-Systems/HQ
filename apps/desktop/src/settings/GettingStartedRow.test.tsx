// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ToastViewport, toastStore } from '@hq/ui';
import { GettingStarted } from '../onboarding';
import { ONBOARDING_KEY } from '../onboarding/onboarding-state';
import { observedStatus } from '../services/observed-status';
import type { StoragePort } from '../state';
import { DataSourcesProvider } from './DataSources';
import { GettingStartedRow } from './Overview';

const config = { status: vi.fn(async () => ({ configured: false, policy: 'ok' as const, transport: null })), set: vi.fn() };
const storage = (): StoragePort & { values: Record<string, string> } => {
  const values: Record<string, string> = {};
  return { values, getItem: key => values[key] ?? null, setItem: (key, value) => { values[key] = value; } };
};

beforeEach(() => {
  observedStatus.reset();
  document.documentElement.setAttribute('data-hq-motion', 'reduce');
  Object.defineProperty(window, 'hqServices', { configurable: true, value: { config, wikiAdmin: { call: vi.fn(async () => ({ ok: true, value: { sources: [] } })) } } });
});
afterEach(() => {
  cleanup(); toastStore.dismiss(); observedStatus.reset();
  document.documentElement.removeAttribute('data-hq-motion');
  delete (window as { hqServices?: unknown }).hqServices;
});

function mount(store: StoragePort) {
  return render(<>
    <ToastViewport hotkey={null} />
    <DataSourcesProvider config={config as never}>
      <GettingStarted storage={store} domain="social" settingsOpen={false} onNavigate={vi.fn()} />
      <GettingStartedRow storage={store} />
    </DataSourcesProvider>
  </>);
}

it('says how many steps are done, and hides and shows the tray without owning a second copy of its state', async () => {
  const store = storage();
  mount(store);
  expect(await screen.findByRole('region', { name: 'Welcome to HQ' })).toBeTruthy();
  const row = screen.getByRole('heading', { name: 'Getting started' }).closest('.settings-source') as HTMLElement;
  // Social was opened, so one of five steps is under way; the row reads the same count the tray shows.
  await waitFor(() => expect(row.textContent).toMatch(/0 of 5 steps done/));
  fireEvent.click(row.querySelector('button')!);
  await waitFor(() => expect(screen.queryByRole('region', { name: 'Welcome to HQ' })).toBeNull());
  await waitFor(() => expect(JSON.parse(store.values[ONBOARDING_KEY]!).state).toBe('hidden'));
  await waitFor(() => expect(row.textContent).toContain('Hidden'));
  const show = row.querySelector('button')!;
  expect(show.textContent).toBe('Show');
  act(() => { fireEvent.click(show); });
  expect(await screen.findByRole('region', { name: 'Welcome to HQ' })).toBeTruthy();
  await waitFor(() => expect(row.textContent).toMatch(/steps done/));
});
