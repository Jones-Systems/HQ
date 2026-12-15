import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { parseProjectContext, type ModulePort } from '@hq/contracts';
import { reportWrite } from '../../board';
import { WorkDomain, workSession } from '..';
import { fixedNow, installPlanner, uninstallPlanner } from './support';

const context = parseProjectContext({ id: 'toolbar-polish', name: 'Toolbar fixture' })!;
const port = (destination: string): ModulePort => ({
  context, destination, appearance: 'light', navigate: () => {},
  desktop: { platform: 'browser', versions: { electron: null } },
});

beforeEach(() => { installPlanner(); });
afterEach(() => {
  cleanup();
  uninstallPlanner();
  vi.useRealTimers();
});

async function mount(destination = 'board') {
  const session = workSession(context.id);
  await session.store.load();
  const view = render(<WorkDomain {...port(destination)} now={fixedNow} pollMs={3_600_000} />);
  return { ...view, session };
}

describe('Work toolbar grouping', () => {
  it('folds labelled filters without clearing them or moving focus away from the toolbar', async () => {
    const { container, session } = await mount();
    const toolbar = container.querySelector<HTMLElement>('.wd-topbar')!;
    const bar = within(toolbar);
    const filters = bar.getByRole('group', { name: 'Filter planning' });
    const toggle = within(filters).getByRole('button', { name: 'Filters', expanded: false });
    expect(within(filters).queryByRole('searchbox')).toBeNull();
    expect(within(filters).queryAllByRole('combobox')).toHaveLength(0);
    fireEvent.click(toggle);
    const search = within(filters).getByRole('searchbox', { name: 'Search' });
    expect(document.activeElement).toBe(search);
    expect(search.getAttribute('placeholder')).toBe('Search planning');
    for (const name of ['Kind', 'Horizon', 'Area label']) expect(within(filters).getByRole('combobox', { name })).toBeTruthy();
    expect(toolbar.contains(bar.getByRole('form', { name: 'Quick capture' }))).toBe(true);
    fireEvent.change(search, { target: { value: 'library' } });
    const capture = bar.getByRole('textbox', { name: 'Capture to Inbox' });
    fireEvent.change(capture, { target: { value: 'Keep this unsent title' } });
    expect(bar.getByRole('group', { name: 'Filter planning' })).toBe(filters);
    expect(bar.queryByRole('button', { name: 'Hide capture & filters' })).toBeNull();
    expect(bar.getByRole('textbox', { name: 'Capture to Inbox' })).toBe(capture);
    expect(capture).toHaveProperty('value', 'Keep this unsent title');
    expect(search).toHaveProperty('value', 'library');
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('1');
    expect(document.activeElement).toBe(toggle);
    expect(session.ui.getState().filters.q).toBe('library');
    fireEvent.click(toggle);
    expect(within(filters).getByRole('searchbox')).toHaveProperty('value', 'library');
    fireEvent.click(within(filters).getByRole('button', { name: 'Clear filters (1)' }));
    expect(search).toHaveProperty('value', '');
    expect(document.activeElement).toBe(search);
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(document.activeElement).toBe(toggle);
    expect(within(filters).queryByRole('searchbox')).toBeNull();
    expect(capture).toHaveProperty('value', 'Keep this unsent title');
    expect(session.store.getState().undo).toHaveLength(0);
  });
});

describe('Work toolbar capture seeded from the calendar', () => {
  it('keeps a timed seed and title when expanded, cancelled, then saved through full capture', async () => {
    const { session, container } = await mount('calendar');
    const bar = within(container.querySelector<HTMLElement>('.wd-topbar')!);
    const date = { kind: 'target' as const, precision: 'day' as const, value: '2026-10-22', time: '14:00', end_time: '14:30', tz: 'America/New_York' };
    act(() => { session.ui.setCapture({ text: 'Timed capture', date }); });
    const expand = bar.getByRole('button', { name: 'Status or date…' });
    fireEvent.click(expand);
    const dialog = within(await screen.findByRole('dialog', { name: 'Capture' }));
    expect(dialog.getByRole('textbox', { name: 'Title' })).toHaveProperty('value', 'Timed capture');
    expect(dialog.getByText(/2 PM – 2:30 PM/)).toBeTruthy();
    fireEvent.click(dialog.getByRole('button', { name: 'Cancel' }));
    expect(session.ui.getState().capture).toMatchObject({ text: 'Timed capture', date });
    expect(session.store.getState().undo).toHaveLength(0);
    fireEvent.click(expand);
    const saveDialog = within(await screen.findByRole('dialog', { name: 'Capture' }));
    await act(async () => { fireEvent.click(saveDialog.getByRole('button', { name: 'Save' })); });
    const items = session.store.getState().items.filter((item) => item.title === 'Timed capture');
    expect(items).toHaveLength(1);
    expect(items[0]!.dates).toMatchObject([date]);
    expect(session.ui.getState().capture).toMatchObject({ text: '', date: null });
  });

  it('names the day and the time range, and nothing is saved until the item is captured', async () => {
    const { session } = await mount();
    act(() => { session.ui.setCapture({ date: { kind: 'target', precision: 'day', value: '2026-10-22', time: '14:00', end_time: '15:30', tz: 'America/New_York' } }); });
    const form = screen.getByRole('form', { name: 'Quick capture' });
    expect(within(form).getByText('Target · Thu, Oct 22 · 2–3:30 PM')).toBeTruthy();
    expect(session.store.getState().undo).toHaveLength(0);
    fireEvent.click(within(form).getByRole('button', { name: 'Remove date' }));
    expect(within(form).queryByText(/^Target · /u)).toBeNull();
  });
});

describe.each(['board', 'list'])('Work feedback on %s', (destination) => {
  it.each(['ctrlKey', 'metaKey'] as const)('expires success after eight seconds while %s Undo survives exactly once', async (modifier) => {
    const { session, container } = await mount(destination);
    vi.useFakeTimers();
    await act(async () => {
      reportWrite(session.feedback, await session.store.patch('ex-bike', { horizon: 'later' }), 'Updated bicycle horizon');
    });
    const toasts = within(container.querySelector<HTMLElement>('.hq-toast-list')!);
    expect(toasts.getByRole('button', { name: 'Undo' }).getAttribute('aria-keyshortcuts')).toBe('Control+Z Meta+Z');
    await act(async () => { await vi.advanceTimersByTimeAsync(7999); });
    expect(toasts.getByText('Updated bicycle horizon')).toBeTruthy();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    const leaving = toasts.getByText('Updated bicycle horizon').closest('li')!;
    expect(leaving.getAttribute('data-hq-presence')).toBe('exit');
    expect(leaving.hasAttribute('inert')).toBe(true);
    fireEvent.animationEnd(leaving);
    expect(toasts.queryByText('Updated bicycle horizon')).toBeNull();
    expect(session.store.getState().undo).toHaveLength(1);
    await act(async () => { fireEvent.keyDown(container.querySelector('.wd-domain')!, { key: 'z', [modifier]: true }); });
    const restored = session.store.getState().items.find((item) => item.id === 'ex-bike')!;
    expect(restored.horizon).toBe('someday');
    expect(restored.revision).toBe(3);
    expect(session.store.getState().undo).toHaveLength(0);
    await act(async () => { fireEvent.keyDown(container.querySelector('.wd-domain')!, { key: 'z', [modifier]: true }); });
    expect(session.store.getState().items.find((item) => item.id === 'ex-bike')!.revision).toBe(3);
  });

  it('keeps warning and danger feedback visible past eight seconds', async () => {
    const { session, container } = await mount(destination);
    vi.useFakeTimers();
    act(() => {
      session.feedback.push({ message: 'Unknown save result', tone: 'warning' });
      session.feedback.push({ message: 'Saving is paused', tone: 'danger' });
      session.feedback.push({ message: 'Awaiting confirmation', tone: 'unknown' });
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(16_000); });
    const toasts = within(container.querySelector<HTMLElement>('.hq-toast-list')!);
    expect(toasts.getByText('Unknown save result')).toBeTruthy();
    expect(toasts.getByText('Saving is paused')).toBeTruthy();
    const unknown = toasts.getByRole('group', { name: 'Awaiting confirmation' });
    expect(within(unknown).getByRole('button', { name: 'Check' })).toBeTruthy();
    expect(within(unknown).queryByRole('button', { name: /Retry|Apply/u })).toBeNull();
  });
});
