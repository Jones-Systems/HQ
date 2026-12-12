import { useEffect, useRef, useState } from 'react';
import { DOMAIN_IDS, isDestination, type DomainId, type ReferenceEnvelope, type ReferencePort } from '@hq/contracts';
import { DOMAIN_LABELS } from '../domain-metadata';
import { searchWithDesign, type DesignQuickOpen, type SavedMatch, type SavedTarget, type SearchState } from '../design-search';
import { rank } from './match';
import type { CommandAction, PaletteCommand } from './commands';
import type { Chord } from './platform';
import { wikiSearchDestination } from './destinations';

export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_DEBOUNCE_MS = 150;
export const SEARCH_LIMIT = 20;
/** A search that takes longer than this says so in the list; a quicker one never flashes a loading line. */
export const BUSY_DELAY_MS = 300;

const KIND_WORDS: Readonly<Record<string, string>> = {
  item: 'card', draft: 'draft', run: 'run', brand: 'brand', project: 'project', version: 'version', request: 'request', reference: 'reference', page: 'page',
};

/** `Work card`, `Social draft`, `Design project`. Never the entity id. */
export function describeReference(envelope: Pick<ReferenceEnvelope, 'domain' | 'kind'>): string {
  const word = KIND_WORDS[envelope.kind] ?? envelope.kind.replace(/[-_]+/gu, ' ').toLowerCase();
  return `${DOMAIN_LABELS[envelope.domain]} ${word}`;
}

/** One row in the palette, whether it came from a command or a search result. */
export interface PaletteRow {
  readonly id: string;
  readonly title: string;
  readonly detail?: string;
  readonly shortcut?: Chord;
  /** Shown as a single key cap when the shortcut text is not a chord this palette can break into keys. */
  readonly shortcutText?: string;
  /** Present when the row cannot run; it is shown on the row and read out when the row is chosen. */
  readonly disabledReason?: string;
  /** Five colours a palette row draws as a strip. */
  readonly swatches?: readonly string[];
  /** A short word at the end of the row ("Current", "Default"). */
  readonly tag?: string;
  readonly action: CommandAction | { readonly type: 'open-saved'; readonly target: SavedTarget };
}
export interface PaletteGroup {
  readonly id: string;
  readonly label: string;
  readonly rows: readonly PaletteRow[];
}

export const referenceRowId = (envelope: ReferenceEnvelope): string => `result:${envelope.domain}:${envelope.kind}:${envelope.entityId}`;

export interface BuildGroupsInput {
  readonly query: string;
  readonly commands: readonly PaletteCommand[];
  readonly results: readonly ReferenceEnvelope[];
  readonly saved?: readonly SavedMatch[];
  readonly currentDomain: DomainId;
  /** Ids of the commands run most recently, newest first. Listed first on an empty query, and not repeated below. */
  readonly recents?: readonly string[];
}

export const RECENT_GROUP_ID = 'recent';
const toRow = (command: PaletteCommand, id: string = command.id): PaletteRow => ({
  id, title: command.title, action: command.action,
  ...(command.detail ? { detail: command.detail } : {}), ...(command.shortcut ? { shortcut: command.shortcut } : {}),
  ...(command.shortcutText ? { shortcutText: command.shortcutText } : {}), ...(command.disabledReason ? { disabledReason: command.disabledReason } : {}),
});

/**
 * Palette content for a query. Matching commands come first, best match leading; then search results grouped by domain
 * (the current domain first); then a Wiki search fallback. An empty query lists recents first, then the short browse set
 * in a fixed order.
 */
export function buildGroups({ query, commands, results, saved = [], currentDomain, recents = [] }: BuildGroupsInput): PaletteGroup[] {
  const text = query.trim();
  const groups: { id: string; label: string; rows: PaletteRow[] }[] = [];
  const push = (id: string, label: string, row: PaletteRow) => {
    const group = groups.find(entry => entry.id === id) ?? (groups[groups.push({ id, label, rows: [] }) - 1]!);
    group.rows.push(row);
  };
  // With nothing typed, the commands used last come first (only those still available) and are not listed twice.
  const recent = text ? [] : recents.flatMap(id => commands.find(command => command.id === id) ?? []).filter(command => !(command.action.type === 'navigate' && command.detail === 'Current'));
  for (const command of recent) push(RECENT_GROUP_ID, 'Recent', toRow(command, `recent:${command.id}`));
  const shown = new Set(recent.map(command => command.id));
  for (const command of rank(text ? commands : commands.filter(entry => entry.browse && !shown.has(entry.id)), text)) {
    push(command.group, command.groupLabel, toRow(command));
  }
  if (text.length >= SEARCH_MIN_LENGTH) {
    const order = [currentDomain, ...DOMAIN_IDS.filter(domain => domain !== currentDomain)];
    let remaining = SEARCH_LIMIT;
    for (const domain of order) {
      const candidates: (PaletteRow & { keywords?: readonly string[] })[] = [];
      if (domain === 'design') {
        for (const target of saved) {
          const screen = 'versionId' in target;
          candidates.push({
            id: `result:design:saved:${JSON.stringify([target.projectId, screen ? target.versionId : null])}`,
            title: target.title, keywords: target.keywords, action: { type: 'open-saved', target },
            detail: screen ? `${target.projectName} · v${target.ordinal}`
              : target.duplicate ? `Design project (${target.duplicate})` : 'Design project',
          });
        }
      }
      for (const envelope of results) if (envelope.domain === domain) candidates.push({
        id: referenceRowId(envelope), title: envelope.title, detail: describeReference(envelope), action: { type: 'open-reference', envelope },
      });
      const rows = rank(candidates, text).slice(0, remaining);
      for (const row of rows) push(`found:${domain}`, `In ${DOMAIN_LABELS[domain]}`, row);
      remaining -= rows.length;
      if (!remaining) break;
    }
    const destination = wikiSearchDestination(text);
    if (destination !== null && isDestination(destination)) {
      push('search', 'Search', { id: 'search:wiki', title: `Search Wiki for “${text}”`, action: { type: 'navigate', domain: 'wiki', destination } });
    }
  }
  return groups;
}

export const flattenRows = (groups: readonly PaletteGroup[]): PaletteRow[] => groups.flatMap(group => group.rows);

export type { SearchState };
export type SearchStatus = SearchState['status'];
const IDLE: SearchState = { status: 'idle', results: [] };

/**
 * Searches the shell's providers and optional saved Design metadata once the query is long enough. Typing is debounced,
 * a newer query supersedes an older one, and a failing port leaves the palette usable with a `failed` status.
 * Results from the previous query stay until the new ones arrive; `buildGroups` drops the ones that no longer match.
 */
export function useReferenceSearch(references: Pick<ReferencePort, 'find'> | undefined, projectId: string, query: string,
  enabled: boolean, design?: DesignQuickOpen): SearchState {
  const [state, setState] = useState<SearchState>(IDLE);
  const text = query.trim();
  const active = enabled && (references !== undefined || design !== undefined) && text.length >= SEARCH_MIN_LENGTH;
  // The shell may pass a new wrapper each render; only the query and project restart a search.
  const port = useRef(references);
  port.current = references;
  useEffect(() => {
    if (!active) { setState(IDLE); return; }
    const controller = new AbortController();
    setState(previous => ({ status: 'pending', results: previous.results, ...(previous.saved ? { saved: previous.saved } : {}) }));
    const timer = setTimeout(() => {
      if (design) {
        searchWithDesign(design, port.current, projectId, text, SEARCH_LIMIT, controller, setState);
        return;
      }
      port.current?.find(text, { projectId, limit: SEARCH_LIMIT }).then(
        results => { if (!controller.signal.aborted) setState({ status: 'done', results }); },
        () => { if (!controller.signal.aborted) setState({ status: 'failed', results: [] }); },
      );
    }, SEARCH_DEBOUNCE_MS);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [active, projectId, text, design]);
  return active ? state : IDLE;
}
