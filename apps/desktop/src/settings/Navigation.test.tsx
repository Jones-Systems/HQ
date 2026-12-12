import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ToastStoreProvider, createToastStore } from '@hq/ui';
import { ServiceSettings } from '../ServiceSettings';
import { createObservedStatusStore } from '../services/observed-status';
import { DataSourcesProvider } from './DataSources';

afterEach(cleanup);

it('reaches Appearance from the Settings title and tabs to the saved theme without changing it', async () => {
  const user = userEvent.setup();
  const onClose = vi.fn();
  const onAppearanceChange = vi.fn();
  render(<ToastStoreProvider store={createToastStore()}>
    <DataSourcesProvider store={createObservedStatusStore()}>
      <ServiceSettings appearance="dark" onAppearanceChange={onAppearanceChange} onClose={onClose} />
    </DataSourcesProvider>
  </ToastStoreProvider>);

  const page = within(screen.getByRole('region', { name: 'Settings page' }));
  const nav = within(page.getByRole('navigation', { name: 'Settings categories' }));
  const overview = nav.getByRole('button', { name: 'Overview' });
  const app = within(nav.getByRole('group', { name: 'App' }));
  const appearance = app.getByRole('button', { name: 'Appearance' });
  expect(document.activeElement).toBe(page.getByRole('heading', { level: 1, name: 'Settings' }));
  await user.tab();
  expect(document.activeElement).toBe(overview);
  await user.keyboard('{End}');
  expect(document.activeElement).toBe(app.getByRole('button', { name: 'Updates' }));
  await user.keyboard('{ArrowLeft}');
  expect(document.activeElement).toBe(appearance);
  expect(overview.getAttribute('aria-current')).toBe('page');

  await user.keyboard('{Enter}');
  expect(nav.getByRole('button', { current: 'page' })).toBe(appearance);
  const section = within(page.getByRole('region', { name: 'Appearance' }));
  expect(document.activeElement).toBe(section.getByRole('heading', { level: 2, name: 'Appearance' }));
  await user.tab();
  const themes = within(section.getByRole('radiogroup', { name: 'Color theme' }));
  expect(document.activeElement).toBe(themes.getByRole('radio', { name: 'Dark', checked: true }));
  expect(onAppearanceChange).not.toHaveBeenCalled();
  await user.keyboard('{Escape}');
  expect(onClose).toHaveBeenCalledOnce();
});
