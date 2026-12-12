// The Wiki view: a sidebar, a top bar (navigation, breadcrumb, search, history) and one scrolling content column over
// home / search / reader / topics / disambiguation. The root owns navigation, keyboard shortcuts and focus; views only
// read through the injected WikiService.

import { createElement as h, useEffect, useId, useLayoutEffect, useReducer, useRef, useState, type ComponentType, type KeyboardEvent as ReactKeyboardEvent, type ReactElement } from 'react';
import { NAMESPACES, type PageKey, type WikiNamespace, type WikiService } from '../../contract/src/index.ts';
import { createWikiCache, type WikiCache } from './cache.ts';
import { buildCrumbs, isTextTarget, shownOf, useSessionTick } from './chrome.ts';
import { Disambiguation } from './common.ts';
import type { ViewCtx, WikiHostAffordances, WikiToastPort, WikiWorkLookup } from './context.ts';
import { HOME, pageDestination, resolveDestination, searchDestination, topicsDestination } from './destinations.ts';
import { Notice } from './feedback.ts';
import { currentEntry, initialNav, navReducer, shellRequestFor, type HistoryEntry } from './history.ts';
import { pageId } from './resources.ts';
import { createWikiSession, type WikiSession } from './session.ts';
import { usableQuery } from './search-data.ts';
import { useWikiStatus } from './status.ts';
import { HomeView } from './view-home.ts';
import { ReaderView } from './view-reader.ts';
import { SearchView } from './view-search.ts';
import { Sidebar } from './view-sidebar.ts';
import { TopBar } from './view-topbar.ts';
import { TopicsView } from './view-topics.ts';

/** Keep page actions in the Wiki, including history entries too long for a saved shell destination. */
export interface WikiNavigation {
  readonly domain: 'wiki';
  readonly current: string | null;
  readonly render: (onChoose: () => void) => ReactElement;
  readonly onHistoryKey: (event: ReactKeyboardEvent) => void;
}

export interface WikiViewProps {
  readonly presentNavigation?: (navigation: WikiNavigation) => () => void;
  readonly findWork?: WikiWorkLookup | null;
  /** `home`, `page/<ns>/<path>`, `search?q=…` or `topics/<ns>`. Anything else shows home with a notice. */
  readonly destination: string;
  readonly appearance: 'light' | 'dark';
  /** A request that the shell persist this destination. The view keeps its own in-session history regardless. */
  readonly navigate: (destination: string) => void;
}

interface WikiRuntime {
  readonly service: WikiService;
  readonly cache: WikiCache;
  readonly session: WikiSession;
  readonly toast: WikiToastPort | null;
  readonly openSettings: (() => void) | null;
}

/** How long a restored scroll position keeps waiting for the content to grow tall enough. */
const RESTORE_MS = 1500;
/** How long focus waits for a newly shown view's heading to appear. */
const HEADING_MS = 4000;

function WikiRoot(props: WikiViewProps & { readonly runtime: WikiRuntime }): ReactElement {
  const { runtime } = props;
  const { service, session } = runtime;
  const destination = typeof props.destination === 'string' ? props.destination : '';
  // History lives in the session so switching domains away and back keeps it.
  const [nav, dispatch] = useReducer(navReducer, destination, (initial: string) => session.nav ?? initialNav(initial));
  useEffect(() => {
    session.nav = nav;
  }, [session, nav]);
  const [repos, setReposState] = useState<readonly WikiNamespace[]>(() => session.repos);
  const setRepos = (update: (previous: readonly WikiNamespace[]) => readonly WikiNamespace[]): void =>
    setReposState((previous) => {
      const next = update(previous);
      session.repos = next;
      return next;
    });
  const [historyOpen, setHistoryOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState<{ readonly message: string; readonly index: number } | null>(null);
  const uid = useId();
  const sidebarId = `${uid}-sidebar`;
  const rootEl = useRef<HTMLDivElement | null>(null);
  const main = useRef<HTMLElement | null>(null);
  const refs = { input: useRef<HTMLInputElement | null>(null), browse: useRef<HTMLButtonElement | null>(null), history: useRef<HTMLButtonElement | null>(null) };
  useSessionTick(session);

  // Re-sync with the shell: a changed `destination` prop is either the echo of our own request or an external navigation.
  const entry = currentEntry(nav);
  const place = session.place(entry);
  // A shell echo can arrive before the old main element unmounts. Its scroll offset belongs to the old visit.
  if (nav.seenProp !== destination) dispatch({ type: 'prop', destination });

  const resolved = resolveDestination(entry.destination);
  const shown = shownOf(entry);
  const contentKey = entry.ambiguity !== undefined ? `ambiguity:${nav.index}` : resolved.view === 'page' ? `page:${pageId(resolved.key)}` : resolved.view === 'topics' ? `topics:${resolved.namespace}` : resolved.view;
  const onSearchPage = entry.ambiguity === undefined && resolved.view === 'search';
  const [draft, setDraft] = useState(() => (shown.view === 'search' ? shown.query : ''));
  const [syncedTo, setSyncedTo] = useState(entry);
  if (syncedTo !== entry) {
    setSyncedTo(entry);
    if (shown.view === 'search') {
      if (usableQuery(draft) !== shown.query) setDraft(shown.query);
    } else if (draft !== '') setDraft('');
  }

  const request = (target: HistoryEntry): void => {
    const shell = shellRequestFor(nav, target);
    if (shell === null) return;
    try {
      props.navigate(shell);
    } catch {
      // The shell refusing a request must not break in-session navigation.
    }
  };
  const remember = (): void => {
    const region = main.current;
    if (region === null) return;
    place.scrollTop = region.scrollTop;
    const focused = region.ownerDocument.activeElement;
    const key = focused && region.contains(focused) ? focused.getAttribute('data-return-key') : null;
    if (key !== null) place.focusKey = key;
    else delete place.focusKey;
    if (onSearchPage) place.repos = repos;
  };
  const go = (target: HistoryEntry, replace = false): void => {
    remember();
    request(target);
    if (replace) {
      session.place(target).scrollTop = place.scrollTop;
      dispatch({ type: 'replace', entry: target });
      return;
    }
    const typed = onSearchPage ? usableQuery(draft) : null;
    const previous = typed === null ? null : searchDestination(typed);
    if (previous !== null && previous !== entry.destination) {
      const from = { destination: previous };
      Object.assign(session.place(from), place);
      dispatch({ type: 'go', entry: target, from });
    } else dispatch({ type: 'go', entry: target });
  };
  const goTo = (target: string | null, replace = false): void => {
    if (target === null) setNotice({ message: 'That link cannot be opened.', index: nav.index });
    else go({ destination: target }, replace);
  };
  const move = (index: number): void => {
    const target = nav.entries[index];
    if (target === undefined || index === nav.index) return;
    setHistoryOpen(false);
    setSidebarOpen(false);
    remember();
    const scope = session.place(target).repos;
    if (scope !== undefined) setRepos(() => scope);
    request(target);
    dispatch({ type: 'jump', index });
  };

  const status = useWikiStatus(runtime);
  const ctx: ViewCtx = {
    service,
    status,
    cache: runtime.cache,
    session,
    place,
    findWork: props.findWork ?? null,
    back: nav.index > 0 ? () => move(nav.index - 1) : null,
    focusSearch: () => {
      refs.input.current?.focus();
      refs.input.current?.select();
    },
    toast: runtime.toast,
    openSettings: runtime.openSettings,
    openHome: () => go({ destination: HOME }),
    openPage: (key: PageKey) => goTo(pageDestination(key)),
    openSearch: (query, options) => {
      const namespace = options?.namespace;
      if (namespace !== undefined) setRepos(() => [namespace]);
      else if (!onSearchPage && repos.length === 0) setRepos(() => NAMESPACES);
      goTo(searchDestination(query), options?.replace === true);
    },
    openTopics: (namespace: WikiNamespace, topicId) => {
      const destination = topicsDestination(namespace);
      if (destination === null || topicId === undefined) return goTo(destination);
      const target = { destination };
      session.place(target).topicId = topicId;
      go(target);
    },
    openAmbiguity: (label, candidates) => go({ destination: entry.destination, ambiguity: { label, candidates } }),
  };

  const toggleRepo = (namespace: WikiNamespace): void =>
    setRepos((previous) => (previous.includes(namespace) ? previous.filter((item) => item !== namespace) : NAMESPACES.filter((item) => item === namespace || previous.includes(item))));
  const selectAllRepos = (): void => setRepos(() => NAMESPACES);

  const closeSidebar = (): void => {
    setSidebarOpen(false);
    refs.browse.current?.focus();
  };

  const onHistoryKey = (event: ReactKeyboardEvent): void => {
    if (event.defaultPrevented || event.nativeEvent.isComposing || isTextTarget(event.target)
      || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const next = event.key === 'ArrowLeft' ? nav.index - 1 : event.key === 'ArrowRight' ? nav.index + 1 : -1;
    if (next < 0 || next >= nav.entries.length) return;
    // At a history edge the shell's bubbling ReturnPill listener keeps ownership.
    event.preventDefault();
    move(next);
  };

  useLayoutEffect(() => props.presentNavigation?.({
    domain: 'wiki',
    current: shown.view === 'search' || shown.view === 'ambiguity' ? null : contentKey,
    render: (onChoose) => h(Sidebar, { ctx, id: sidebarId, status, shown, open: false, hosted: true, onClose: onChoose }),
    onHistoryKey,
  }));

  // Shortcuts live on the window only while the Wiki is mounted, and only act while it is visible.
  const keys = useRef({ historyOpen: false, sidebarOpen: false, closeHistory: () => {}, closeSidebar: () => {} });
  keys.current = {
    historyOpen,
    sidebarOpen,
    closeHistory: () => {
      setHistoryOpen(false);
      refs.history.current?.focus();
    },
    closeSidebar,
  };
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const root = rootEl.current;
      if (root === null || root.closest('[hidden], [inert]') !== null || event.defaultPrevented || event.isComposing) return;
      if (event.target instanceof Element && event.target.closest('dialog, [role="dialog"], [aria-modal="true"]') !== null && !root.contains(event.target)) return;
      const k = keys.current;
      const typing = isTextTarget(event.target);
      if (event.key === 'Escape') {
        if (k.historyOpen) {
          event.preventDefault();
          k.closeHistory();
        } else if (k.sidebarOpen) {
          event.preventDefault();
          k.closeSidebar();
        }
      } else if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !typing) {
        event.preventDefault();
        if (k.sidebarOpen) k.closeSidebar();
        if (k.historyOpen) k.closeHistory();
        refs.input.current?.focus();
        refs.input.current?.select();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // The handler reads everything through `keys` and the refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // A resize can turn the drawer into a persistent sidebar while it is open.
  useEffect(() => {
    const root = rootEl.current;
    if (!sidebarOpen || !root) return undefined;
    root.querySelector<HTMLElement>('.wiki-sidebar [aria-current="page"], .wiki-sidebar [data-within="true"]')?.focus();
    if (!root.querySelector('.wiki-sidebar')?.contains(root.ownerDocument.activeElement)) {
      root.querySelector<HTMLElement>('.wiki-sidebar button')?.focus();
    }
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) => {
      if (entry && entry.contentRect.width >= 840) setSidebarOpen(false);
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [sidebarOpen]);

  // After navigating, focus moves to the new view's heading (never on first mount). While the view is still loading its
  // heading, focus rests on the content region and moves once the heading appears, unless the user has moved on.
  const arrived = useRef(false);
  useEffect(() => {
    if (!arrived.current) {
      arrived.current = true;
      return undefined;
    }
    const region = main.current;
    if (region === null) return undefined;
    const label = (heading: HTMLElement): void => {
      if (heading.id === '') heading.id = `${uid}-heading`;
      region.setAttribute('aria-labelledby', heading.id);
    };
    const focusIn = (heading: HTMLElement): void => {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    };
    const first = (): HTMLElement | null => region.querySelector<HTMLElement>('h1:not([data-provisional]), h2');
    const restore = (): void => {
      const control = place.focusKey === undefined ? undefined : Array.from(region.querySelectorAll<HTMLElement>('[data-return-key]'))
        .find((item) => item.dataset.returnKey === place.focusKey);
      if (control !== undefined) control.focus({ preventScroll: true });
      else {
        const heading = first();
        if (heading !== null) focusIn(heading);
      }
    };
    const found = first();
    if (found !== null) {
      label(found);
      restore();
      return undefined;
    }
    region.focus({ preventScroll: true });
    const observer = new MutationObserver(() => {
      const heading = first();
      if (heading === null) return;
      observer.disconnect();
      label(heading);
      if (region.ownerDocument.activeElement === region) restore();
    });
    observer.observe(region, { childList: true, subtree: true });
    const timer = setTimeout(() => observer.disconnect(), HEADING_MS);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
    // `contentKey` names the view; replacing the search destination while typing must not steal focus.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nav.index, contentKey]);

  // Back and Forward bring the saved scroll position back once the content is tall enough to reach it.
  useEffect(() => {
    const region = main.current;
    const target = place.scrollTop;
    if (region === null) return undefined;
    const apply = (): boolean => {
      if (region.scrollHeight - region.clientHeight < target) return false;
      region.scrollTop = target;
      return true;
    };
    if (apply()) return undefined;
    const observer = new MutationObserver(() => {
      if (apply()) observer.disconnect();
    });
    observer.observe(region, { childList: true, subtree: true });
    const timer = setTimeout(() => observer.disconnect(), RESTORE_MS);
    return () => {
      observer.disconnect();
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place, contentKey]);

  let body: ReactElement;
  if (entry.ambiguity !== undefined) {
    body = h(Disambiguation, { ctx, label: entry.ambiguity.label, candidates: entry.ambiguity.candidates });
  } else if (resolved.view === 'page') {
    body = h(ReaderView, { ctx, pageKey: resolved.key });
  } else if (resolved.view === 'search') {
    body = h(SearchView, { ctx, query: resolved.query, draft, repos, allRepos: NAMESPACES, toggleRepo, selectAllRepos });
  } else if (resolved.view === 'topics') {
    body = h(TopicsView, { ctx, namespace: resolved.namespace });
  } else {
    body = h(HomeView, { ctx, notice: resolved.notice, status });
  }

  return h(
    'div',
    { ref: rootEl, className: 'wiki-view', role: 'region', 'aria-label': 'Wiki', 'data-appearance': props.appearance === 'dark' ? 'dark' : 'light',
      'data-sidebar': props.presentNavigation ? 'hosted' : sidebarOpen ? 'open' : 'closed', onKeyDown: onHistoryKey },
    h(
      'div',
      { className: 'wiki-frame' },
      props.presentNavigation ? null : h(Sidebar, { ctx, id: sidebarId, status, shown, open: sidebarOpen, onClose: closeSidebar }),
      !props.presentNavigation && sidebarOpen ? h('div', { className: 'wiki-scrim', 'aria-hidden': true, title: 'Close navigation', onClick: closeSidebar }) : null,
      h(TopBar, {
        ctx,
        crumbs: buildCrumbs(shown, session, ctx),
        entries: nav.entries,
        index: nav.index,
        onBack: () => move(nav.index - 1),
        onForward: () => move(nav.index + 1),
        onJump: move,
        draft,
        setDraft,
        repos,
        suggest: !onSearchPage,
        onSearch: (query) => ctx.openSearch(query, { replace: onSearchPage }),
        historyOpen,
        setHistoryOpen,
        sidebarOpen,
        sidebarId,
        onBrowse: props.presentNavigation ? null : () => {
          setHistoryOpen(false);
          if (sidebarOpen) closeSidebar();
          else setSidebarOpen(true);
        },
        refs,
      }),
      notice !== null && notice.index === nav.index
        ? h('div', { className: 'wiki-flash' }, h(Notice, { tone: 'warning', variant: 'bar', title: notice.message, live: 'polite', data: { 'data-notice': 'action' } }))
        : null,
      h(
        'main',
        {
          key: `${nav.index}/${contentKey}`,
          className: 'wiki-main wiki-scroll wiki-enter',
          ref: main,
          tabIndex: -1,
          onScroll: (event) => { place.scrollTop = event.currentTarget.scrollTop; },
        },
        body,
      ),
    ),
  );
}

/** Wraps a host port so a throwing host can never break the view. */
function guardToast(port: WikiToastPort | null | undefined): WikiToastPort | null {
  if (port === null || port === undefined) return null;
  const call = (name: keyof WikiToastPort) => (...args: unknown[]): unknown => {
    try {
      return (port[name] as (...a: unknown[]) => unknown).apply(port, args);
    } catch {
      return undefined;
    }
  };
  return { info: call('info'), success: call('success'), warning: call('warning'), error: call('error'), dismiss: call('dismiss') };
}

function guardAction(action: (() => void) | null | undefined): (() => void) | null {
  if (typeof action !== 'function') return null;
  return () => {
    try {
      action();
    } catch {
      // The shell refusing a request must not break the view.
    }
  };
}

/**
 * Builds the Wiki view over an injected, read-only WikiService and optional host affordances. The response cache and
 * session state are created here, once, so they outlive remounts of the returned component.
 */
export function createWikiView(service: WikiService, affordances: WikiHostAffordances = {}): ComponentType<WikiViewProps> {
  const runtime: WikiRuntime = {
    service,
    cache: createWikiCache(),
    session: createWikiSession(),
    toast: guardToast(affordances.toast),
    openSettings: guardAction(affordances.openSettings),
  };
  function WikiView(props: WikiViewProps): ReactElement {
    return h(WikiRoot, { ...props, runtime });
  }
  WikiView.displayName = 'WikiView';
  return WikiView;
}
