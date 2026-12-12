import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { PALETTE_PRESETS } from '@hq/ui';
vi.mock('../modules', () => ({ designReferenceReads: { list: vi.fn(async () => []), read: vi.fn(async () => ({ status: 'unavailable' as const })) }, DOMAIN_LABELS: { design: 'Design', social: 'Social', work: 'Work', wiki: 'Wiki' }, MODULES: { design: () => <div>Design stub</div>, wiki: () => <div>Wiki stub</div> }, MODULE_PRESENTATION: { design: 'fill' } }));
import { App } from '../App';
import type { StoragePort } from '../state';
import { PALETTE_KEY } from './palette-state';
import { LIGHT_PALETTE_KEY } from './light-palette';

const root = () => document.documentElement;
const token = (name: string) => root().style.getPropertyValue(name);
function systemDark(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query === '(prefers-color-scheme: dark)' && matches, addEventListener() {}, removeEventListener() {},
  }));
}
function rejectWritesTo(failedKey: string) {
  // Keep the throwing method off happy-dom's shared Storage object. The shell captures this port on mount.
  const storage = window.localStorage;
  vi.stubGlobal('localStorage', {
    getItem: key => storage.getItem(key),
    setItem(key, value) {
      if (key === failedKey) throw new Error('quota');
      storage.setItem(key, value);
    },
  } satisfies StoragePort);
}
function openAppearance() {
  const rail = document.querySelector<HTMLElement>('aside[aria-label="HQ navigation"]')!;
  fireEvent.click(within(rail).getByRole('button', { name: 'Settings' }));
  const cats = document.querySelector<HTMLElement>('nav[aria-label="Settings categories"]')!;
  fireEvent.click(within(cats).getByRole('button', { name: 'Appearance' }));
  return document.querySelector<HTMLElement>('[role="region"][aria-label="Settings page"]')!;
}
/** The colour editor lives behind "Customize colors" and stays closed until it is asked for. */
function openColors(settings: HTMLElement) {
  const toggle = Array.from(settings.querySelectorAll<HTMLButtonElement>('button[aria-expanded]'))
    .find(button => /Customize colors/.test(button.textContent ?? ''));
  if (toggle && toggle.getAttribute('aria-expanded') !== 'true') fireEvent.click(toggle);
  return settings;
}
const buttonWithText = (rootEl: HTMLElement, pattern: string | RegExp) => {
  const match = Array.from(rootEl.querySelectorAll<HTMLButtonElement>('button'))
    .find(button => typeof pattern === 'string' ? button.textContent?.trim() === pattern : pattern.test(button.textContent ?? ''));
  if (!match) throw new Error(`Missing button matching ${pattern}`);
  return match;
};
const darkGroup = (settings: HTMLElement) => settings.querySelector<HTMLElement>('[role="radiogroup"][aria-label="Dark palette"]')!;
const themeGroup = (settings: HTMLElement) => settings.querySelector<HTMLElement>('[role="radiogroup"][aria-label="Color theme"]')!;
const hexField = (settings: HTMLElement, name: string) => settings.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)!;
const editorHead = (settings: HTMLElement) => settings.querySelector<HTMLElement>('.palette-editor-head')!;
const editorSection = (settings: HTMLElement) => settings.querySelector<HTMLElement>('section.palette-editor')!;
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); window.localStorage.clear(); });

it('offers four presets, applies Slate by default in dark mode and switches the actual chrome immediately', () => {
  systemDark(true); window.localStorage.clear();
  render(<App />);
  expect(root().dataset.theme).toBe('dark');
  expect(token('--hq-canvas')).toBe(PALETTE_PRESETS.slate.colors.canvas);
  const settings = openAppearance();
  const group = darkGroup(settings);
  const radios = within(group).getAllByRole('radio');
  expect(radios.map(radio => radio.querySelector('strong')?.textContent)).toEqual(['Slate', 'Warm Graphite', 'Harbor', 'Sage']);
  expect(within(group).getByRole('radio', { checked: true }).textContent).toContain('Slate');
  expect(window.localStorage.getItem(PALETTE_KEY)).toBeNull();

  fireEvent.click(radios[2]!);
  expect(token('--hq-canvas')).toBe(PALETTE_PRESETS.harbor.colors.canvas);
  expect(token('--hq-surface-selected')).toBe(PALETTE_PRESETS.harbor.colors.selected);
  expect(JSON.parse(window.localStorage.getItem(PALETTE_KEY)!).preset).toBe('harbor');
  fireEvent.keyDown(radios[2]!, { key: 'ArrowRight' });
  expect(within(group).getByRole('radio', { checked: true }).textContent).toContain('Sage');
  expect(document.activeElement).toBe(radios[3]);
  // The preview scope carries the palette's own colour roles, not the chrome's.
  const preview = settings.querySelector<HTMLElement>('[data-hq-token-scope]')!;
  expect(preview.style.getPropertyValue('--hq-accent')).toBe(PALETTE_PRESETS.sage.colors.accent);
});

it('keeps a stored light appearance, leaves light tokens generated, and still edits the dark palette', () => {
  systemDark(true); window.localStorage.setItem('hq.appearance.v1', 'light');
  render(<App />);
  expect(root().dataset.theme).toBe('light');
  expect(token('--hq-canvas')).toBe('');
  const settings = openAppearance();
  expect(within(settings).getByText(/HQ is light right now/)).toBeTruthy();
  fireEvent.click(within(darkGroup(settings)).getByRole('radio', { name: /Slate/ }));
  expect(token('--hq-canvas')).toBe('');
  expect(window.localStorage.getItem('hq.appearance.v1')).toBe('light');
  fireEvent.click(within(themeGroup(settings)).getByRole('radio', { name: 'Dark' }));
  expect(token('--hq-canvas')).toBe(PALETTE_PRESETS.slate.colors.canvas);
  fireEvent.click(within(themeGroup(settings)).getByRole('radio', { name: 'Light' }));
  expect(token('--hq-canvas')).toBe('');
  expect(token('--hq-artwork-matte')).toBe('');
});

it('keeps the Appearance page the same height in light and dark: both sentences stay, one is hidden', () => {
  systemDark(true); window.localStorage.setItem('hq.appearance.v1', 'light');
  render(<App />);
  const settings = openAppearance();
  const note = () => settings.querySelector<HTMLElement>('.palette-note')!;
  const lines = () => [...note().querySelectorAll<HTMLElement>('.palette-note-line')].map(line => ({ text: line.textContent, hidden: line.getAttribute('aria-hidden') === 'true' }));
  expect(lines()).toEqual([
    { text: expect.stringContaining('HQ is light right now'), hidden: false },
    { text: expect.stringContaining('HQ is dark right now'), hidden: true },
  ]);
  fireEvent.click(within(themeGroup(settings)).getByRole('radio', { name: 'Dark' }));
  expect(lines().map(line => line.hidden)).toEqual([true, false]);
  expect(lines()).toHaveLength(2);
  // Only the sentence that applies is exposed to assistive technology.
  expect(within(note()).getByText(/HQ is dark right now/, { ignore: '[aria-hidden="true"]' })).toBeTruthy();
});

it('keeps the colour reset available to focus and says why it cannot run until a colour is edited', () => {
  systemDark(true); window.localStorage.setItem(PALETTE_KEY, '{"version":1,"preset":"graphite"}');
  render(<App />);
  const settings = openColors(openAppearance());
  const reset = within(editorHead(settings)).getByRole('button', { name: 'Reset Warm Graphite' });
  expect(reset.hasAttribute('disabled')).toBe(false);
  expect(reset.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(reset.getAttribute('aria-describedby')!)?.textContent).toBe('Warm Graphite has no edits to reset. Change a color below first.');
  fireEvent.click(reset);
  expect(editorSection(settings).querySelector('.palette-confirm')).toBeNull();
  fireEvent.change(hexField(settings, 'Primary button hex value'), { target: { value: '#12ab34' } });
  expect(within(editorHead(settings)).getByRole('button', { name: 'Reset Warm Graphite' }).getAttribute('aria-disabled')).toBeNull();
});

it('edits a colour by picker and hex, keeps the last good value for partial or invalid hex, and resets', () => {
  systemDark(true); window.localStorage.setItem(PALETTE_KEY, '{"version":1,"preset":"graphite"}');
  render(<App />);
  const settings = openColors(openAppearance());
  const hex = hexField(settings, 'Primary button hex value');
  fireEvent.change(hex, { target: { value: '#12' } });
  expect(token('--hq-accent')).toBe(PALETTE_PRESETS.graphite.colors.accent);
  fireEvent.change(hex, { target: { value: '#12ab34' } });
  expect(token('--hq-accent')).toBe('#12AB34');
  fireEvent.change(hex, { target: { value: 'url(x)' } }); fireEvent.blur(hex);
  expect(hex.getAttribute('aria-invalid')).toBe('true');
  expect(token('--hq-accent')).toBe('#12AB34');
  expect(within(hex.closest('.palette-color') as HTMLElement).getByText(/Still using #12AB34/)).toBeTruthy();

  fireEvent.change(settings.querySelector<HTMLInputElement>('input[aria-label="Selected fill color picker"]')!, { target: { value: '#204060' } });
  expect(token('--hq-surface-selected')).toBe('#204060');
  expect(JSON.parse(window.localStorage.getItem(PALETTE_KEY)!).overrides.graphite).toEqual({ accent: '#12AB34', selected: '#204060' });

  fireEvent.click(settings.querySelector<HTMLButtonElement>('button[aria-label="Reset Primary button"]')!);
  expect(token('--hq-accent')).toBe(PALETTE_PRESETS.graphite.colors.accent);
  expect(document.activeElement).toBe(hex);
  fireEvent.click(within(editorHead(settings)).getByRole('button', { name: 'Reset Warm Graphite' }));
  fireEvent.click(within(editorSection(settings).querySelector<HTMLElement>('.palette-confirm')!).getByRole('button', { name: 'Restore original colors' }));
  expect(token('--hq-surface-selected')).toBe(PALETTE_PRESETS.graphite.colors.selected);
  expect(JSON.parse(window.localStorage.getItem(PALETTE_KEY)!).overrides).toEqual({});
});

it('shows low contrast beside a valid custom colour without rewriting it', () => {
  systemDark(true); window.localStorage.setItem(PALETTE_KEY, '{"version":1,"preset":"graphite"}');
  render(<App />);
  const settings = openColors(openAppearance());
  const hex = hexField(settings, 'Text hex value');
  fireEvent.change(hex, { target: { value: '#4A4540' } });
  expect(token('--hq-text')).toBe('#4A4540');
  const row = hex.closest('.palette-color') as HTMLElement;
  expect(row.querySelector('.palette-color-label')?.textContent).toMatch(/^Text · Edited/);
  expect(within(row).getByText(/Low contrast 1\.0:1, needs 4\.5:1/)).toBeTruthy();
});

it('says how well each colour reads, in a word: AAA or AA, or a warning with a shape and what it needs', () => {
  systemDark(true); window.localStorage.setItem(PALETTE_KEY, '{"version":1,"preset":"graphite"}');
  render(<App />);
  const settings = openColors(openAppearance());
  const notes = Array.from(settings.querySelectorAll('.palette-contrast:not(.is-low)')).map(node => node.textContent ?? '');
  expect(notes.length).toBeGreaterThan(5);
  // Every passing pair carries its ratio and a word; text pairs read AAA or AA, edges and indicators read "Meets 3:1".
  for (const note of notes) expect(note).toMatch(/^\d+\.\d:1 · (AAA|AA|Meets 3:1)/);
  expect(notes.some(note => / · AAA/.test(note) || / · AA/.test(note))).toBe(true);
  const hex = hexField(settings, 'Text hex value');
  fireEvent.change(hex, { target: { value: '#4A4540' } });
  const row = hex.closest('.palette-color') as HTMLElement;
  expect(row.querySelector('.palette-color-label')?.textContent).toMatch(/^Text · Edited/);
  const low = row.querySelector('.palette-contrast')!;
  expect(low.classList.contains('is-low')).toBe(true);
  expect(low.textContent).toMatch(/^Low contrast 1\.0:1, needs 4\.5:1/);
});

it('restores per-preset edits after restart and keeps other presets untouched', () => {
  systemDark(true); window.localStorage.setItem(PALETTE_KEY, '{"version":1,"preset":"graphite"}');
  const first = render(<App />);
  let settings = openColors(openAppearance());
  fireEvent.change(hexField(settings, 'Navigation hex value'), { target: { value: '#101010' } });
  fireEvent.click(within(darkGroup(settings)).getByRole('radio', { name: /Slate/ }));
  fireEvent.change(hexField(settings, 'Navigation hex value'), { target: { value: '#202020' } });
  first.unmount();
  expect(token('--hq-nav')).toBe('');

  render(<App />);
  expect(token('--hq-nav')).toBe('#202020');
  settings = openAppearance();
  const group = darkGroup(settings);
  expect(within(group).getByRole('radio', { name: /Slate/ }).textContent).toMatch(/Default · .*\d+ colors? edited/);
  expect(within(group).getByRole('radio', { name: /Warm Graphite/ }).textContent).toMatch(/1 color edited/);
  fireEvent.click(within(group).getByRole('radio', { name: /Warm Graphite/ }));
  expect(token('--hq-nav')).toBe('#101010');
  fireEvent.click(within(group).getByRole('radio', { name: /Harbor/ }));
  expect(token('--hq-nav')).toBe(PALETTE_PRESETS.harbor.colors.nav);
});

it('falls back from a corrupt preference and reports when changes cannot be saved', () => {
  systemDark(true); window.localStorage.setItem(PALETTE_KEY, '{"preset":"neon","overrides":');
  rejectWritesTo(PALETTE_KEY);
  render(<App />);
  expect(token('--hq-canvas')).toBe(PALETTE_PRESETS.slate.colors.canvas);
  expect(window.localStorage.getItem(PALETTE_KEY)).toBe('{"preset":"neon","overrides":');
  const settings = openAppearance();
  openColors(settings);
  fireEvent.blur(hexField(settings, 'Navigation hex value'));
  expect(settings.querySelector('[role="alert"]')).toBeNull();
  fireEvent.click(within(darkGroup(settings)).getByRole('radio', { name: /Sage/ }));
  expect(token('--hq-canvas')).toBe(PALETTE_PRESETS.sage.colors.canvas);
  expect(settings.querySelector('[role="alert"]')?.textContent).toMatch(/could not be saved/);
  expect(window.localStorage.getItem(PALETTE_KEY)).toBe('{"preset":"neon","overrides":');
});

it('edits light colors independently of dark presets, previews the tile and resets only the light overrides', () => {
  systemDark(false);
  window.localStorage.setItem(PALETTE_KEY, '{"version":1,"preset":"graphite","overrides":{"graphite":{"text":"#EFEFEF"}}}');
  const first = render(<App />);
  const settings = openAppearance();
  fireEvent.click(buttonWithText(settings, 'Edit light colors'));
  const field = hexField(settings, 'Light text hex value');
  fireEvent.change(field, { target: { value: '#161923' } });
  expect(token('--hq-text')).toBe('#161923');
  expect(token('--hq-surface')).toBe('');
  expect(token('--hq-artwork-matte')).toBe('');
  const themes = within(themeGroup(settings));
  expect(themes.getByRole('radio', { name: 'Light' }).querySelector<HTMLElement>('.theme-tile-layer')?.style.getPropertyValue('--hq-text')).toBe('#161923');
  fireEvent.click(themes.getByRole('radio', { name: 'Dark' }));
  expect(token('--hq-text')).toBe('#EFEFEF');
  expect(JSON.parse(window.localStorage.getItem(LIGHT_PALETTE_KEY)!)).toEqual({ text: '#161923' });
  fireEvent.click(themes.getByRole('radio', { name: 'Light' }));
  first.unmount();
  render(<App />);
  expect(token('--hq-text')).toBe('#161923');
  const againEl = openAppearance();
  fireEvent.click(buttonWithText(againEl, 'Edit light colors'));
  const reset = within(editorHead(againEl)).getByRole('button', { name: 'Reset light colors' });
  fireEvent.click(reset);
  const restore = within(editorSection(againEl).querySelector<HTMLElement>('.palette-confirm')!).getByRole('button', { name: 'Restore light colors' });
  restore.focus();
  fireEvent.keyDown(restore, { key: 'Escape' });
  expect(document.activeElement).toBe(reset);
  expect(editorSection(againEl).querySelector('.palette-confirm')).toBeNull();
  expect(token('--hq-text')).toBe('#161923');
  fireEvent.click(reset);
  fireEvent.click(within(editorSection(againEl).querySelector<HTMLElement>('.palette-confirm')!).getByRole('button', { name: 'Restore light colors' }));
  expect(document.activeElement).toBe(reset);
  expect(token('--hq-text')).toBe('');
  expect(JSON.parse(window.localStorage.getItem(LIGHT_PALETTE_KEY)!)).toEqual({});
  expect(JSON.parse(window.localStorage.getItem(PALETTE_KEY)!).overrides.graphite).toEqual({ text: '#EFEFEF' });
});

it('keeps unsaved light colors for the session and warns even after a successful dark save', () => {
  systemDark(false);
  window.localStorage.setItem(LIGHT_PALETTE_KEY, '{"text":"#112233"}');
  rejectWritesTo(LIGHT_PALETTE_KEY);
  render(<App />);
  const settingsEl = openAppearance();
  const toggle = buttonWithText(settingsEl, 'Edit light colors');
  fireEvent.click(toggle);
  const field = hexField(settingsEl, 'Light text hex value');
  field.focus();
  fireEvent.change(field, { target: { value: '#161923' } });
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(document.activeElement).toBe(toggle);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(within(darkGroup(settingsEl)).getByRole('radio', { name: /Harbor/ }));
  expect(JSON.parse(window.localStorage.getItem(PALETTE_KEY)!).preset).toBe('harbor');
  expect(window.localStorage.getItem(LIGHT_PALETTE_KEY)).toBe('{"text":"#112233"}');
  expect(token('--hq-text')).toBe('#161923');
  expect(settingsEl.querySelector('[role="alert"]')?.textContent).toMatch(/Light colors could not be saved/);
  expect(screen.getByText('Preferences not saved')).toBeTruthy();
});

it('previews saved swatches and keeps arrow focus when the edited preset opens its editor', () => {
  systemDark(true);
  window.localStorage.setItem(PALETTE_KEY, '{"version":1,"preset":"slate","overrides":{"graphite":{"text":"#EFEFEF"}}}');
  render(<App />);
  const settingsEl = openAppearance();
  const group = within(darkGroup(settingsEl));
  const slate = group.getByRole('radio', { name: /Slate/ });
  const graphite = group.getByRole('radio', { name: /Warm Graphite/ });
  const textSwatch = () => graphite.querySelector<HTMLElement>('.palette-swatches i:last-child')!.style.background;
  const preview = textSwatch();
  expect(preview).toBeTruthy();
  slate.focus();
  fireEvent.keyDown(slate, { key: 'ArrowRight' });
  expect(document.activeElement).toBe(graphite);
  expect(token('--hq-text')).toBe('#EFEFEF');
  expect(textSwatch()).toBe(preview);
  const field = hexField(settingsEl, 'Text hex value');
  field.focus();
  fireEvent.keyDown(field, { key: 'Escape' });
  expect(document.activeElement).toBe(buttonWithText(settingsEl, /Customize colors/));
});
