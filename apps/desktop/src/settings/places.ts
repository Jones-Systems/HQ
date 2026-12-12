import type { SettingsCategory } from './categories';

/**
 * Places inside Settings the command palette can open, beyond the rows it already reaches (Social, Work and Local Wiki sources,
 * Appearance). Each opens its category, scrolls the named row into view, puts focus on that row's heading and plays the
 * kit's `hq-flash` on it once. A place without an anchor opens the category and stops at its heading.
 */
export type SettingsPlaceId =
  | 'projects' | 'updates' | 'theme' | 'dark-palette' | 'customize-colors' | 'wiki-repositories' | 'projects-folder' | 'jones-connection' | 'update-preferences';

export interface SettingsPlace {
  readonly id: SettingsPlaceId;
  readonly title: string;
  readonly category: SettingsCategory;
  /** The element id of the row to arrive at, or null for the category's own heading. */
  readonly anchor: string | null;
  readonly keywords: readonly string[];
}

export const SETTINGS_PLACES: readonly SettingsPlace[] = [
  { id: 'projects', title: 'Projects & Jones', category: 'projects', anchor: null, keywords: ['jones'] },
  { id: 'updates', title: 'Updates', category: 'updates', anchor: null, keywords: ['version'] },
  { id: 'theme', title: 'Color theme', category: 'appearance', anchor: 'settings-anchor-theme', keywords: ['light'] },
  { id: 'dark-palette', title: 'Dark palette settings', category: 'appearance', anchor: 'settings-anchor-dark-palette', keywords: ['palette'] },
  { id: 'customize-colors', title: 'Customize colors', category: 'appearance', anchor: 'settings-anchor-customize', keywords: ['hex'] },
  { id: 'wiki-repositories', title: 'Wiki repositories', category: 'wiki', anchor: 'settings-wiki', keywords: ['repository'] },
  { id: 'projects-folder', title: 'Local projects folder', category: 'projects', anchor: 'settings-anchor-projects-folder', keywords: ['directory'] },
  { id: 'jones-connection', title: 'Jones connection', category: 'projects', anchor: 'settings-anchor-jones', keywords: ['environment'] },
  { id: 'update-preferences', title: 'Update preferences', category: 'updates', anchor: 'settings-anchor-update-preferences', keywords: ['automatic'] },
];

export const placeOf = (target: unknown): SettingsPlace | null => SETTINGS_PLACES.find(place => place.id === target) ?? null;
