import { DOMAIN_IDS, type Appearance, type DomainId, type ReferenceEnvelope } from '@hq/contracts';
import type { PaletteId } from '@hq/ui';
import { DOMAIN_LABELS } from '../domain-metadata';
import { SOURCE_NAMES, type DataSource } from '../services/data-source-status';
import { backChord, domainChord, SETTINGS_CHORD, type Chord } from './platform';
import { sectionDestinations, type SectionDestination } from './destinations';
import { HOST_GROUP_FALLBACK, hostGroupId, parseShortcut, type HostCommandLike } from './host-commands';
import type { PalettePageId } from './pages';
import { CATEGORIES } from '../settings/categories';
import { SETTINGS_PLACES, type SettingsPlaceId } from '../settings/places';

/** `window` events other lanes use to talk to the palette and the welcome screen. */
export const OPEN_PALETTE_EVENT = 'hq-open-command-palette';
export const SHOW_WELCOME_EVENT = 'hq-show-welcome';

export type SettingsTarget = DataSource | 'appearance' | SettingsPlaceId | null;

export type CommandAction =
  | { readonly type: 'navigate'; readonly domain: DomainId; readonly destination?: string }
  | { readonly type: 'settings'; readonly target: SettingsTarget }
  | { readonly type: 'appearance'; readonly value: Appearance }
  | { readonly type: 'welcome' }
  | { readonly type: 'back' }
  /** Opens a page inside the palette. The palette stays open. */
  | { readonly type: 'page'; readonly page: PalettePageId }
  /** Keeps a dark palette (a row on the Dark palette page). */
  | { readonly type: 'palette'; readonly preset: PaletteId }
  /** A row that only informs (the Keyboard shortcuts page). Choosing it does nothing. */
  | { readonly type: 'none' }
  | { readonly type: 'open-reference'; readonly envelope: ReferenceEnvelope }
  /** A command a module registered with the shell; `id` is looked up among the registered commands when it runs. */
  | { readonly type: 'host'; readonly id: string };

/** What running a command may do. The shell supplies these; the palette never touches shell state directly. */
export interface PaletteEffects {
  navigate(domain: DomainId, destination?: string): void;
  openSettings(target: SettingsTarget): void;
  setAppearance(value: Appearance): void;
  showWelcome(): void;
  back(): void;
  selectPalette(preset: PaletteId): void;
  openReference(envelope: ReferenceEnvelope): void;
  runHost(id: string): void;
}

export function runAction(action: CommandAction, effects: PaletteEffects): void {
  switch (action.type) {
    case 'navigate': effects.navigate(action.domain, action.destination); break;
    case 'settings': effects.openSettings(action.target); break;
    case 'appearance': effects.setAppearance(action.value); break;
    case 'welcome': effects.showWelcome(); break;
    case 'back': effects.back(); break;
    case 'palette': effects.selectPalette(action.preset); break;
    case 'page': case 'none': break; // Handled by the palette itself: it stays open and no shell state changes.
    case 'open-reference': effects.openReference(action.envelope); break;
    case 'host': effects.runHost(action.id); break;
  }
}

export interface PaletteCommand {
  readonly id: string;
  readonly title: string;
  /** Stable group id; the label is `groupLabel`. */
  readonly group: string;
  readonly groupLabel: string;
  /** Muted text after the title, for example `Current`. */
  readonly detail?: string;
  readonly keywords: readonly string[];
  readonly shortcut?: Chord;
  /** Text to show for a shortcut that does not parse as a chord. */
  readonly shortcutText?: string;
  /** Listed but not runnable; this says why and how to enable it. */
  readonly disabledReason?: string;
  /** False hides the command until the user types, so the empty palette stays short. */
  readonly browse: boolean;
  readonly action: CommandAction;
}

export interface CommandContext {
  readonly domain: DomainId;
  readonly settingsOpen: boolean;
  readonly appearance: Appearance;
  readonly back: { readonly label: string } | null;
  readonly mac: boolean;
  /** The name of the selected dark palette, shown on the "Dark palette…" row. */
  readonly paletteName?: string;
  /** What modules have registered with the shell, in registration order. */
  readonly host?: readonly HostCommandLike[];
  readonly designPlaces?: readonly SectionDestination[];
}

const APPEARANCE_CHOICES: readonly { value: Appearance; title: string; keywords: readonly string[] }[] = [
  { value: 'light', title: 'Light', keywords: ['theme', 'bright', 'day'] },
  { value: 'dark', title: 'Dark', keywords: ['theme', 'night'] },
  { value: 'system', title: 'Follow system', keywords: ['theme', 'auto', 'automatic', 'device', 'os'] },
];

const SETTINGS_COMMANDS: readonly { id: string; title: string; target: SettingsTarget; keywords: readonly string[]; shortcut?: Chord }[] = [
  { id: 'settings:open', title: 'Open Settings', target: null, keywords: ['preferences', 'options', 'configure'], shortcut: SETTINGS_CHORD },
  { id: 'settings:sources', title: 'Data sources', target: null, keywords: ['services', 'connections', 'addresses', 'setup', 'set up'] },
  { id: 'settings:social', title: `${SOURCE_NAMES.social} data source`, target: 'social', keywords: ['service', 'connection', 'address'] },
  { id: 'settings:work', title: `${SOURCE_NAMES.work} data source`, target: 'work', keywords: ['service', 'connection', 'address', 'planner'] },
  { id: 'settings:wiki', title: `${SOURCE_NAMES.wiki} source`, target: 'wiki', keywords: ['repository', 'connection', 'knowledge', 'wiki'] },
  { id: 'settings:appearance', title: 'Appearance settings', target: 'appearance', keywords: ['theme', 'colors', 'colours', 'palette'] },
];

/**
 * Every command the palette can run. The shell supplies where the user is and what is available; this stays pure so
 * the set can be tested without a DOM. Destinations come from `destinations.ts`, which reuses each module's route code.
 */
export function buildCommands(context: CommandContext): PaletteCommand[] {
  const commands: PaletteCommand[] = [];
  if (context.back) {
    commands.push({
      id: 'go:back', title: `Back to ${context.back.label}`, group: 'continue', groupLabel: 'Continue', keywords: ['return', 'previous', 'back'],
      shortcut: backChord(context.mac), browse: true, action: { type: 'back' },
    });
  }
  // Commands the on-screen module registered with the shell. They are the page's own verbs, so they stay in the browse set.
  const seen = new Set<string>(commands.map(command => command.id));
  for (const host of context.host ?? []) {
    const id = `host:${host.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const chord = host.shortcut === undefined ? null : parseShortcut(host.shortcut);
    const group = host.group?.trim() || HOST_GROUP_FALLBACK;
    commands.push({
      id, title: host.title, group: hostGroupId(host.group), groupLabel: group, keywords: [...(host.keywords ?? []), group],
      browse: true, action: { type: 'host', id: host.id },
      ...(chord ? { shortcut: chord } : typeof host.shortcut === 'string' && host.shortcut ? { shortcutText: host.shortcut } : {}),
      ...(host.disabledReason ? { disabledReason: host.disabledReason } : {}),
    });
  }
  DOMAIN_IDS.forEach((domain, index) => {
    const here = !context.settingsOpen && domain === context.domain;
    commands.push({
      id: `go:${domain}`, title: DOMAIN_LABELS[domain], group: 'go', groupLabel: 'Go to', keywords: ['go to', 'open', 'switch', 'domain'],
      browse: true, action: { type: 'navigate', domain },
      // The domain you are in is tagged and has no shortcut: pressing it would change nothing.
      ...(here ? { detail: 'Current' } : { shortcut: domainChord(index) }),
    });
  });
  // The current domain's sections come first, so an ambiguous name ("Calendar", "Review") means the one the user is in.
  for (const domain of [context.domain, ...DOMAIN_IDS.filter(other => other !== context.domain)]) {
    // The mounted chrome already registered the full set of callbacks, including its fixed modes.
    if (domain === 'design' && context.designPlaces && context.host?.some(command => command.id.startsWith('design.section:'))) continue;
    const places = domain === 'design' && context.designPlaces ? context.designPlaces : sectionDestinations(domain);
    for (const section of places) {
      commands.push({
        id: `section:${domain}:${section.destination}`, title: section.label, group: `section:${domain}`, groupLabel: DOMAIN_LABELS[domain],
        keywords: [DOMAIN_LABELS[domain], 'go to', 'open', ...section.keywords], browse: domain === context.domain,
        action: { type: 'navigate', domain, destination: section.destination },
      });
    }
  }
  for (const item of SETTINGS_COMMANDS) {
    commands.push({
      id: item.id, title: item.title, group: 'settings', groupLabel: 'Settings', keywords: ['settings', ...item.keywords],
      browse: item.id === 'settings:open' || item.id === 'settings:sources' || item.id === 'settings:appearance',
      action: { type: 'settings', target: item.target }, ...(item.shortcut ? { shortcut: item.shortcut } : {}),
    });
  }
  for (const choice of APPEARANCE_CHOICES) {
    commands.push({
      id: `appearance:${choice.value}`, title: choice.title, group: 'appearance', groupLabel: 'Appearance', keywords: ['appearance', 'color', 'mode', ...choice.keywords],
      browse: true, action: { type: 'appearance', value: choice.value }, ...(choice.value === context.appearance ? { detail: 'Current' } : {}),
    });
  }
  // A title ending in "…" opens a page inside the palette instead of running something.
  if (context.paletteName !== undefined) {
    commands.push({
      id: 'appearance:palette', title: 'Dark palette…', group: 'appearance', groupLabel: 'Appearance',
      keywords: ['appearance', 'theme', 'colors', 'colours', 'palette', 'slate', 'graphite', 'harbor', 'sage', 'dark'],
      browse: true, action: { type: 'page', page: 'palettes' }, detail: context.paletteName,
    });
  }
  // Places inside Settings. Last in the list, so on a tie the older commands win. Each is found by name, says where it lives ("Settings › Appearance"), and opens its row.
  for (const place of SETTINGS_PLACES) {
    const category = CATEGORIES.find(item => item.id === place.category)!.label;
    commands.push({
      id: `settings:${place.id}`, title: place.title, group: 'settings', groupLabel: 'Settings', detail: `Settings › ${category}`,
      keywords: ['settings', ...place.keywords], browse: false, action: { type: 'settings', target: place.id },
    });
  }
  commands.push({
    id: 'help:welcome', title: 'Show getting started', group: 'help', groupLabel: 'Help',
    keywords: ['welcome', 'tour', 'onboarding', 'first run', 'setup', 'set up', 'guide', 'help'], browse: true, action: { type: 'welcome' },
  });
  commands.push({
    id: 'help:shortcuts', title: 'Keyboard shortcuts', group: 'help', groupLabel: 'Help',
    keywords: ['keys', 'keyboard', 'hotkeys', 'chords', 'help', 'shortcuts'], browse: true, action: { type: 'page', page: 'shortcuts' },
  });
  return commands;
}
