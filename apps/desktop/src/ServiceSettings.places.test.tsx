// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import { ToastStoreProvider, createToastStore } from '@hq/ui';
import { ServiceSettings } from './ServiceSettings';
import { DataSourcesProvider } from './settings/DataSources';
import { observedStatus } from './services/observed-status';
import { usePalette } from './appearance/usePalette';
import type { SettingsTarget } from './navigation';

afterEach(() => { cleanup(); observedStatus.reset(); });

const memory = () => { const values: Record<string, string> = {}; return { getItem: (key: string) => values[key] ?? null, setItem: (key: string, value: string) => { values[key] = value; } }; };

function Harness({ target, requestId = 0, onCategory }: { target: SettingsTarget; requestId?: number; onCategory?: (label: string) => void }) {
  const palette = usePalette(memory(), true);
  return <ToastStoreProvider store={createToastStore()}><DataSourcesProvider>
    <ServiceSettings onClose={vi.fn()} target={target} requestId={requestId} palette={palette} dark {...(onCategory ? { onCategory } : {})} />
  </DataSourcesProvider></ToastStoreProvider>;
}

it('opens Appearance for the Dark palette place, moves focus to that row’s heading and plays the flash once', async () => {
  const onCategory = vi.fn();
  render(<Harness target="dark-palette" onCategory={onCategory} />);
  const row = await waitFor(() => { const element = document.getElementById('settings-anchor-dark-palette'); expect(element).not.toBeNull(); return element!; });
  expect(onCategory).toHaveBeenLastCalledWith('Appearance');
  expect(within(screen.getByRole('navigation', { name: 'Settings categories' })).getByRole('button', { name: 'Appearance' }).getAttribute('aria-current')).toBe('page');
  await waitFor(() => expect(document.activeElement).toBe(row.querySelector('h3')));
  expect(document.activeElement?.textContent).toBe('Dark palette');
  expect(row.classList.contains('hq-flash')).toBe(true);
});

it('revisits the same palette target without refocusing on ordinary renders', async () => {
  const view = render(<Harness target="theme" requestId={1} />);
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Color theme'));
  const category = screen.getByRole('button', { name: 'Appearance' });
  category.focus();
  view.rerender(<Harness target="theme" requestId={1} />);
  expect(document.activeElement).toBe(category);
  view.rerender(<Harness target="theme" requestId={2} />);
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Color theme'));
});

it('opens the Theme row the same way', async () => {
  render(<Harness target="theme" />);
  await waitFor(() => expect(document.activeElement?.textContent).toBe('Color theme'));
  expect(document.getElementById('settings-anchor-theme')!.classList.contains('hq-flash')).toBe(true);
});

it('a place without an anchor opens its category and leaves focus on that category’s heading', async () => {
  const onCategory = vi.fn();
  render(<Harness target="updates" onCategory={onCategory} />);
  await waitFor(() => expect(onCategory).toHaveBeenLastCalledWith('Updates'));
  expect(screen.getByRole('heading', { name: 'Settings', level: 1 })).toBeTruthy();
  expect(document.querySelector('.hq-flash')).toBeNull();
});

it('keeps the existing targets as they were: Work goes to the services row, nothing else is flashed', async () => {
  render(<Harness target="work" />);
  const row = await screen.findByRole('region', { name: 'Work data source' });
  expect(row.classList.contains('is-target')).toBe(true);
  expect(document.getElementById('settings-anchor-dark-palette')).toBeNull();
});
