// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PALETTE_PRESETS } from '@hq/ui';
import { buildCommands } from './commands';
import { TestShell, workProvider } from './test-shell';
import type { HostCommandLike } from './host-commands';
import { BUSY_DELAY_MS, SEARCH_DEBOUNCE_MS } from './search';

beforeEach(() => { document.documentElement.setAttribute('data-hq-motion', 'reduce'); });
afterEach(() => { cleanup(); document.body.innerHTML = ''; document.documentElement.removeAttribute('data-hq-motion'); vi.useRealTimers(); });

const ctrlK = () => fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
const combobox = () => screen.getByRole('combobox') as HTMLInputElement;
const keys = (key: string, init: KeyboardEventInit = {}) => fireEvent.keyDown(combobox(), { key, ...init });
const type = (value: string) => fireEvent.change(combobox(), { target: { value } });
const palette = () => screen.getByTestId('palette').textContent;
const options = () => screen.getAllByRole('option').map(option => option.textContent);
const openDarkPalette = () => { ctrlK(); type('dark palette'); keys('Enter'); };

describe('the Dark palette page', () => {
  it('is offered only when the shell lends a picker, and says which palette is on', () => {
    const { unmount } = render(<TestShell initial={{ domain: 'work' }} />);
    ctrlK(); type('dark palette');
    expect(screen.queryByRole('option', { name: /Dark palette…/u })).toBeNull();
    unmount(); cleanup();
    render(<TestShell initial={{ domain: 'work' }} palettes={{ dark: true }} />);
    ctrlK(); type('dark palette');
    expect(screen.getByRole('option', { name: /Dark palette…/u }).textContent).toContain(PALETTE_PRESETS.graphite.name);
  });

  it('opens inside the palette: a chip names the page, each palette shows five colours, and arriving changes nothing', () => {
    render(<TestShell initial={{ domain: 'work' }} palettes={{ dark: true }} />);
    openDarkPalette();
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();
    expect(document.querySelector('.hq-palette-scope')!.textContent).toBe('Dark palette');
    expect(combobox().getAttribute('aria-label')).toBe('Filter dark palette');
    expect(screen.getAllByRole('option')).toHaveLength(4);
    expect(document.querySelectorAll('.hq-palette-option').length).toBe(4);
    for (const option of document.querySelectorAll('.hq-palette-option')) expect(option.querySelectorAll('.hq-palette-swatches i')).toHaveLength(5);
    const current = screen.getByRole('option', { name: new RegExp(PALETTE_PRESETS.graphite.name, 'u') });
    expect(current.getAttribute('aria-selected')).toBe('true');
    expect(current.textContent).toContain('Current');
    expect(current.textContent).not.toContain('Default');
    expect(screen.getByRole('option', { name: /Slate/ }).textContent).toContain('Default');
    expect(palette()).toBe('kept graphite');
  });

  it('previews with the arrow keys without keeping anything, and Enter keeps the one highlighted', () => {
    render(<TestShell initial={{ domain: 'work' }} palettes={{ dark: true }} />);
    openDarkPalette();
    keys('ArrowDown');
    const next = screen.getAllByRole('option').find(option => option.getAttribute('aria-selected') === 'true')!.textContent!;
    expect(palette()).toMatch(/^trying /u);
    expect(next).not.toContain('Current');
    const name = [PALETTE_PRESETS.slate, PALETTE_PRESETS.graphite, PALETTE_PRESETS.harbor, PALETTE_PRESETS.sage].find(preset => next.startsWith(preset.name))!;
    expect(palette()).toBe(`trying ${name.id}`);
    keys('Enter');
    // The palette closes; the preview ends and the choice is what stays.
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(palette()).toBe(`kept ${name.id}`);
  });

  it('puts the palette back on Escape, and on going back', () => {
    render(<TestShell initial={{ domain: 'work' }} palettes={{ dark: true }} />);
    openDarkPalette();
    keys('ArrowDown'); keys('ArrowDown');
    expect(palette()).toMatch(/^trying /u);
    keys('Escape');
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
    expect(palette()).toBe('kept graphite');
    // Backspace on an empty input goes back to the list and ends the preview, leaving the palette open.
    openDarkPalette();
    keys('ArrowDown');
    expect(palette()).toMatch(/^trying /u);
    keys('Backspace');
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();
    expect(document.querySelector('.hq-palette-scope')).toBeNull();
    expect(palette()).toBe('kept graphite');
    expect(combobox().getAttribute('aria-label')).toBe('Search HQ or run a command');
  });

  it('goes back with ← at the start of the input, and filters while text is typed', () => {
    render(<TestShell initial={{ domain: 'work' }} palettes={{ dark: true }} />);
    openDarkPalette();
    type('har');
    expect(options()).toHaveLength(1);
    expect(options()[0]).toContain(PALETTE_PRESETS.harbor.name);
    // With text in the field Backspace edits it; it does not leave the page.
    keys('Backspace');
    expect(document.querySelector('.hq-palette-scope')).not.toBeNull();
    type('zz');
    expect(screen.getByText('Nothing here matches “zz”')).toBeTruthy();
    type('');
    keys('ArrowLeft');
    expect(document.querySelector('.hq-palette-scope')).toBeNull();
  });

  it('says that the palette applies when HQ is dark, and previews in dark while HQ is light', () => {
    render(<TestShell initial={{ domain: 'work' }} palettes={{ dark: false }} />);
    openDarkPalette();
    expect(screen.getByText(/Applies when HQ is dark/u)).toBeTruthy();
    expect(palette()).toBe('kept graphite');
    keys('ArrowDown');
    expect(palette()).toMatch(/^trying /u);
    keys('Escape');
    expect(palette()).toBe('kept graphite');
  });

  it('does not show that note while HQ is dark', () => {
    render(<TestShell initial={{ domain: 'work' }} palettes={{ dark: true }} />);
    openDarkPalette();
    expect(screen.queryByText(/Applies when HQ is dark/u)).toBeNull();
  });

  it('closing the palette with the pointer ends a preview', () => {
    render(<TestShell initial={{ domain: 'work' }} palettes={{ dark: true }} />);
    openDarkPalette();
    keys('ArrowDown');
    expect(palette()).toMatch(/^trying /u);
    fireEvent.mouseDown(document.querySelector('.hq-palette-layer')!);
    expect(palette()).toBe('kept graphite');
  });
});

describe('the Keyboard shortcuts page', () => {
  const host: HostCommandLike[] = [
    { id: 'view.zoom', title: 'Zoom to fit', group: 'View', shortcut: 'Mod+0', run: vi.fn() },
    { id: 'view.plain', title: 'Plain command', group: 'View', run: vi.fn() },
  ];

  it('opens with ? when nothing is typed, lists what HQ answers to, and never runs a row', () => {
    render(<TestShell initial={{ domain: 'work' }} hostCommands={host} />);
    ctrlK();
    keys('?');
    expect(document.querySelector('.hq-palette-scope')!.textContent).toBe('Keyboard shortcuts');
    expect(combobox().value).toBe('');
    const groups = within(screen.getByRole('listbox')).getAllByRole('group').map(group => group.firstElementChild!.textContent);
    expect(groups).toEqual(['Everywhere in HQ', 'In the command palette', 'On this page']);
    const text = screen.getByRole('listbox').textContent!;
    expect(text).toContain('Open the command palette');
    expect(text).toContain('Go to Wiki');
    expect(text).toContain('Zoom to fit');
    expect(text).not.toContain('Plain command');
    keys('Enter');
    expect(screen.getByTestId('location').textContent).toBe('work:home');
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();
    keys('ArrowLeft');
    expect(document.querySelector('.hq-palette-scope')).toBeNull();
  });

  it('is also reached from the Help group, and ? is an ordinary character once something is typed', () => {
    render(<TestShell initial={{ domain: 'work' }} />);
    ctrlK();
    const event = keys('?');
    expect(event).toBe(false); // handled: the "?" is not typed
    keys('Escape');
    ctrlK();
    type('venue');
    expect(keys('?')).toBe(true);
    expect(document.querySelector('.hq-palette-scope')).toBeNull();
    type('keyboard shortcuts'); keys('Enter');
    expect(document.querySelector('.hq-palette-scope')!.textContent).toBe('Keyboard shortcuts');
  });

  it('does not search records while a page is open', () => {
    const find = vi.fn(async () => []);
    render(<TestShell initial={{ domain: 'work' }} providers={[workProvider([], find)]} />);
    ctrlK(); keys('?'); type('venue');
    expect(find).not.toHaveBeenCalled();
  });
});

describe('a slow search and an empty one', () => {
  it('says what it is searching only after a short delay, and the line goes when the results arrive', async () => {
    vi.useFakeTimers();
    let release: (value: never[]) => void = () => undefined;
    const find = vi.fn(() => new Promise<never[]>(resolve => { release = resolve; }));
    render(<TestShell initial={{ domain: 'work' }} providers={[workProvider([], find)]} searchedDomains={['work', 'wiki']} />);
    ctrlK(); type('venue');
    act(() => { vi.advanceTimersByTime(BUSY_DELAY_MS - 20); });
    expect(screen.queryByText(/Searching Work and Wiki/u)).toBeNull();
    act(() => { vi.advanceTimersByTime(40); });
    expect(screen.getByText(/Searching Work and Wiki…/u)).toBeTruthy();
    // It is a still line, not an option: the list never offers it to choose.
    expect(screen.getAllByRole('option').every(option => !/Searching/u.test(option.textContent ?? ''))).toBe(true);
    await act(async () => { release([]); await Promise.resolve(); });
    expect(screen.queryByText(/Searching Work and Wiki/u)).toBeNull();
  });

  it('names the sources that were not searched, from the shell’s derived status', async () => {
    vi.useFakeTimers();
    render(<TestShell initial={{ domain: 'work' }} providers={[workProvider([])]} searchedDomains={['work', 'wiki']}
      searchGaps={['Work is unreachable, so its cards were not searched.', 'Local Wiki is still indexing, so some pages may be missing.']} />);
    ctrlK(); type('zzqx');
    await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
    const status = screen.getByText('Nothing in HQ matches “zzqx”').closest('[role="status"]') as HTMLElement;
    expect(status.textContent).toContain('Nothing in HQ matches “zzqx”');
    expect(status.textContent).toContain('Searched places, commands, Settings, Work cards and Wiki pages.');
    expect(status.textContent).toContain('Work is unreachable, so its cards were not searched.');
    expect(status.textContent).toContain('Local Wiki is still indexing, so some pages may be missing.');
  });

  it('says nothing about coverage when every searched source is ready', async () => {
    vi.useFakeTimers();
    render(<TestShell initial={{ domain: 'work' }} providers={[workProvider([])]} searchedDomains={['work']} searchGaps={[]} />);
    ctrlK(); type('zzqx');
    await act(async () => { await vi.advanceTimersByTimeAsync(SEARCH_DEBOUNCE_MS); });
    const status = screen.getByText('Nothing in HQ matches “zzqx”').closest('[role="status"]') as HTMLElement;
    expect(status.querySelectorAll('p')).toHaveLength(2);
  });
});

describe('the empty list', () => {
  it('lists Continue first when there is somewhere to go back to, then the page’s own commands, then Go to', () => {
    const groups = buildCommands({ domain: 'work', settingsOpen: false, appearance: 'system', back: { label: 'Wiki' }, mac: false, host: [{ id: 'a', title: 'Do a thing', group: 'View', run: vi.fn() }] })
      .filter(command => command.browse).map(command => command.groupLabel);
    expect([...new Set(groups)].slice(0, 3)).toEqual(['Continue', 'View', 'Go to']);
  });

  it('never offers a recent that is the place you are already on', () => {
    const storage = { getItem: (key: string) => (key === 'hq.palette.recents.v1' ? JSON.stringify(['go:work', 'go:wiki']) : null), setItem: vi.fn() };
    render(<TestShell initial={{ domain: 'work' }} storage={storage} />);
    ctrlK();
    const recent = within(screen.getByRole('listbox')).queryByRole('group', { name: 'Recent' });
    if (recent) expect(within(recent).queryByRole('option', { name: /^Work/u })).toBeNull();
  });
});
