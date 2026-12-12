// Session state that outlives a mount. The shell remounts a domain when the user switches away and back, so the
// in-session history, recent pages, the repository filter and scroll positions live here, created once per Wiki
// view. Memory only: nothing is written to storage, and it ends with the window.

import { NAMESPACES, pageKeyEquals, type PageKey, type WikiNamespace } from '../../contract/src/index.ts';
import { HOME, resolveDestination } from './destinations.ts';
import type { HistoryEntry, NavState } from './history.ts';

export interface WikiSourceChange {
  /** Empty for status changes that leave the configured sources intact. */
  readonly changed: readonly WikiNamespace[];
  readonly configured: readonly WikiNamespace[];
}

function repository(destination: string): WikiNamespace | null {
  const route = resolveDestination(destination);
  if (route.view === 'page') return route.key.namespace;
  return route.view === 'topics' ? route.namespace : null;
}

/** A removed repository has no page to reopen. A replacement can serve the same logical address. */
export function sourceDestination(destination: string, change: WikiSourceChange): string {
  const namespace = repository(destination);
  // Several edits may have happened since the shell last mounted Wiki.
  return namespace && !change.configured.includes(namespace) ? HOME : destination;
}

/** Transient reading position. Dropped with its history entry, even if a new branch revisits the same URL. */
export interface WikiPlace {
  scrollTop: number;
  focusKey?: string;
  repos?: readonly WikiNamespace[];
  topicId?: string;
  topics?: { readonly query: string; readonly choices: ReadonlyMap<string, boolean> };
  graph?: { readonly filter: string; readonly limit: number; readonly origin: number };
  reading?: { readonly offset: number; readonly section: string };
  railScroll?: number;
  linksExpanded?: boolean;
}

export interface RecentPage {
  readonly key: PageKey;
  readonly title: string;
  /** Session clock, ms. */
  readonly at: number;
}

export interface WikiSession {
  afterSourceChange(change: WikiSourceChange): WikiSession;
  /** The last navigation state, restored on remount. Null before the first mount. */
  nav: NavState | null;
  /** The search repository filter. */
  repos: readonly WikiNamespace[];
  /** Pages opened in the reader, most recent first, unique by key. Stable until the next `visit`. */
  recent(): readonly RecentPage[];
  /** Records that the reader showed `key` with `title`. */
  visit(key: PageKey, title: string): void;
  /** A title seen for `key` this session (reader, search hit or backlink), for labels that only have a key. */
  titleOf(key: PageKey): string | undefined;
  rememberTitle(key: PageKey, title: string): void;
  place(entry: HistoryEntry): WikiPlace;
  /** True while the host is failing after content was shown, so the view raises one toast per outage. */
  outage: boolean;
  subscribe(listener: () => void): () => void;
}

export const MAX_RECENT = 12;
const MAX_TITLES = 500;

export function createWikiSession(now: () => number = () => Date.now()): WikiSession {
  return sessionFor(now, [], new Map());
}

function sessionFor(now: () => number, recent: readonly RecentPage[], titles: Map<string, string>): WikiSession {
  const places = new WeakMap<HistoryEntry, WikiPlace>();
  const listeners = new Set<() => void>();
  const id = (key: PageKey): string => `${key.namespace}\u0000${key.path}`;
  const bounded = <K, V>(map: Map<K, V>, max: number): void => {
    while (map.size > max) {
      const oldest = map.keys().next();
      if (oldest.done === true) break;
      map.delete(oldest.value);
    }
  };

  const session: WikiSession = {
    afterSourceChange(change) {
      const retired = (namespace: WikiNamespace) => change.changed.includes(namespace);
      const next = sessionFor(now, recent.filter(({ key }) => !retired(key.namespace)),
        new Map([...titles].filter(([key]) => !change.changed.some(namespace => key.startsWith(`${namespace}\u0000`)))));
      const scope = (repos: readonly WikiNamespace[]) => {
        if (repos.length === NAMESPACES.length) return NAMESPACES;
        const remaining = repos.filter(namespace => !retired(namespace) || change.configured.includes(namespace));
        return repos.length && !remaining.length ? NAMESPACES : remaining;
      };
      next.repos = scope(session.repos);
      const nav = session.nav;
      if (!nav) return next;

      // Never carry over a retired visit's title, ambiguity candidates, reading position or topic choices.
      // Keep the current address for a fresh read and retain both sides of unrelated history.
      const entries: HistoryEntry[] = [];
      let index = 0;
      nav.entries.forEach((entry, position) => {
        const namespace = repository(entry.destination);
        const affected = (namespace && retired(namespace)) || entry.ambiguity?.candidates.some(key => retired(key.namespace));
        if (affected && position !== nav.index) return;
        const visit: HistoryEntry = affected ? { destination: sourceDestination(entry.destination, change) } : entry;
        const last = entries.at(-1);
        if (!last || last.ambiguity || visit.ambiguity || last.destination !== visit.destination) entries.push(visit);
        if (position === nav.index) index = entries.length - 1;
        const place = places.get(entry);
        if (!affected && place) {
          const saved = next.place(visit);
          if (namespace) Object.assign(saved, place);
          if (place.repos) saved.repos = scope(place.repos);
        }
      });
      next.nav = { entries, index, seenProp: nav.seenProp, pending: [] };
      return next;
    },
    nav: null,
    repos: NAMESPACES,
    recent: () => recent,
    visit(key, title) {
      session.rememberTitle(key, title);
      const first = recent[0];
      if (first !== undefined && pageKeyEquals(first.key, key) && first.title === title) return;
      recent = [{ key, title, at: now() }, ...recent.filter((item) => !pageKeyEquals(item.key, key))].slice(0, MAX_RECENT);
      for (const listener of [...listeners]) listener();
    },
    titleOf: (key) => titles.get(id(key)),
    rememberTitle(key, title) {
      titles.delete(id(key));
      titles.set(id(key), title);
      bounded(titles, MAX_TITLES);
    },
    place(entry) {
      const existing = places.get(entry);
      if (existing !== undefined) return existing;
      const place = { scrollTop: 0 };
      places.set(entry, place);
      return place;
    },
    outage: false,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
  return session;
}
