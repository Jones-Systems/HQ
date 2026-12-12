import { DOMAIN_IDS } from '@hq/contracts';
import { PALETTE_IDS, PALETTE_PRESETS, type PaletteId, type PaletteRole } from '@hq/ui';
import { DESKTOP_DEFAULT_PALETTE } from '../appearance/palette-state';
import { DOMAIN_LABELS } from '../domain-metadata';
import { backChord, domainChord, PALETTE_CHORD, SETTINGS_CHORD, type Chord } from './platform';
import { parseShortcut, type HostCommandLike } from './host-commands';
import type { PaletteGroup, PaletteRow } from './search';

/**
 * A page that opens inside the palette: a row whose title ends with "…" (or the Help row) leads to one. The input row then
 * names the page, the input filters it, and going back returns to the list the user left.
 */
export type PalettePageId = 'palettes' | 'shortcuts';

/**
 * What the shell lends the Dark palette page. `preview` shows a palette without keeping it (null ends the preview); `select`
 * keeps one. While HQ is light a preview shows dark for as long as it lasts, so the colours can be seen at all.
 */
export interface PalettePicker {
  readonly current: PaletteId;
  /** True when HQ is dark right now, before any preview. */
  readonly dark: boolean;
  preview(preset: PaletteId | null): void;
  select(preset: PaletteId): void;
}

export const PAGE_TITLES: Readonly<Record<PalettePageId, string>> = { palettes: 'Dark palette', shortcuts: 'Keyboard shortcuts' };
export const PAGE_PLACEHOLDERS: Readonly<Record<PalettePageId, string>> = { palettes: 'Filter palettes…', shortcuts: 'Filter shortcuts…' };

/** The five colours each palette card shows, (the same ones Settings › Appearance draws). */
const SWATCH_ROLES = ['canvas', 'surface', 'raised', 'accent', 'text'] as const satisfies readonly PaletteRole[];

/** One row per dark palette. Moving over a row previews it; choosing keeps it. */
export function paletteRows(current: PaletteId): PaletteRow[] {
  return PALETTE_IDS.map(id => {
    const preset = PALETTE_PRESETS[id];
    const tags = [id === current ? 'Current' : null, id === DESKTOP_DEFAULT_PALETTE ? 'Default' : null].filter(Boolean).join(' · ');
    return {
      id: `palette:${id}`, title: preset.name, detail: preset.description, action: { type: 'palette', preset: id },
      swatches: SWATCH_ROLES.map(role => preset.colors[role]),
      ...(tags ? { tag: tags } : {}),
    } satisfies PaletteRow;
  });
}

/** The palette a row stands for, or null for any other row. */
export const presetOfRow = (row: PaletteRow | undefined): PaletteId | null => (row?.action.type === 'palette' ? row.action.preset : null);

const known = (title: string, shortcut: Chord | string, detail?: string): PaletteRow => {
  const chord = parseShortcut(shortcut);
  return {
    id: `shortcut:${title}`, title, action: { type: 'none' }, ...(detail ? { detail } : {}),
    ...(chord ? { shortcut: chord } : { shortcutText: String(shortcut) }),
  };
};

/**
 * The read-only list: what HQ itself answers to everywhere, what the palette answers to, and the shortcuts the page on screen
 * registered. It reads the same chords the shell listens for (`platform.ts`), so it cannot drift from what works.
 */
export function shortcutGroups(mac: boolean, host: readonly HostCommandLike[]): PaletteGroup[] {
  const everywhere: PaletteRow[] = [
    known('Open the command palette', PALETTE_CHORD),
    known('Toggle navigation', { mod: true, key: '\\' }, 'Outside text fields'),
    known('Open Settings', SETTINGS_CHORD),
    ...DOMAIN_IDS.map((domain, index) => known(`Go to ${DOMAIN_LABELS[domain]}`, domainChord(index))),
    known('Back to where you were', backChord(mac), 'While a Back button is showing'),
  ];
  const inside: PaletteRow[] = [
    known('Move through the list', '↑ ↓'),
    known('Run or open the highlighted row', 'Enter'),
    known('Show these shortcuts', '?', 'With nothing typed'),
    known('Go back from a page', '←', 'At the start of the input, or Backspace on an empty one'),
    known('Close the palette', 'Esc'),
  ];
  const onPage: PaletteRow[] = host.flatMap(command => command.shortcut === undefined || command.shortcut === ''
    ? [] : [{ ...known(command.title, command.shortcut), id: `shortcut:host:${command.id}` }]);
  return [
    { id: 'shortcuts-everywhere', label: 'Everywhere in HQ', rows: everywhere },
    { id: 'shortcuts-palette', label: 'In the command palette', rows: inside },
    ...(onPage.length > 0 ? [{ id: 'shortcuts-page', label: 'On this page', rows: onPage }] : []),
  ];
}
