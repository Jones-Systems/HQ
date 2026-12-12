import { createPortal } from 'react-dom';
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button, IconButton, InlineNotice, Presence, useToast } from '@hq/ui';
import type { DomainId } from '@hq/contracts';
import { DOMAIN_LABELS } from '../domain-metadata';
import { useDataSources } from '../settings/DataSources';
import type { StoragePort } from '../state';
import {
  activeStep, checklistAction, checklistProgress, evaluateChecklist, isFirstRun, markCelebrated, markUsed, markVisited, ONBOARDING_NARROW_PX,
  HIDE_WELCOME_EVENT, ONBOARDING_CHANGED_EVENT, OPEN_COMMAND_PALETTE_EVENT, OPEN_SETTINGS_EVENT, platformShortcut, readOnboarding, setPanelState, SHOW_WELCOME_EVENT, summarizeSources,
  writeOnboarding, type ChecklistId, type ChecklistItem,
} from './onboarding-state';
import './onboarding.css';

export interface GettingStartedProps {
  readonly dock?: HTMLElement | null;
  readonly storage: StoragePort;
  /** The domain on screen; opening one counts toward the "look around" step. */
  readonly domain: DomainId;
  /** The panel hides while Settings is open, and keeps its state. */
  readonly settingsOpen: boolean;
  /** Go to a domain's destination, the same navigation the rail uses. Opening Settings uses the `hq-open-settings` event instead. */
  readonly onNavigate: (domain: DomainId, destination: string) => void;
  /**
   * A domain that fills the workspace (Design, Wiki) keeps the tray folded unless it was opened this session, the same
   * rule as a narrow workspace, so the tray never takes room from a canvas or a reader.
   */
  readonly fill?: boolean;
  /** Added to the placement anchor. Override `--gs-inset-inline`, `--gs-inset-block` or `--gs-max` here to move or size the panel. */
  readonly className?: string;
}

/** How long "You're all set" stays before the card folds into its pill. */
const ALL_SET_MS = 3200;
const TOAST_ID = 'hq-onboarding-hidden';

const openSettings = (source: 'social' | 'work' | 'wiki') => window.dispatchEvent(new CustomEvent(OPEN_SETTINGS_EVENT, { detail: { source } }));

function Check({ done, progress = false }: { done: boolean; progress?: boolean }) {
  return <span className="gs-check" aria-hidden="true" data-done={done || undefined} data-progress={progress && !done || undefined}>
    <svg viewBox="0 0 16 16" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <circle className="gs-check-ring" cx="8" cy="8" r="6.6" />
      <path className="gs-check-mark" d="m4.9 8.2 2.2 2.2 4-4.4" pathLength="1" />
    </svg>
  </span>;
}

/** Progress as discrete steps, one segment per step. Never a ring or a bar, which read as something still loading. */
function Steps({ done, total }: { done: number; total: number }) {
  return <span className="gs-steps" aria-hidden="true">
    {Array.from({ length: total }, (_, index) => <span key={index} className="gs-step" data-done={index < done || undefined} />)}
  </span>;
}

/**
 * A calm, non-modal first-run tray docked at the bottom of the workspace. It takes its own room in the layout, so it never
 * covers a page, a sidebar or a status line; it never traps focus; and it folds into one slim bar. Progress comes from the
 * shell's data-source state and from what the user has done, and is drawn as steps.
 *
 * Mounting contract:
 * - Render it inside `DataSourcesProvider` (it reads `useDataSources()`), and with the shell's `<ToastViewport />` mounted
 *   somewhere so the Hide confirmation (with Undo) can show.
 * - Render it as a direct child of the workspace column (a flex column that holds the module), after the module. It is an
 *   in-flow row: the module shrinks by its height while it is shown, and by nothing once it is hidden.
 * - Keep it mounted while Settings is open and pass `settingsOpen`: the tray is hidden but keeps its state.
 * - Listens on `window` for `hq-show-welcome` (reopen) and `hq-open-command-palette` (marks the palette step used), and
 *   dispatches `hq-open-settings` (`detail: { source }`) and `hq-open-command-palette` from its checklist.
 */
export function GettingStarted({ dock, storage, domain, settingsOpen, onNavigate, fill = false, className }: GettingStartedProps) {
  const { statuses } = useDataSources();
  const toast = useToast();
  const [onboarding, setOnboarding] = useState(() => readOnboarding(storage));
  const [firstRun] = useState(() => isFirstRun(storage));
  const shortcut = useMemo(() => platformShortcut(typeof navigator === 'undefined' ? '' : navigator.platform), []);
  const titleId = useId();
  const progressId = useId();

  // Persist every change. A refused write leaves the panel working for this session.
  const written = useRef(onboarding);
  useEffect(() => {
    if (written.current === onboarding) return;
    written.current = onboarding; writeOnboarding(storage, onboarding);
    window.dispatchEvent(new Event(ONBOARDING_CHANGED_EVENT));
  }, [storage, onboarding]);

  // Count what the user opens and tries, whether or not the panel is showing.
  useEffect(() => { if (!settingsOpen) setOnboarding(previous => markVisited(previous, domain)); }, [domain, settingsOpen]);
  useEffect(() => {
    const used = () => setOnboarding(previous => markUsed(previous, 'palette'));
    const onKey = (event: globalThis.KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === 'k') used(); };
    window.addEventListener(OPEN_COMMAND_PALETTE_EVENT, used);
    window.addEventListener('keydown', onKey);
    return () => { window.removeEventListener(OPEN_COMMAND_PALETTE_EVENT, used); window.removeEventListener('keydown', onKey); };
  }, []);

  // Narrow workspaces rest as the pill. Hidden (width 0) keeps the last real width, so returning from Settings never flickers.
  const anchor = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = anchor.current;
    if (!element) return;
    const read = () => { const next = element.getBoundingClientRect().width; setWidth(previous => next > 0 ? next : previous ?? 0); };
    read();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(read) : null;
    observer?.observe(element);
    return () => observer?.disconnect();
  }, []);
  const narrow = width !== null && width > 0 && width < ONBOARDING_NARROW_PX;
  // A narrow workspace, and a domain that fills it, rest as the pill. Opening is session-only.
  const resting = narrow || fill;
  const [peek, setPeek] = useState(false);
  // Crossing that threshold in either direction (or changing to another kind of domain) forgets an earlier request to open the card.
  useEffect(() => { setPeek(false); }, [resting]);
  const shown = onboarding.state === 'hidden' ? 'hidden' : resting && !peek ? 'collapsed' : onboarding.state;
  const shownRef = useRef(shown); shownRef.current = shown;

  // Focus: collapsing lands on the pill, expanding on the card, and Hide returns to wherever the user came from.
  const card = useRef<HTMLDivElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const pillRef = useRef<HTMLButtonElement | null>(null);
  const cameFrom = useRef<HTMLElement | null>(null);
  const pendingFocus = useRef<'card' | 'pill' | null>(null);
  const focusInside = () => !!card.current && card.current.contains(document.activeElement);
  useEffect(() => {
    if (pendingFocus.current === 'card' && shown === 'open') { titleRef.current?.focus(); pendingFocus.current = null; }
    if (pendingFocus.current === 'pill' && shown === 'collapsed') { pillRef.current?.focus(); pendingFocus.current = null; }
  });

  const summaries = useMemo(() => summarizeSources(statuses), [statuses]);
  const items = useMemo(() => evaluateChecklist(onboarding, summaries, shortcut), [onboarding, summaries, shortcut]);

  // `known` holds the last answer for items that wait on a source check, so a recheck never un-ticks anything.
  const known = useRef<Partial<Record<ChecklistId, boolean>>>({});
  const [fresh, setFresh] = useState<ReadonlySet<ChecklistId>>(new Set());
  const [announcement, setAnnouncement] = useState('');
  const [celebrating, setCelebrating] = useState(false);
  const progress = checklistProgress(items, known.current);
  const active = activeStep(items, known.current);
  const wasComplete = useRef<boolean | null>(null);
  useEffect(() => {
    const flipped: ChecklistItem[] = [];
    for (const item of items) {
      if (item.done === undefined) continue;
      if (known.current[item.id] === false && item.done) flipped.push(item);
      known.current[item.id] = item.done;
    }
    if (!items.every(item => known.current[item.id] !== undefined)) return;
    const now = checklistProgress(items, known.current);
    if (flipped.length) {
      setFresh(previous => new Set([...previous, ...flipped.map(item => item.id)]));
      setAnnouncement(now.complete ? `You're all set. ${now.done} of ${now.total} complete.` : `${flipped.map(item => item.label).join(', ')}: done. ${now.done} of ${now.total} complete.`);
    }
    // The moment everything becomes done is celebrated once; a profile that already was complete is not.
    if (wasComplete.current === false && now.complete && shownRef.current !== 'hidden') {
      if (shownRef.current === 'open' && !onboarding.celebrated) setCelebrating(true); else setOnboarding(previous => markCelebrated(previous));
    }
    wasComplete.current = now.complete;
  }, [items, onboarding.celebrated]);
  useEffect(() => {
    if (!celebrating) return;
    const timer = window.setTimeout(() => {
      pendingFocus.current = focusInside() ? 'pill' : null;
      setCelebrating(false);
      setOnboarding(previous => markCelebrated(setPanelState(previous, 'collapsed')));
    }, ALL_SET_MS);
    return () => window.clearTimeout(timer);
  }, [celebrating]);

  const collapse = () => {
    pendingFocus.current = focusInside() ? 'pill' : null;
    setPeek(false); setCelebrating(false);
    setOnboarding(previous => celebrating ? markCelebrated(setPanelState(previous, 'collapsed')) : setPanelState(previous, 'collapsed'));
  };
  const expand = useCallback(() => {
    pendingFocus.current = 'card';
    setPeek(true);
    setOnboarding(previous => setPanelState(previous, 'open'));
  }, []);
  const hide = () => {
    const back = cameFrom.current?.isConnected ? cameFrom.current : null;
    setCelebrating(false);
    setOnboarding(previous => setPanelState(previous, 'hidden'));
    // `info`, not `neutral`: same life and guidance, and F1's toast lays out an action beside a glyph.
    toast.show({ id: TOAST_ID, tone: 'info', title: `Getting started hidden — reopen it from ${shortcut} › Show getting started`, action: { label: 'Undo', onAction: expand } });
    back?.focus();
  };
  const hideRef = useRef(hide); hideRef.current = hide;
  useEffect(() => {
    const show = () => { cameFrom.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; expand(); };
    const hideFromSettings = () => hideRef.current();
    window.addEventListener(SHOW_WELCOME_EVENT, show);
    window.addEventListener(HIDE_WELCOME_EVENT, hideFromSettings);
    return () => { window.removeEventListener(SHOW_WELCOME_EVENT, show); window.removeEventListener(HIDE_WELCOME_EVENT, hideFromSettings); };
  }, [expand]);

  const run = (id: ChecklistId) => {
    const action = checklistAction(id, onboarding);
    if (action.type === 'navigate') onNavigate(action.domain, action.destination);
    else if (action.type === 'open-settings') openSettings(action.source);
    else window.dispatchEvent(new CustomEvent(OPEN_COMMAND_PALETTE_EVENT));
  };
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    event.stopPropagation();
    collapse();
  };

  // A source that was set up but didn't answer gets one inline notice; the last list is kept while it folds away.
  const unreachableNow = (['work', 'social'] as const).filter(id => summaries[id].kind === 'unreachable');
  const lastUnreachable = useRef(unreachableNow);
  if (unreachableNow.length) lastUnreachable.current = unreachableNow;
  const unreachable = lastUnreachable.current;
  const count = `${progress.done}/${progress.total}`;

  const launcher = <Presence show={shown === 'collapsed'} motion="collapse" className="gs-pill-slot" initial={firstRun}>
    <button type="button" className={`gs-pill${fresh.size ? ' hq-flash' : ''}${progress.complete ? ' is-complete' : ''}`} ref={pillRef} aria-expanded={false} aria-label={`Getting started · ${count}`} title={`Getting started · ${count}`}
      onClick={expand} onAnimationEnd={event => { if (event.target === event.currentTarget) setFresh(new Set()); }}>
      {dock ? <svg className="gs-ring" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" fill="none" strokeWidth="2">
        <circle cx="10" cy="10" r="7.5" stroke="currentColor" opacity=".35" />
        <circle cx="10" cy="10" r="7.5" pathLength="1" stroke="var(--hq-accent)" strokeDasharray={`${progress.done / progress.total} 1`} transform="rotate(-90 10 10)" />
        <path d="M7 10l2 2 4-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg> : <Steps done={progress.done} total={progress.total} />}
      <span className="gs-pill-label">Getting started · {count}</span>
      <span className="gs-pill-action" aria-hidden="true">Show steps</span>
    </button>
  </Presence>;

  return <div data-docked={dock && shown !== 'open' || undefined} className={className ? `gs-anchor ${className}` : 'gs-anchor'} ref={anchor} hidden={settingsOpen}>
    <div className="hq-sr-only" role="status" aria-live="polite" aria-atomic="true">{announcement}</div>
    {width !== null && <>
      <Presence show={shown === 'open'} motion="collapse" as="section" className="gs-card" initial={firstRun} aria-labelledby={titleId}
        onKeyDown={onKeyDown} onFocusCapture={event => { const from = event.relatedTarget; if (from instanceof HTMLElement && !event.currentTarget.contains(from)) cameFrom.current = from; }}>
        <div className="gs-inner" ref={card}>
          <header className="gs-header">
            <div className="gs-heading">
              <h2 id={titleId} className="gs-title" tabIndex={-1} ref={titleRef}>Welcome to HQ</h2>
              <p className="gs-lede">Design, Social, Work and Wiki in one place. Here's how to get set up.</p>
            </div>
            <div className="gs-progress">
              <Steps done={progress.done} total={progress.total} />
              <span className="gs-count" id={progressId}>{progress.done} of {progress.total}</span>
            </div>
            <IconButton size="sm" label="Collapse getting started" onClick={collapse}
              icon={<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6" /></svg>} />
          </header>
          <Presence show={celebrating} motion="collapse" initial={false}>
            <div className="gs-allset"><Check done /><div><strong>You're all set</strong><span>Reopen this any time from {shortcut} › Show getting started.</span></div></div>
          </Presence>
          <Presence show={!celebrating} motion="collapse" className="gs-body-slot" initial={false}>
            <div className="gs-body">
              <Presence show={unreachableNow.length > 0} motion="collapse" initial={false}>
                <div className="gs-notice">
                  <InlineNotice tone="warning" variant="bar" title={`${unreachable.map(id => DOMAIN_LABELS[id]).join(' and ')} ${unreachable.length > 1 ? 'are' : 'is'} unreachable`}
                    actions={[{ label: 'Open Data sources', onAction: () => openSettings(unreachable[0] ?? 'work') }]}>
                    HQ couldn't reach {unreachable.length > 1 ? 'them' : 'it'} on the last check.
                  </InlineNotice>
                </div>
              </Presence>
              <h3 className="hq-sr-only">Get set up</h3>
              <ol className="gs-checklist">
                {items.map(item => {
                  const done = item.done ?? known.current[item.id] ?? false;
                  const isActive = item.id === active;
                  return <li key={item.id} className={`gs-item${fresh.has(item.id) ? ' is-fresh hq-flash' : ''}${isActive ? ' is-active' : ''}`}
                    data-done={done || undefined} data-active={isActive || undefined} data-progress={item.progress || undefined}
                    onAnimationEnd={event => { if (event.target === event.currentTarget) setFresh(previous => { const next = new Set(previous); next.delete(item.id); return next; }); }}>
                    <Check done={done} progress={item.progress} />
                    <button type="button" className="gs-item-button" onClick={() => run(item.id)} aria-describedby={`${progressId}-${item.id}`}>{item.label}</button>
                    <span className="gs-item-hint" id={`${progressId}-${item.id}`}><span className="hq-sr-only">{done ? 'Done. ' : item.progress ? 'In progress. ' : 'Not done. '}</span>{item.hint}</span>
                    {isActive && <p className="gs-item-blurb">{item.blurb}</p>}
                    {isActive
                      ? <Button size="sm" variant="primary" className="gs-item-action" onClick={() => run(item.id)}>{item.action}</Button>
                      // Another unfinished step: the whole row is its button; this is only the quiet "Set up" the eye looks for.
                      : !done && <span className="gs-item-go" aria-hidden="true">Set up</span>}
                  </li>;
                })}
              </ol>
            </div>
          </Presence>
          <footer className="gs-footer">
            <span className="gs-reopen">Reopen from {shortcut} › Show getting started</span>
            <Button size="sm" variant="ghost" onClick={hide}>Hide</Button>
          </footer>
        </div>
      </Presence>
      {dock ? createPortal(launcher, dock) : launcher}
    </>}
  </div>;
}
