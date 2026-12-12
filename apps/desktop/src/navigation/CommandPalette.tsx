import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react';
import { InlineNotice, PALETTE_PRESETS, Presence } from '@hq/ui';
import type { Appearance, DomainId, ProjectContext, ReferencePort } from '@hq/contracts';
import type { DesignQuickOpen } from '../design-search';
import { DOMAIN_LABELS } from '../domain-metadata';
import type { StoragePort } from '../state';
import { buildCommands, OPEN_PALETTE_EVENT, runAction, SHOW_WELCOME_EVENT, type PaletteEffects, type SettingsTarget } from './commands';
import { describeLocation, type SectionDestination } from './destinations';
import type { HostCommandLike } from './host-commands';
import { chordKeys, currentPlatformIsMac, PALETTE_CHORD } from './platform';
import { PAGE_PLACEHOLDERS, PAGE_TITLES, paletteRows, presetOfRow, shortcutGroups, type PalettePageId, type PalettePicker } from './pages';
import { rank } from './match';
import { isRecentable, readRecents, rememberCommand, writeRecents } from './recents';
import { BUSY_DELAY_MS, buildGroups, flattenRows, SEARCH_MIN_LENGTH, useReferenceSearch, type PaletteGroup, type PaletteRow } from './search';
import { modalDialogOpen, resolveShellShortcut } from './shortcuts';
import './navigation.css';

export interface CommandPaletteProps {
  /** The domain on screen, and the remembered destination of each domain. */
  readonly domain: DomainId;
  readonly destinations: Readonly<Record<DomainId, string>>;
  readonly settingsOpen: boolean;
  readonly projectId: string;
  readonly appearance: Appearance;
  /** The shell's reference port. */
  readonly references?: Pick<ReferencePort, 'find' | 'open'>;
  /** Owned by the same Design composition as the mounted Projects section. */
  readonly designQuickOpen?: { source: DesignQuickOpen; context: ProjectContext };
  /** Present while a reference return frame is active. Adds a "Back to …" command. */
  readonly returnFrame?: { readonly label: string; readonly onBack: () => void } | null;
  /** Go to a domain, optionally to a destination inside it. Same effect as the rail button plus a destination. */
  readonly onNavigate: (domain: DomainId, destination?: string) => void;
  readonly onOpenSettings: (target: SettingsTarget) => void;
  readonly onAppearance: (value: Appearance) => void;
  /** Commands the on-screen module registered with the shell (`useRegisteredCommands()` in `@hq/ui`). Listed grouped, with shortcuts. */
  readonly hostCommands?: readonly HostCommandLike[];
  readonly designPlaces?: readonly SectionDestination[];
  /** Where the commands used last are kept (ids only). Without it recents last for the session. */
  readonly storage?: StoragePort;
  /** Override platform detection (⌘ versus Ctrl). */
  readonly mac?: boolean;
  /** Lends the "Dark palette…" page its live preview. Without it that row is not offered. */
  readonly palettePicker?: PalettePicker;
  /** Which domains the reference search covers, for the loading line ("Searching Work and Wiki…") and the no-results text. */
  readonly searchedDomains?: readonly DomainId[];
  /** What the search could not cover right now, one sentence each, from the shell's derived status. Shown when nothing matched. */
  readonly searchGaps?: readonly string[];
}

const PAGE_SIZE = 6;
const noSubscription = () => () => {};
const noSource = () => 'unavailable' as const;

/** After a command runs, keep a keyboard user in the page: if focus was lost with the old view, move it to the workspace. */
let settleTimer: number | undefined;
function settleFocus(): void {
  const check = () => {
    if (typeof document === 'undefined') return;
    const active = document.activeElement;
    if (active && active !== document.body && active.isConnected) return;
    const main = document.querySelector<HTMLElement>('main, [role="main"]');
    if (!main) return;
    if (!main.hasAttribute('tabindex')) main.setAttribute('tabindex', '-1');
    main.focus({ preventScroll: true });
  };
  window.clearTimeout(settleTimer);
  window.requestAnimationFrame(check);
  settleTimer = window.setTimeout(check, 400);
}

/**
 * The HQ-wide command palette: Ctrl/⌘K in every domain and in Settings, or the `hq-open-command-palette` window event.
 * It does not open when a module already handled the key or another modal dialog is open. Everything it knows and does
 * arrives through props, so the shell stays the only owner of navigation state.
 */
export function CommandPalette(props: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const source = props.designQuickOpen?.source;
  const session = useSyncExternalStore(source?.subscribe ?? noSubscription, source?.snapshot ?? noSource, noSource);
  const mac = useMemo(() => props.mac ?? currentPlatformIsMac(), [props.mac]);
  const openRef = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  // The commands used last; read once, kept for the session even when storage refuses the write.
  const [recents, setRecents] = useState<readonly string[]>(() => readRecents(props.storage));
  const remember = useCallback((id: string) => {
    setRecents(previous => {
      const next = rememberCommand(previous, id);
      if (next !== previous) writeRecents(props.storage, next);
      return next;
    });
  }, [props.storage]);

  const show = useCallback(() => {
    if (openRef.current) return;
    opener.current = document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null;
    openRef.current = true;
    setOpen(true);
  }, []);
  const close = useCallback(() => {
    if (!openRef.current) return;
    openRef.current = false;
    setOpen(false);
    const element = opener.current;
    opener.current = null;
    if (element?.isConnected) element.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (openRef.current) return;
      if (resolveShellShortcut(event, { mac, modalOpen: modalDialogOpen() })?.type !== 'palette') return;
      event.preventDefault();
      show();
    };
    const onRequest = () => { if (!modalDialogOpen()) show(); };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener(OPEN_PALETTE_EVENT, onRequest);
    return () => { window.removeEventListener('keydown', onKeyDown); window.removeEventListener(OPEN_PALETTE_EVENT, onRequest); };
  }, [mac, show]);

  return <Presence show={open} motion="fade" className="hq-palette-layer"
    onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
    <PaletteSurface key={JSON.stringify([props.projectId, session])} {...props} mac={mac} open={open} recents={recents} onRemember={remember} isOpen={() => openRef.current} onClose={close} />
  </Presence>;
}

interface SurfaceProps extends CommandPaletteProps {
  readonly mac: boolean;
  readonly open: boolean;
  readonly recents: readonly string[];
  readonly onRemember: (id: string) => void;
  readonly isOpen: () => boolean;
  readonly onClose: () => void;
}

const baseId = (row: PaletteRow): string => (row.id.startsWith('recent:') ? row.id.slice('recent:'.length) : row.id);

function PaletteSurface({ domain, destinations, settingsOpen, projectId, appearance, references, designQuickOpen, returnFrame, onNavigate, onOpenSettings, onAppearance, hostCommands, designPlaces, recents, onRemember, mac, open, isOpen, onClose, palettePicker, searchedDomains, searchGaps }: SurfaceProps) {
  const uid = useId();
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  /** Why the chosen row did not run, read out once; cleared as soon as the user types or moves. */
  const [notice, setNotice] = useState('');
  /** The page open inside the palette, or null for the list. A page filters with the same input and goes back with ← or Backspace. */
  const [page, setPage] = useState<PalettePageId | null>(null);
  const [pageDirection, setPageDirection] = useState<'in' | 'out'>('in');
  const hostRef = useRef(hostCommands);
  hostRef.current = hostCommands;
  const input = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const search = useReferenceSearch(references, projectId, page ? '' : query, open, designQuickOpen?.source);
  const opening = useRef<AbortController | null>(null);
  const [openMessage, setOpenMessage] = useState('');
  const cancelOpen = () => {
    opening.current?.abort();
    opening.current = null;
    setOpenMessage('');
  };
  useLayoutEffect(() => {
    setOpenMessage('');
    return () => { opening.current?.abort(); opening.current = null; };
  }, [open, designQuickOpen?.source]);
  const text = query.trim();

  const commands = useMemo(
    () => buildCommands({ domain, settingsOpen, appearance, back: returnFrame ? { label: returnFrame.label } : null, mac, host: hostCommands ?? [], designPlaces, ...(palettePicker ? { paletteName: PALETTE_PRESETS[palettePicker.current].name } : {}) }),
    [domain, settingsOpen, appearance, returnFrame?.label, mac, hostCommands, designPlaces, palettePicker?.current],
  );
  const groups = useMemo((): PaletteGroup[] => {
    if (!page) return buildGroups({ query, commands, results: search.results, saved: search.saved, currentDomain: domain, recents });
    // A page filters its own rows with the same words the list matches on.
    const base: PaletteGroup[] = page === 'palettes' ? [{ id: 'palettes', label: PAGE_TITLES.palettes, rows: paletteRows(palettePicker?.current ?? 'graphite') }] : shortcutGroups(mac, hostCommands ?? []);
    const word = query.trim();
    return word ? base.map(group => ({ ...group, rows: rank(group.rows, word) })).filter(group => group.rows.length > 0) : base;
  }, [page, query, commands, search.results, search.saved, domain, recents, palettePicker?.current, mac, hostCommands]);
  const rows = useMemo(() => flattenRows(groups), [groups]);
  const activeIndex = Math.max(0, rows.findIndex(row => row.id === activeId));
  const active: PaletteRow | undefined = rows[activeIndex];
  const optionId = (index: number) => `${uid}-option-${index}`;

  useEffect(() => { if (open) input.current?.focus({ preventScroll: true }); }, [open]);
  // Moving over a palette previews it; leaving the page, closing the palette or pressing Escape puts back the one that was on.
  const pickerRef = useRef(palettePicker); pickerRef.current = palettePicker;
  const activePreset = page === 'palettes' && open ? presetOfRow(active) : null;
  const [tried, setTried] = useState(false);
  useEffect(() => { if (activePreset && activePreset !== palettePicker?.current) setTried(true); }, [activePreset, palettePicker?.current]);
  // Arriving on the page changes nothing (it opens on the palette that is on); the first move to another starts the preview.
  const previewed = activePreset && (tried || activePreset !== palettePicker?.current) ? activePreset : null;
  useEffect(() => { pickerRef.current?.preview(previewed); }, [previewed]);
  useEffect(() => { if (!open) pickerRef.current?.preview(null); }, [open]);
  // Focus that escapes the dialog (a click on the page behind it, a script) is pulled back while the palette is open.
  useEffect(() => {
    const keepFocus = (event: FocusEvent) => {
      if (isOpen() && event.target instanceof Node && !panel.current?.contains(event.target)) input.current?.focus({ preventScroll: true });
    };
    document.addEventListener('focusin', keepFocus);
    return () => document.removeEventListener('focusin', keepFocus);
  }, [isOpen]);
  useEffect(() => {
    if (!active) return;
    if (activeIndex === 0 && list.current) list.current.scrollTop = 0;
    document.getElementById(optionId(activeIndex))?.scrollIntoView?.({ block: 'nearest' });
  }, [active?.id, activeIndex]);

  const effects: PaletteEffects = {
    navigate: onNavigate,
    openSettings: onOpenSettings,
    setAppearance: onAppearance,
    showWelcome: () => { window.dispatchEvent(new CustomEvent(SHOW_WELCOME_EVENT)); },
    back: () => { returnFrame?.onBack(); },
    selectPalette: preset => { palettePicker?.select(preset); },
    openReference: envelope => {
      const destination = destinations[domain];
      references?.open(envelope, { label: describeLocation(domain, destination), to: { domain, destination } });
    },
    runHost: id => { hostRef.current?.find(command => command.id === id)?.run(); },
  };
  // Close first so focus is back on the opener (and the shell records it as Settings' return target) before the action runs.
  // A command that cannot run stays listed with its reason: choosing it says why and keeps the palette open.
  const enterPage = (next: PalettePageId) => {
    setPageDirection('in'); setPage(next); setQuery(''); setNotice(''); setTried(false);
    // The Dark palette page opens on the palette that is on, so arriving changes nothing until an arrow key moves.
    setActiveId(next === 'palettes' && palettePicker ? `palette:${palettePicker.current}` : null);
  };
  const leavePage = () => {
    palettePicker?.preview(null);
    setPageDirection('out'); setPage(null); setQuery(''); setNotice(''); setActiveId(null); setTried(false);
  };
  const run = (row: PaletteRow) => {
    if (row.action.type === 'open-saved') {
      if (!designQuickOpen || opening.current || !isOpen()) return;
      const request = new AbortController();
      opening.current = request;
      setOpenMessage('Opening in Projects…');
      void designQuickOpen.source.open(designQuickOpen.context, row.action.target, request.signal).then(() => {
        if (request.signal.aborted || !isOpen()) return;
        opening.current = null;
        onClose();
        onNavigate('design', 'projects/projects');
        settleFocus();
      }, () => {
        if (request.signal.aborted || !isOpen()) return;
        opening.current = null;
        setOpenMessage('Could not open this selection. Check Projects and try again.');
      });
      return;
    }
    cancelOpen();
    if (row.disabledReason) { setNotice(`${row.title} is unavailable. ${row.disabledReason}`); return; }
    if (row.action.type === 'page') { enterPage(row.action.page); return; }
    if (row.action.type === 'none') return;
    const id = baseId(row);
    if (isRecentable(id)) onRemember(id);
    onClose(); runAction(row.action, effects); settleFocus();
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return; }
    if (event.key === 'Tab') { event.preventDefault(); return; } // The input is the only tab stop; focus stays in the dialog.
    const resolved = resolveShellShortcut(event.nativeEvent, { mac, modalOpen: false });
    if (resolved?.type === 'palette') { event.preventDefault(); onClose(); return; }
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // A page goes back with ← at the start of the input, or Backspace on an empty one. "?" with nothing typed opens the shortcuts.
    const field = event.target instanceof HTMLInputElement ? event.target : null;
    if (page && ((event.key === 'Backspace' && query === '') || (event.key === 'ArrowLeft' && field?.selectionStart === 0 && field.selectionEnd === 0))) { event.preventDefault(); leavePage(); return; }
    if (!page && event.key === '?' && query === '') { event.preventDefault(); enterPage('shortcuts'); return; }
    const count = rows.length;
    const move = (index: number) => { event.preventDefault(); cancelOpen(); setNotice(''); if (count > 0) setActiveId(rows[index]!.id); };
    switch (event.key) {
      case 'ArrowDown': move((activeIndex + 1) % Math.max(count, 1)); break;
      case 'ArrowUp': move((activeIndex - 1 + count) % Math.max(count, 1)); break;
      case 'PageDown': move(Math.min(count - 1, activeIndex + PAGE_SIZE)); break;
      case 'PageUp': move(Math.max(0, activeIndex - PAGE_SIZE)); break;
      case 'Home': if (!event.shiftKey) move(0); break;
      case 'End': if (!event.shiftKey) move(count - 1); break;
      case 'Enter': event.preventDefault(); if (active) run(active); break;
    }
  };

  const found = rows.filter(row => row.id !== 'search:wiki').length;
  const searching = !page && search.status === 'pending';
  const settled = !searching;
  const empty = text.length > 0 && found === 0 && (page !== null || text.length < SEARCH_MIN_LENGTH || search.status === 'done');
  const gap = search.gaps?.join(' ');
  const summary = settled ? `${found} ${found === 1 ? 'result' : 'results'}` : '';
  // A slow search says so in the list, after a short delay so a quick one never flashes it. Places and commands never wait.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!searching) { setSlow(false); return; }
    const timer = window.setTimeout(() => setSlow(true), BUSY_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [searching]);
  const domains = designQuickOpen && typeof designQuickOpen.source.snapshot() !== 'number'
    ? searchedDomains?.filter(entry => entry !== 'design') : searchedDomains;
  const searched = domains && domains.length > 0 ? domains : null;
  const searchedNames = searched ? searched.map(entry => DOMAIN_LABELS[entry]) : [];
  const joined = (names: readonly string[]) => (names.length <= 1 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);
  const recordWords = searched ? searched.map(entry => (entry === 'work' ? 'Work cards' : entry === 'wiki' ? 'Wiki pages' : `${DOMAIN_LABELS[entry]} items`)) : [];
  const searchedLine = page ? 'Nothing on this page matches. Backspace goes back to the list.'
    : text.length < SEARCH_MIN_LENGTH ? `Searched places, commands and Settings.${searched ? ` Type two or more characters to search ${joined(recordWords)} too.` : ''}`
      : `Searched ${joined(['places', 'commands', 'Settings', ...recordWords])}.`;

  let index = -1;
  return <div ref={panel} className="hq-palette hq-enter-scale" role="dialog" aria-modal={open ? 'true' : undefined} aria-label="Command palette" onKeyDown={onKeyDown}>
    <div className="hq-palette-inputrow">
      {page && <span className="hq-palette-scope">{PAGE_TITLES[page]}</span>}
      <input ref={input} className="hq-palette-input" role="combobox" aria-expanded="true" aria-haspopup="listbox" aria-autocomplete="list"
        aria-controls={`${uid}-list`} aria-activedescendant={active ? optionId(activeIndex) : undefined} aria-label={page ? `Filter ${PAGE_TITLES[page].toLowerCase()}` : 'Search HQ or run a command'}
        placeholder={page ? PAGE_PLACEHOLDERS[page] : 'Search HQ or run a command…'} value={query} spellCheck={false} autoComplete="off"
        onChange={event => { cancelOpen(); setQuery(event.target.value); setActiveId(null); setNotice(''); }} />
    </div>
    {page === 'palettes' && palettePicker && !palettePicker.dark && <p className="hq-palette-note">Applies when HQ is dark. Moving over a palette shows it in dark; Esc puts light back.</p>}
    {empty && <div className="hq-palette-empty" role="status">
      <p className="hq-palette-empty-title">{page || gap ? `Nothing here matches “${text}”` : `Nothing in HQ matches “${text}”`}</p>
      {gap ? <p className="hq-palette-empty-gap">{gap}</p> : <p>{searchedLine}</p>}
      {!page && text.length >= SEARCH_MIN_LENGTH && (searchGaps ?? []).map(line => <p key={line} className="hq-palette-empty-gap">{line}</p>)}
    </div>}
    {!empty && gap && <p className="hq-palette-note" role="status">{gap}</p>}
    {openMessage && <p className="hq-palette-note" role="status">{openMessage}</p>}
    {/* Keep the focus in the input when a row is pressed; the click handler still runs. */}
    <div ref={list} id={`${uid}-list`} key={page ?? 'list'} className="hq-palette-list" role="listbox" aria-label={page ? PAGE_TITLES[page] : 'Commands and results'}
      data-page-motion={page || pageDirection === 'out' ? pageDirection : undefined} onMouseDown={event => event.preventDefault()}>
      {groups.map(group => {
        const labelId = `${uid}-group-${group.id}`;
        return <div key={group.id} role="group" aria-labelledby={labelId} className="hq-palette-group">
          <div id={labelId} className="hq-palette-group-label">{group.label}</div>
          {group.rows.map(row => {
            index++;
            const at = index;
            const detail = row.disabledReason ?? row.detail;
            return <div key={row.id} id={optionId(at)} role="option" aria-selected={at === activeIndex} aria-disabled={row.disabledReason ? 'true' : undefined}
              className="hq-palette-option" aria-describedby={row.disabledReason ? `${optionId(at)}-reason` : undefined}
              onMouseMove={() => { if (row.id !== active?.id) setActiveId(row.id); }} onClick={() => run(row)}>
              {row.swatches && <span className="hq-palette-swatches" aria-hidden="true">{row.swatches.map(color => <i key={color} style={{ background: color }} />)}</span>}
              <span className="hq-palette-title">{row.title}</span>
              {detail && <span className={row.disabledReason ? 'hq-palette-detail hq-palette-reason' : 'hq-palette-detail'} id={row.disabledReason ? `${optionId(at)}-reason` : undefined}>{detail}</span>}
              {row.tag && <span className="hq-palette-tag">{row.tag}</span>}
              {row.action.type === 'page' && <span className="hq-palette-chevron" aria-hidden="true">›</span>}
              {(row.shortcut || row.shortcutText) && <span className="hq-palette-keys">{(row.shortcut ? chordKeys(row.shortcut, mac) : [row.shortcutText!]).map(key => <kbd key={key}>{key}</kbd>)}</span>}
            </div>;
          })}
        </div>;
      })}
      {slow && <div className="hq-palette-pending" role="presentation"><span aria-hidden="true">◌</span> {searched ? `Searching ${joined(searchedNames)}…` : 'Searching…'}</div>}
    </div>
    {search.status === 'failed' && <InlineNotice tone="warning" variant="bar" live="polite" title="Search is unavailable">Commands still work. Try again in a moment.</InlineNotice>}
    <div className="hq-palette-status" aria-hidden="true">
      {searching ? <span className="hq-palette-searching">Searching…</span>
        : page ? <span className="hq-palette-hints"><kbd>↑</kbd><kbd>↓</kbd> move {page === 'palettes' && <><kbd>Enter</kbd> keep </>}<kbd>←</kbd> back <kbd>Esc</kbd> {page === 'palettes' ? 'restore' : 'close'}</span>
        : <><span className="hq-palette-hints"><kbd>↑</kbd><kbd>↓</kbd> move <kbd>Enter</kbd> open <kbd>?</kbd> shortcuts <kbd>Esc</kbd> close</span><span className="hq-palette-hint-chord">{chordKeys(PALETTE_CHORD, mac).map(key => <kbd key={key}>{key}</kbd>)}</span></>}
    </div>
    {(!empty || notice) && <div className="hq-sr-only" role="status">{notice || summary}</div>}
  </div>;
}
