import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useRegisteredCommands, useRegisterCommands, type HostCommand } from '@hq/ui';
import type { ModulePort } from '@hq/contracts';
import { DESIGN_NAV_IDS, type DesignLocation, type ShellContextPort } from '../../contract.ts';
import type { DesignCore } from '../domain-core.ts';
import { HOSTED_REGIONS, navTarget, ownsPalette, regionStop, resolveShortcut, rovingNext, shortcutHints, tabStops, type ChromeView } from '../focus.ts';
import { crumbFor, resolveDesignRoute, subRoutesLookup } from '../nav-source.ts';
import { DesignHeaderContext, rememberChoice } from '../host-navigation.ts';
import { formatDestination, NAV_LABELS, parseDestination, sameLocation } from '../navigation.ts';
import { buildCommands, CLOSED_PALETTE, paletteReduce, type PaletteAction, type ProjectCandidate } from '../palette.ts';
import { fitSidebar, maxSize, naturalSidebar, PANEL_BOUNDS, resolveLayout, setPanelSize, sidebarPadding, splitterKey, togglePanel, type PanelId, type PanelLayout } from '../panels.ts';
import { cancelSwitch, confirmSwitch, INITIAL_GUARD, proposeSwitch, type GuardState } from '../project-guard.ts';
import type { DesignRegistry } from '../registry.ts';
import { sectionPayloadsFor } from '../section-payload.ts';
import { chromeTheme } from '../theme.ts';
import { InspectorSlotContext, type InspectorSlot } from '../inspector-slot.tsx';
import { CommandPalette } from './CommandPalette.tsx';
import { ProjectSwitchPrompt } from './ProjectSwitchPrompt.tsx';
import { SectionOutlet, type SectionView } from './SectionOutlet.tsx';
import './design-ui.css';

/** Ids of Design's commands in the host's registry. The chrome treats any of them being listed as the host palette being live. */
const HOST_COMMAND_PREFIX = 'design.';

export interface DesignChromeProps {
  readonly port: ModulePort;
  readonly shell: ShellContextPort;
  readonly core: DesignCore;
  readonly registry: DesignRegistry<SectionView>;
  readonly projects?: readonly ProjectCandidate[];
  readonly mac: boolean;
  readonly useKitTheme?: boolean;
  /**
   * A shell hosts Design and owns navigation (the module-nav context is on). The area buttons and the
   * sidebar are not rendered; the bar becomes a page head with the crumb, Commands and the inspector
   * toggle. Default off: standalone and harness use keep Design's own navigation.
   */
  readonly hosted?: boolean;
}

const FLUSH_DELAY_MS = 750;
/** Run after React commits the current update (focus targets may be new). */
const afterCommit = (task: () => void) => { setTimeout(task, 0); };
const FALLBACK_WIDTH = 1280;

function isEditable(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  return target.isContentEditable || target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT';
}

type GuardEvent =
  | { readonly type: 'propose'; readonly current: string; readonly projectId: string; readonly label: string; readonly origin: 'palette' | 'reference' | 'section' }
  | { readonly type: 'cancel' }
  | { readonly type: 'confirmed'; readonly next: GuardState };

function guardReduce(state: GuardState, event: GuardEvent): GuardState {
  if (event.type === 'propose') return proposeSwitch(state, event.current, event.projectId, event.label, event.origin);
  if (event.type === 'cancel') return cancelSwitch(state);
  return event.next;
}

export function DesignChrome({ port, shell, core, registry, projects, mac, useKitTheme = false, hosted = false }: DesignChromeProps) {
  const header = useContext(DesignHeaderContext);
  const snapshot = useSyncExternalStore(shell.subscribe, shell.getSnapshot, shell.getSnapshot);
  const projectId = snapshot.context.id;
  useSyncExternalStore(core.sessions.subscribe, core.sessions.version, core.sessions.version);
  const session = core.sessions.get(projectId);
  const persistence = core.sessions.persistence(projectId);
  const theme = chromeTheme(snapshot.appearance, useKitTheme ? undefined : snapshot.tokens);

  const bodyRef = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(FALLBACK_WIDTH);
  useEffect(() => {
    const body = bodyRef.current;
    if (!body || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => { if (entry) setWidth(Math.round(entry.contentRect.width)); });
    observer.observe(body);
    return () => observer.disconnect();
  }, []);

  // Keep-alive: chrome state lives in the core, not this tree. Flush shortly after
  // changes, on page hide and on unmount (the shell switching domain). Never submits.
  useEffect(() => {
    const timer = setTimeout(() => core.sessions.flush(), FLUSH_DELAY_MS);
    return () => clearTimeout(timer);
  }, [core, session]);
  useEffect(() => {
    const flush = () => core.sessions.flush();
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, [core]);

  const [dragSize, setDragSize] = useState<{ projectId: string; panel: PanelId; size: number } | null>(null);
  const stopDrag = useRef<(() => void) | null>(null);
  useEffect(() => { setDragSize(null); return () => { stopDrag.current?.(); }; }, [projectId]);
  // Width the current sidebar labels need; null until measured (and in layout-less test DOMs).
  const [natural, setNatural] = useState<number | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  // Hosted, the sidebar is the shell's: it takes no room here, and only inspector changes are ever merged into the stored layout.
  const fit = (layout: PanelLayout): PanelLayout => fitSidebar(layout, hosted ? null : natural);
  const fitted = fit(session.panels);
  const panels: PanelLayout = hosted ? { ...fitted, sidebar: { ...fitted.sidebar, collapsed: true } } : fitted;
  const resting = resolveLayout(panels, width);
  const resolved = dragSize?.projectId === projectId && !resting.squeezed.includes(dragSize.panel)
    ? { ...resting, [dragSize.panel]: dragSize.size, main: resting.main + resting[dragSize.panel] - dragSize.size }
    : resting;
  const visible = { sidebar: resolved.sidebar > 0, inspector: resolved.inspector > 0 };
  const sectionsByNav = registry.byNav;
  const payloads = sectionPayloadsFor(core.sessions);
  const requested = parseDestination(port.destination, subRoutesLookup(registry));
  // Explicit valid view, else the one remembered for this project and section, else the default. Read-only:
  // a bare, restored, Back or reference destination is shown with that view but never rewritten to carry it.
  const route = resolveDesignRoute({ requested, registry, lastSection: session.lastSection, remembered: (sectionId) => payloads.view(projectId, sectionId) });
  const location: DesignLocation = route.location;
  // One palette: when a shell hosts a command registry, Design's commands are listed in the shell's palette and Design shows none.
  const registered = useRegisteredCommands();
  const hostPalette = registered.some((command) => command.id.startsWith(HOST_COMMAND_PREFIX));
  const view: ChromeView = { location, sectionsByNav, visible, squeezed: resolved.squeezed, lastSection: session.lastSection, hosted, hostPalette };
  const stops = tabStops(view);
  const activeSection = location.section === null ? undefined : registry.get(location.section);

  const stopRefs = useRef(new Map<string, HTMLElement>());
  const stopProps = (id: string) => ({
    'data-hqd-stop': id,
    ref: (element: HTMLElement | null) => { if (element) stopRefs.current.set(id, element); else stopRefs.current.delete(id); },
  });
  const focusStop = (id: string | null) => { if (id !== null) stopRefs.current.get(id)?.focus(); };
  const focusedStop = (): string | null => {
    const active = typeof document === 'undefined' ? null : document.activeElement;
    return active instanceof HTMLElement ? active.closest<HTMLElement>('[data-hqd-stop]')?.dataset.hqdStop ?? null : null;
  };

  const go = (target: DesignLocation) => {
    const next = rememberChoice(core.sessions, registry, projectId, target);
    if (!sameLocation(next, requested)) port.navigate(formatDestination(next));
  };
  const navigateSub = (sub: string | null) => {
    if (activeSection === undefined) return;
    if (sub === null) payloads.setView(projectId, activeSection.id, null);
    go({ nav: location.nav, section: activeSection.id, sub });
  };
  const setPanels = (next: typeof session.panels) => {
    for (const panel of ['sidebar', 'inspector'] as const) {
      if (next[panel].collapsed && !session.panels[panel].collapsed
        && document.getElementById(`hqd-${panel}`)?.contains(document.activeElement)) {
        afterCommit(() => focusStop(`splitter:${panel}`));
      }
    }
    core.sessions.setPanels(projectId, next);
  };
  const commit = (next: PanelLayout) => setPanels(hosted ? { ...session.panels, inspector: next.inspector } : next);
  // A panel hidden only because the window is narrow cannot be shown; its toggle explains why.
  const toggle = (panel: PanelId) => { if (!(hosted && panel === 'sidebar') && !resolved.squeezed.includes(panel)) setPanels(togglePanel(session.panels, panel)); };
  const labelKey = `${location.nav}\u0000${registry.byNav[location.nav].map((section) => section.title).join('\u0000')}`;
  useLayoutEffect(() => {
    const aside = sidebarRef.current;
    if (!aside || typeof document.createRange !== 'function') return;
    let live = true;
    const measure = () => {
      if (!live) return;
      let content = 0;
      for (const element of aside.querySelectorAll<HTMLElement>('.hqd-heading, .hqd-section-item')) {
        const range = document.createRange();
        range.selectNodeContents(element);
        if (typeof range.getBoundingClientRect !== 'function') return;
        const style = getComputedStyle(element);
        const box = ['paddingLeft', 'paddingRight', 'marginLeft', 'marginRight', 'borderLeftWidth', 'borderRightWidth'] as const;
        const margins = (parseFloat(style.marginLeft) || 0) + (parseFloat(style.marginRight) || 0);
        // An ellipsized label reports its clipped text; its scroll width still holds the whole label.
        const overflowing = element.scrollWidth > element.clientWidth ? element.scrollWidth + margins : 0;
        content = Math.max(content, overflowing, range.getBoundingClientRect().width + box.reduce((sum, key) => sum + (parseFloat(style[key]) || 0), 0));
      }
      // One pixel absorbs subpixel text widths.
      if (content > 0) setNatural(naturalSidebar(content + 1));
    };
    measure();
    void document.fonts?.ready.then(measure);
    return () => { live = false; };
  }, [labelKey, visible.sidebar]);

  const [palette, paletteDispatch] = useReducer(paletteReduce, CLOSED_PALETTE);
  const [guard, guardDispatch] = useReducer(guardReduce, INITIAL_GUARD);
  const commandBus = useRef(new Map<string, { listeners: Set<(id: string) => void>; queued: string[] }>());
  const busFor = (sectionId: string) => {
    let bus = commandBus.current.get(sectionId);
    if (!bus) { bus = { listeners: new Set(), queued: [] }; commandBus.current.set(sectionId, bus); }
    return bus;
  };
  const onCommand = useCallback((sectionId: string, listener: (id: string) => void) => {
    const bus = busFor(sectionId);
    bus.listeners.add(listener);
    for (const queued of bus.queued.splice(0)) listener(queued);
    return () => { bus.listeners.delete(listener); };
  }, []);
  const propose = useCallback((target: string, label: string, origin: 'palette' | 'section') => {
    guardDispatch({ type: 'propose', current: projectId, projectId: target, label, origin });
  }, [projectId]);

  const openPalette = () => paletteDispatch({ type: 'open', returnFocus: focusedStop() });
  const closePalette = () => {
    const returnFocus = palette.returnFocus;
    paletteDispatch({ type: 'close' });
    afterCommit(() => focusStop(returnFocus ?? 'workspace'));
  };
  const runAction = (action: PaletteAction) => {
    paletteDispatch({ type: 'close' });
    switch (action.type) {
      case 'navigate': go(action.location); afterCommit(() => focusStop('workspace')); break;
      case 'toggle-panel': {
        const returnFocus = palette.returnFocus;
        toggle(action.panel);
        afterCommit(() => focusStop(returnFocus ?? 'workspace'));
        break;
      }
      case 'section-command': {
        go(action.location);
        const bus = busFor(action.location.section ?? '');
        if (bus.listeners.size === 0) bus.queued.push(action.commandId);
        else for (const listener of [...bus.listeners]) listener(action.commandId);
        afterCommit(() => focusStop('workspace'));
        break;
      }
      case 'propose-project': propose(action.projectId, action.label, 'palette'); break; // the prompt takes focus
    }
  };
  const commandList = buildCommands({
    ...view, currentProjectId: projectId, ...(projects ? { projects } : {}),
    sections: registry.sections.map((section) => ({
      id: section.id, title: section.title, nav: section.nav, commands: section.commands,
      ...(section.subRoutes === undefined ? {} : { subRoutes: section.subRoutes }),
    })),
  });
  const commands = palette.open ? commandList : [];
  // A section and its old area can have the same name. The tree's explicit section is the unambiguous choice.
  // Keep the distinct Review and Resources shortcuts, and every fixed mode and section-owned callback.
  const hostedCommands = header ? commandList.filter(command => !DESIGN_NAV_IDS.some(nav =>
    command.id === `nav:${nav}` && registry.byNav[nav].some(section => section.title === NAV_LABELS[nav]))) : commandList;
  useRegisterCommands('design', hostedCommands.map((command): HostCommand => ({
    id: `${HOST_COMMAND_PREFIX}${command.id}`, title: header && command.id === 'section:annotations' ? 'Open Feedback' : command.title,
    group: 'Design', keywords: [...command.keywords], run: () => runAction(command.action),
  })));

  // The inspector's slot: a section with something to inspect draws it here, so there is one inspector, not two.
  const [slotElement, setSlotElement] = useState<HTMLElement | null>(null);
  const [claims, setClaims] = useState(0);
  const claim = useCallback(() => { setClaims((count) => count + 1); return () => setClaims((count) => count - 1); }, []);
  const slot = useMemo<InspectorSlot>(() => ({ element: slotElement, claim }), [slotElement, claim]);

  const confirmProject = (token: number) => {
    const result = confirmSwitch(guard, token);
    guardDispatch({ type: 'confirmed', next: result.state });
    if (result.request !== null && shell.requestProjectContext) shell.requestProjectContext(result.request);
    afterCommit(() => focusStop('workspace'));
  };

  const onKeyDown = (event: KeyboardEvent, insideChrome: boolean) => {
    if (event.defaultPrevented || palette.open || guard.pending !== null) return; // modal surfaces handle their own keys
    const shortcut = resolveShortcut({
      key: event.key, code: event.code, metaKey: event.metaKey, ctrlKey: event.ctrlKey,
      altKey: event.altKey, shiftKey: event.shiftKey, editable: isEditable(event.target),
    }, mac, hosted);
    if (shortcut === null || shortcut.type === 'dismiss') return; // nothing open to dismiss
    // Hosted, the shell owns Mod+\ and any Mod+K that did not start inside Design: leave those events untouched.
    if (shortcut.type === 'host-nav-toggle') return;
    if (shortcut.type === 'palette' && !ownsPalette(hosted, insideChrome, hostPalette)) return;
    event.preventDefault();
    switch (shortcut.type) {
      case 'palette': openPalette(); break;
      case 'region': focusStop(regionStop(stops, focusedStop(), shortcut.backwards, hosted ? HOSTED_REGIONS : undefined)?.id ?? null); break;
      case 'nav': go(navTarget(view, shortcut.nav)); afterCommit(() => focusStop(hosted ? 'workspace' : `nav:${shortcut.nav}`)); break;
      case 'toggle-panel': toggle(shortcut.panel); break;
    }
  };
  // Shortcuts apply when focus is inside Design or nowhere in particular (body);
  // shell controls such as the domain rail keep their own keys.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const keyHandler = useRef(onKeyDown);
  useEffect(() => { keyHandler.current = onKeyDown; });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      const root = rootRef.current;
      const target = event.target;
      if (!root || event.isComposing || root.closest('[hidden], [inert]') || document.querySelector('[aria-modal="true"]')) return;
      const inside = target instanceof Node && (root.contains(target) || Boolean(header?.contains(target)));
      if (inside || target === document.body || target === document.documentElement) keyHandler.current(event, inside);
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [header]);

  const roving = (event: ReactKeyboardEvent, ids: readonly string[], orientation: 'horizontal' | 'vertical') => {
    const current = focusedStop();
    const next = current === null ? null : rovingNext(ids, current, event.key, orientation);
    if (next !== null) { event.preventDefault(); focusStop(next); }
  };

  const barStops = stops.filter((stop) => stop.region === 'bar');
  const navStops = barStops.filter((stop) => stop.id.startsWith('nav:'));
  const sectionStops = stops.filter((stop) => stop.id.startsWith('section:'));

  const splitter = (panel: PanelId) => {
    const size = resolved[panel];
    const max = maxSize(panels, panel, width);
    // Dragging stops at the labels' natural width; going past half the bound minimum collapses.
    const floor = (raw: number) => panel === 'sidebar' && natural !== null && raw >= PANEL_BOUNDS.sidebar.min / 2 ? Math.max(raw, natural) : raw;
    return <div key={`splitter:${panel}`} {...stopProps(`splitter:${panel}`)}
      className={`hqd-splitter hqd-splitter-${panel}${size === 0 ? ' is-collapsed' : ''}`} role="separator" tabIndex={0}
      aria-orientation="vertical" aria-label={`Resize ${panel}`} aria-controls={`hqd-${panel}`}
      aria-valuemin={0} aria-valuemax={max} aria-valuenow={size}
      aria-valuetext={size === 0 ? `Collapsed; press Enter to restore ${panel}` : `${size} pixels; Home collapses, Enter toggles`}
      title={`Drag to resize ${panel}; click a closed edge or press Enter to restore`}
      onKeyDown={(event) => {
        const next = splitterKey(panels, panel, event.key, event.shiftKey, width);
        if (next) { event.preventDefault(); commit(fit(next)); }
      }}
      onDoubleClick={() => toggle(panel)}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        stopDrag.current?.();
        const target = event.currentTarget;
        event.preventDefault();
        target.focus();
        target.setPointerCapture(event.pointerId);
        const startX = event.clientX;
        const startLayout = panels;
        const direction = panel === 'sidebar' ? 1 : -1;
        let distance = 0;
        const startSize = startLayout[panel].collapsed ? 0 : size;
        const move = (moveEvent: PointerEvent) => {
          distance = moveEvent.clientX - startX;
          setDragSize({ projectId, panel, size: Math.max(0, Math.min(max, floor(startSize + distance * direction))) });
        };
        const cleanup = () => {
          target.removeEventListener('pointermove', move); target.removeEventListener('pointerup', end); target.removeEventListener('pointercancel', end);
          target.removeEventListener('lostpointercapture', end);
          stopDrag.current = null;
        };
        const end = (endEvent: PointerEvent) => {
          cleanup();
          setDragSize(null);
          if (endEvent.type !== 'pointerup') return;
          if (startLayout[panel].collapsed && Math.abs(distance) < 4) commit(togglePanel(startLayout, panel));
          else commit(setPanelSize(startLayout, panel, floor(startSize + distance * direction), width));
        };
        stopDrag.current = cleanup;
        target.addEventListener('pointermove', move);
        target.addEventListener('pointerup', end);
        target.addEventListener('pointercancel', end);
        target.addEventListener('lostpointercapture', end);
      }} />;
  };

  const style = { ...theme.vars, colorScheme: snapshot.appearance } as CSSProperties;
  // Commands and the panel toggles. Hosted, the sidebar toggle is gone with the sidebar.
  const toolPanels: readonly PanelId[] = hosted ? ['inspector'] : ['sidebar', 'inspector'];
  const tools = <div className="hqd-bar-tools">
    {!header && !hostPalette && <button type="button" {...stopProps('palette')} className="hqd-palette-button"
      aria-haspopup="dialog" aria-keyshortcuts={mac ? 'Meta+K' : 'Control+K'} onClick={openPalette}>
      <span>Commands</span><kbd>{mac ? '⌘K' : 'Ctrl K'}</kbd>
    </button>}
    {toolPanels.map((panel) => <button key={panel} type="button"
      {...stopProps(`toggle:${panel}`)} className="hqd-icon-button"
      aria-pressed={visible[panel]} aria-controls={`hqd-${panel}`} aria-label={panel === 'sidebar' ? 'Sidebar' : 'Inspector'}
      aria-disabled={resolved.squeezed.includes(panel) || undefined}
      title={resolved.squeezed.includes(panel) ? `The window is too narrow for the ${panel}` : `${visible[panel] ? 'Hide' : 'Show'} ${panel}`}
      onClick={() => toggle(panel)}>
      <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.4">
        <rect x="2.5" y="3.5" width="15" height="13" rx="2" />
        {panel === 'sidebar' ? <path d="M7.5 3.5v13" /> : <path d="M12.5 3.5v13" />}
      </svg>
    </button>)}
  </div>;
  const crumb = hosted && !header ? crumbFor(route, registry) : [];
  // The shell's project switcher already supplies context. Section and view fit in one line beside it.
  // Per-entry identifiers are opaque and belong to the section, not the title bar.
  const sectionName = activeSection?.id === 'annotations' ? 'Feedback' : activeSection?.title ?? NAV_LABELS[location.nav];
  const mode = activeSection?.subRoutes?.fixed.find((item) => item.id === route.sub)?.title;
  return <InspectorSlotContext.Provider value={slot}><div className="hqd-chrome" data-hqd-chrome="" data-hqd-hosted={hosted ? '' : undefined} data-hqd-host-palette={hostPalette ? '' : undefined} data-appearance={snapshot.appearance} style={style} ref={rootRef}>
    {hosted
      ? header ? createPortal(<>
        <nav className="hqd-crumb" aria-label="Breadcrumb">
          <ol><li title={sectionName} aria-current={mode ? undefined : 'page'}>{sectionName}</li>
            {mode && <li title={mode} aria-current="page">{mode}</li>}</ol>
        </nav>
        {tools}
      </>, header) : <header className="hqd-bar hqd-pagehead">
        <nav className="hqd-crumb" aria-label="Breadcrumb">
          <ol>{crumb.map((segment, index) => <li key={`${index}:${segment}`} title={segment}
            aria-current={index === crumb.length - 1 ? 'page' : undefined}>{segment}</li>)}</ol>
        </nav>
        {tools}
      </header>
      : <header className="hqd-bar">
        <nav className="hqd-subnav" aria-label="Design" onKeyDown={(event) => roving(event, navStops.map((stop) => stop.id), 'horizontal')}>
          {navStops.map((stop, index) => {
            const nav = DESIGN_NAV_IDS[index]!;
            return <button key={stop.id} type="button" {...stopProps(stop.id)} className="hqd-nav-item"
              aria-current={location.nav === nav ? 'page' : undefined} aria-keyshortcuts={`Alt+${index + 1}`}
              onClick={() => { if (stop.action.type === 'navigate') go(stop.action.location); }}>{stop.label}</button>;
          })}
        </nav>
        {tools}
      </header>}
    <div className="hqd-body" ref={bodyRef}>
      {visible.sidebar && !hosted &&
        <aside ref={sidebarRef} id="hqd-sidebar" className="hqd-sidebar" style={{ width: resolved.sidebar, paddingInline: sidebarPadding(resolved.sidebar) }} aria-label={`${NAV_LABELS[location.nav]} sections`}>
          <h2 className="hqd-heading" title={NAV_LABELS[location.nav]}>{NAV_LABELS[location.nav]}</h2>
          {sectionStops.length === 0
            ? <p className="hqd-empty">{`No ${NAV_LABELS[location.nav]} sections are installed yet.`}</p>
            : <nav className="hqd-section-list" aria-label={`${NAV_LABELS[location.nav]} sections`}
              onKeyDown={(event) => roving(event, sectionStops.map((stop) => stop.id), 'vertical')}>
              {sectionStops.map((stop) => <button key={stop.id} type="button" {...stopProps(stop.id)} className="hqd-section-item" title={stop.label}
                aria-current={stop.action.type === 'navigate' && stop.action.location.section === location.section ? 'page' : undefined}
                onClick={() => { if (stop.action.type === 'navigate') go(stop.action.location); }}>{stop.label}</button>)}
            </nav>}
        </aside>}
      {!hosted && !resolved.squeezed.includes('sidebar') && splitter('sidebar')}
      <section {...stopProps('workspace')} className="hqd-workspace" tabIndex={0}
        aria-label={activeSection ? header ? sectionName : activeSection.title : `${NAV_LABELS[location.nav]} workspace`} style={{ minWidth: 0 }}>
        {activeSection
          ? <SectionOutlet key={`${projectId}:${activeSection.id}`} section={activeSection} context={snapshot.context}
            appearance={snapshot.appearance}
            state={activeSection.subRoutes === undefined ? core.sessions.sectionHandle(projectId, activeSection.id) : payloads.dataHandle(projectId, activeSection.id)}
            sub={route.sub} subExplicit={route.subExplicit} navigateSub={navigateSub}
            navigate={go} propose={propose} onCommand={onCommand} />
          : <div className="hqd-placeholder">
            <h2>{NAV_LABELS[location.nav]}</h2>
            <p>No sections are available in this area yet.</p>
          </div>}
      </section>
      {!resolved.squeezed.includes('inspector') && splitter('inspector')}
      {visible.inspector &&
        <aside id="hqd-inspector" {...stopProps('inspector')} className="hqd-inspector"
          style={{ width: resolved.inspector }} tabIndex={0} aria-label="Inspector">
          <h2 className="hqd-heading" title="Inspector">Inspector</h2>
          <div className="hqd-inspector-slot" ref={setSlotElement} />
          <details className="hqd-inspector-facts" open={claims === 0}>
          <summary>About this workspace</summary>
          <dl className="hqd-facts">
            <dt>Location</dt><dd>{header ? [sectionName, mode].filter(Boolean).join(' / ') :
              [NAV_LABELS[location.nav], activeSection?.title].filter(Boolean).join(' / ')}</dd>
            <dt>Appearance</dt><dd>{snapshot.appearance === 'dark' ? 'Dark' : 'Light'} chrome; captures keep their own colours</dd>
            <dt>Chrome state</dt><dd>{persistence.status === 'ok' ? 'Saved locally' : persistence.status === 'held'
              ? <>Stored state is held ({persistence.reason}).{' '}
                <button type="button" className="hqd-link" onClick={() => core.sessions.startFresh(projectId)}>Start fresh</button></>
              : `In memory only (${persistence.reason})`}</dd>
          </dl>
          {registry.rejected.length > 0 && <div className="hqd-diagnostics" role="status">
            <h3>Sections not loaded</h3>
            <ul>{registry.rejected.map((item) => <li key={item.path}>{item.reason}</li>)}</ul>
          </div>}
          <h3 className="hqd-subheading">Keyboard</h3>
          <dl className="hqd-shortcuts">{shortcutHints(hosted).map((hint) => <div key={hint.keys}>
            <dt><kbd>{mac ? hint.keys.replaceAll('Mod', '⌘') : hint.keys.replaceAll('Mod', 'Ctrl')}</kbd></dt><dd>{hint.action}</dd>
          </div>)}</dl>
          </details>
        </aside>}
    </div>
    {palette.open && !hostPalette && <CommandPalette commands={commands} state={palette} dispatch={paletteDispatch} run={runAction} close={closePalette} />}
    {guard.pending !== null && <ProjectSwitchPrompt proposal={guard.pending} currentName={snapshot.context.name}
      available={shell.requestProjectContext !== null} confirm={confirmProject}
      cancel={() => { guardDispatch({ type: 'cancel' }); afterCommit(() => focusStop('workspace')); }} />}
  </div></InspectorSlotContext.Provider>;
}
