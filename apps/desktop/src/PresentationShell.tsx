import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type MouseEvent } from 'react';
import { WORKSPACE_DOMAINS, WORKSPACE_SCOPE, createReferencePort, type ReferenceNotice } from './references';
import type { ReferenceProvider, ReturnContext } from '@hq/contracts/references';
import type { ShellState } from './state';
import { CommandRegistryProvider, ErrorBoundary, InlineNotice, ModuleNavHostProvider, PAGE_TRANSITION_CLASS, PALETTE_PRESETS, ToastViewport, navigateWithTransition, toast, useDomainNavSource, useRegisteredCommands, type PaletteId } from '@hq/ui';
import { DesignHeaderContext, type DesignNavigation } from '../../../modules/design/ui/src/host-navigation';
import { socialSession } from '../../../modules/social/core/session';
import { domainView } from '../../../modules/social/nav/brand';
import { parseSocialDestination } from '../../../modules/social/nav/routes';
import { parseWorkDestination } from '../../../modules/work/nav/routes';
import { deactivateDesktopPreview, overlayDesktopPreview, selectDesktopProject, subscribeDesktopProject } from './interactive-runtime';
import type { DesignQuickOpen } from './design-search';
import { ServiceSettings } from './ServiceSettings';
import { usePalette } from './appearance/usePalette';
import { DataSourcesProvider, WIKI_VISIT_EVENT, useDataSources } from './settings/DataSources';
import { DOMAIN_SOURCE, attentionOf, searchCoverageGaps, type Attention } from './services/attention';
import { registerStatusInView } from './services/observed-status';
import type { DataSource } from './services/data-source-status';
import { parseProjectContext, type Appearance, type DesktopPort, type DomainId, type ModulePort } from '@hq/contracts';
import { DOMAIN_LABELS, type ModulePresentation } from './domain-metadata';
import { APPEARANCE_KEY, RAIL_KEY, RAIL_MIN, RAIL_COMPACT_MAX, readRail, toggleRail, navigate, navigationKey, persist, readAppearance, readNavigation, resolveAppearance, type StoragePort } from './state';
import { APPEARANCE_LABELS } from './shell/AppearanceControl';
import { Rail } from './shell/Rail';
import { createSectionHost } from './shell/section-navigation';
import { NavigationDivider } from './shell/NavigationDivider';
import { TopBar } from './shell/TopBar';
import { useMediaQuery } from './shell/media';
import { useToastScope } from './shell/toast-scope';
import { RECENT_PROJECTS_KEY, readRecentProjects, rememberProject, type RecentProject } from './shell/recent-projects';
import { CommandPalette, type SettingsTarget, isSectionSwitch, useShellShortcuts, useDocumentTitle, OPEN_PALETTE_EVENT, PALETTE_CHORD, chordText, currentPlatformIsMac } from './navigation';
import { GettingStarted } from './onboarding';
import { designPlaces, designTree } from './navigation/primary';
import './shell/shell.css';

const CONTEXT = parseProjectContext({ id: WORKSPACE_SCOPE, name: 'Local projects' })!;
/** Social and Work are workspace-scoped: they keep this context, and their references, across Design project switches. */
const WORKSPACE_CONTEXT = CONTEXT;
const BROWSER_PORT: DesktopPort = Object.freeze({ platform: 'browser', versions: Object.freeze({ electron: null }) });
const unavailableStorage: StoragePort = { getItem: () => null, setItem: () => { throw new Error('Storage unavailable'); } };
function storagePort(): StoragePort { try { return window.localStorage; } catch { return unavailableStorage; } }
/** Below this width the rail stays compact whatever its saved width, so content keeps the room. */
const NARROW_WINDOW = '(max-width: 999px)';
const noNavigation = () => null;
const noSubscription = () => () => {};

export interface PresentationShellProps {
  modules: Readonly<Record<DomainId, ComponentType<ModulePort>> & {
    design: ComponentType<ModulePort> & { readonly designNavigation?: DesignNavigation; readonly designQuickOpen?: DesignQuickOpen };
  }>;
  presentation: ModulePresentation;
  referenceProviders: readonly ReferenceProvider[];
}

function WorkspaceApp({ modules, presentation, referenceProviders }: PresentationShellProps) {
  const [storage] = useState(storagePort);
  // The rail shows what the Sources chip and the status line show: one derived status per source.
  const { statuses } = useDataSources();
  const attention = useMemo(() => {
    const out: Partial<Record<DomainId, Attention>> = {};
    for (const [domain, source] of Object.entries(DOMAIN_SOURCE) as [DomainId, DataSource][]) { const note = attentionOf(statuses[source]); if (note) out[domain] = note; }
    return out;
  }, [statuses]);
  // One palette for the whole app: whatever a mounted module registers is listed in it, under the module's own heading.
  const hostCommands = useRegisteredCommands();
  const designNavigation = modules.design?.designNavigation;
  const design = useSyncExternalStore(designNavigation?.subscribe ?? noSubscription, designNavigation?.getSnapshot ?? noNavigation, noNavigation);
  const [designHeader, setDesignHeader] = useState<HTMLElement | null>(null);
  const [context, setContext] = useState(CONTEXT);
  const designSource = useDomainNavSource(design?.source ?? null, context.id);
  const designNodes = useMemo(() => designTree(designSource.model.nodes), [designSource.model.nodes]);
  const places = useMemo(() => designPlaces(designNodes), [designNodes]);
  const contextRef = useRef(context); contextRef.current = context;
  const [projectMountId, setProjectMountId] = useState(CONTEXT.id);
  const [recentProjects, setRecentProjects] = useState(() => readRecentProjects(storage));
  useEffect(() => subscribeDesktopProject((project, navigation) => {
    const remount = navigation !== 'preserve-design' || stateRef.current.domain !== 'design';
    if (remount) void deactivateDesktopPreview();
    setRecentProjects(previous => rememberProject(previous, project));
    navigateWithTransition(() => {
      if (remount) { setProjectMountId(project.id); setState(readNavigation(storage, project.id)); }
      // An in-place preview already has a Design selection. Replacing its shell key
      // would dispose the Projects controller halfway through the opening gesture.
      if (remount || designNavigation?.getSnapshot().activeProject?.id !== project.id) setContext(project);
      setReturnFrame(null); setReferenceNotice(null);
    });
  }), [storage, designNavigation]);
  const [rail, setRail] = useState(() => readRail(storage));
  const narrow = useMediaQuery(NARROW_WINDOW);
  const [drawer, setDrawer] = useState(false);
  const drawerOpen = narrow && drawer;
  const focusAfterDrawer = useRef(false);
  const toggleNavigation = () => narrow ? setDrawer(true) : setRail(toggleRail);
  const railWidth = narrow ? RAIL_MIN : rail.width;
  const compact = railWidth <= RAIL_COMPACT_MAX;
  const shellRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { shellRef.current?.style.setProperty('--shell-rail-w', `${railWidth}px`); }, [railWidth]);
  const workspaceRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!narrow) setDrawer(false);
    if (!drawerOpen && focusAfterDrawer.current) {
      focusAfterDrawer.current = false;
      workspaceRef.current?.focus();
    }
  }, [drawerOpen, narrow]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsRequest, setSettingsRequest] = useState(0);
  const [settingsTarget, setSettingsTarget] = useState<SettingsTarget>(null);
  const [settingsCategory, setSettingsCategory] = useState<string | null>(null);
  const settingsOpener = useRef<HTMLElement | null>(null);
  const wasSettingsOpen = useRef(false);
  const openSettings = (target: SettingsTarget, opener?: HTMLElement) => {
    setDrawer(false);
    const trigger = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    settingsOpener.current = trigger?.closest('.shell-tree-sheet')
      ? shellRef.current?.querySelector<HTMLElement>('[data-rail-item="settings"]') ?? null : trigger;
    navigateWithTransition(() => { setSettingsTarget(target); setSettingsRequest(n => n + 1); setSettingsOpen(true); }, 'forward');
  };
  const closeSettings = () => navigateWithTransition(() => setSettingsOpen(false), 'back');
  useEffect(() => { void overlayDesktopPreview(settingsOpen); }, [settingsOpen]);
  useEffect(() => {
    if (wasSettingsOpen.current && !settingsOpen && settingsOpener.current) {
      // The active Wiki section is restored when Settings closes.
      const opener = settingsOpener.current;
      if (opener.isConnected) opener.focus();
      else if (opener.matches('.wiki-side-settings')) shellRef.current?.querySelector<HTMLElement>('.wiki-side-settings')?.focus();
    }
    wasSettingsOpen.current = settingsOpen;
  }, [settingsOpen]);
  useEffect(() => {
    const open = (event: Event) => {
      const target: unknown = (event as CustomEvent).detail?.source;
      openSettings(target === 'social' || target === 'work' || target === 'wiki' || target === 'appearance' ? target : null);
    };
    window.addEventListener('hq-open-settings', open);
    return () => window.removeEventListener('hq-open-settings', open);
  }, []);
  const [state, setState] = useState(() => readNavigation(storage, CONTEXT.id));
  const sections = useMemo(createSectionHost, [projectMountId, state.domain]);
  const hosted = state.domain === 'work' || state.domain === 'social' || (state.domain === 'wiki' && presentation.wiki === 'fill');
  const lastWorkPage = useRef('board');
  useLayoutEffect(() => {
    if (state.domain === 'work' && parseWorkDestination(state.destinations.work)?.kind === 'page') lastWorkPage.current = state.destinations.work;
  }, [state]);
  const [appearance, setAppearance] = useState<Appearance>(() => readAppearance(storage));
  const [systemDark, setSystemDark] = useState(() => window.matchMedia('(prefers-color-scheme: dark)').matches);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [railSaved, setRailSaved] = useState(true);
  // A dark palette being tried in the command palette. It is not stored: nothing is written until one is kept, and while HQ is
  // light the trial shows dark so the colours can be seen. Closing the palette or pressing Escape ends it.
  const [trial, setTrial] = useState<PaletteId | null>(null);
  const systemTheme = resolveAppearance(appearance, systemDark);
  const theme = trial ? 'dark' : systemTheme;
  const palette = usePalette(storage, theme === 'dark', trial);
  const stateRef = useRef(state);
  stateRef.current = state;
  const settingsOpenRef = useRef(settingsOpen);
  settingsOpenRef.current = settingsOpen;
  // A domain's own status line is on screen whenever that domain is, unless Settings covers it.
  useEffect(() => registerStatusInView(domain => !settingsOpenRef.current && stateRef.current.domain === domain), []);
  const Module = modules[state.domain];
  const [returnFrame, setReturnFrame] = useState<{ context: ReturnContext; state: ShellState } | null>(null);
  const [referenceNotice, setReferenceNotice] = useState<ReferenceNotice | null>(null);
  const [references] = useState(() => createReferencePort(referenceProviders, {
    projectId: () => contextRef.current.id,
    notice: setReferenceNotice,
    open(envelope, destination, context) {
      settingsOpener.current = null;
      navigateWithTransition(() => {
        setSettingsOpen(false); setReferenceNotice(null);
        setReturnFrame({ context, state: navigate(stateRef.current, context.to.domain, context.to.destination) });
        setState(previous => navigate(previous, envelope.domain, destination));
      }, 'forward');
    },
  }));
  const leaveDrawer = () => {
    if (drawerOpen) { focusAfterDrawer.current = true; setDrawer(false); }
  };
  /** Explicit navigation to a domain (and destination): leaves Settings and any reference trail. */
  const go = (domain: DomainId, destination?: string) => {
    leaveDrawer();
    settingsOpener.current = null; references.cancelOpen();
    navigateWithTransition(() => {
      setSettingsOpen(false); setReturnFrame(null); setReferenceNotice(null);
      setState(previous => navigate(previous, domain, destination));
    });
  };
  // The Wiki owns its in-session history and recent-page addresses, including long page keys.
  const chooseWikiPage = () => {
    leaveDrawer();
    references.cancelOpen();
    setReturnFrame(null);
    setReferenceNotice(null);
  };
  // Explicit tree and palette choices share Design's session logic. Back and reference navigation
  // retain the exact addresses they were given. The sample never writes a route into owner preferences.
  const choose = (domain: DomainId, destination?: string) => {
    if (domain === 'design' && designNavigation && destination !== undefined) {
      const durable = designNavigation.choose(context.id, destination);
      if (durable !== null) go(domain, durable);
    } else go(domain, destination);
  };
  const chooseSection = (domain: DomainId, destination: string) => {
    if (domain === 'social') {
      const section = parseSocialDestination(destination)?.section;
      if (section && section !== parseSocialDestination(state.destinations.social)?.section) {
        const remembered = domainView(socialSession(WORKSPACE_CONTEXT.id).getState().view).sections[section];
        if (remembered && parseSocialDestination(remembered)?.section === section) destination = remembered;
      }
    }
    choose(domain, destination);
  };
  const goBack = () => {
    references.cancelOpen();
    const frame = returnFrame;
    navigateWithTransition(() => { if (frame) setState(frame.state); setReturnFrame(null); setReferenceNotice(null); }, 'back');
  };
  useShellShortcuts({ switchDomain: domain => go(domain), openSettings: () => openSettings(null), toggleNavigation });
  useDocumentTitle({ domain: state.domain, settingsOpen });
  useToastScope(state.domain, settingsOpen);
  const changeAppearance = (next: Appearance, cycled: boolean) => {
    // The compact button steps through all three choices; say so when a step leaves the screen as it was.
    if (cycled && resolveAppearance(next, systemDark) === theme) {
      toast.show({ id: 'hq-appearance', tone: 'neutral', title: `Appearance: ${APPEARANCE_LABELS[next]}`,
        description: next === 'system' ? `Follows your system, which is ${theme} right now.` : `Stays ${next} when your system changes.` });
    }
    setAppearance(next);
  };
  const palettePicker = {
    current: palette.state.preset, dark: systemTheme === 'dark', preview: setTrial,
    select: (preset: PaletteId) => {
      palette.select(preset);
      toast.show({ id: 'hq-palette', tone: 'success', title: `Dark palette: ${PALETTE_PRESETS[preset].name}`,
        ...(systemTheme === 'dark' ? {} : { description: 'It applies when HQ is dark.' }) });
    },
  };
  const searchedDomains = useMemo(() => [...new Set(referenceProviders.map(provider => provider.domain))], [referenceProviders]);
  const searchGaps = useMemo(() => searchCoverageGaps(statuses), [statuses]);
  const skipToContent = (event: MouseEvent<HTMLAnchorElement>) => { event.preventDefault(); workspaceRef.current?.focus(); };
  useEffect(() => { if (state.domain !== 'design') void deactivateDesktopPreview(); }, [state.domain]);
  // The Wiki shows its own index state; reading the shell's copy again as it opens keeps the two from disagreeing.
  useEffect(() => { if (state.domain === 'wiki') window.dispatchEvent(new Event(WIKI_VISIT_EVENT)); }, [state.domain]);
  const fill = presentation[state.domain] === 'fill';

  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemDark(query.matches);
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  useEffect(() => {
    setRailSaved(persist(storage, RAIL_KEY, JSON.stringify({ width: rail.width, expanded: rail.expanded })));
  }, [storage, rail.width, rail.expanded]);
  useEffect(() => {
    const navigationSaved = persist(storage, navigationKey(context.id), JSON.stringify(state));
    const appearanceSaved = persist(storage, APPEARANCE_KEY, appearance);
    const recentSaved = persist(storage, RECENT_PROJECTS_KEY, JSON.stringify(recentProjects));
    setStorageAvailable(navigationSaved && appearanceSaved && recentSaved);
  }, [storage, state, appearance, context.id, recentProjects]);

  return <div ref={shellRef} className={compact ? 'shell is-rail-compact' : 'shell'} data-hq-chrome>
    <a className="shell-skip" href="#hq-content" inert={drawerOpen || undefined} onClick={skipToContent}>Skip to content</a>
    <TopBar project={context} recentProjects={recentProjects} fallbackProject={CONTEXT} domain={state.domain}
      inert={drawerOpen} design={design} designHeader={setDesignHeader}
      destination={state.destinations[state.domain]} settingsOpen={settingsOpen}
      returnLabel={returnFrame?.context.label ?? null} onBack={goBack}
      settingsCategory={settingsCategory} onCloseSettings={closeSettings}
      appearance={appearance} onAppearance={changeAppearance} storageAvailable={storageAvailable && railSaved && palette.saved}
      onSelectProject={(project: RecentProject) => selectDesktopProject({ id: project.id, label: project.name })}
      search={<button type="button" className="shell-search" aria-label="Search HQ and commands"
        onClick={() => window.dispatchEvent(new CustomEvent(OPEN_PALETTE_EVENT))}>Search HQ <kbd>{chordText(PALETTE_CHORD, currentPlatformIsMac())}</kbd></button>}
      onBrowseProjects={() => choose('design', design ? 'projects/projects' : 'projects')} onManageSources={(source, opener) => openSettings(source, opener)} />
    <Rail current={state.domain} settingsOpen={settingsOpen} compact={compact} onNavigate={domain => go(domain)}
      tree={{ projectId: context.id, destinations: state.destinations, design, designSource, designNodes, wiki: presentation.wiki === 'fill',
        lastWorkPage: lastWorkPage.current, choose: chooseSection, sections, chooseWikiPage }}
      onOpenSettings={opener => openSettings(null, opener)} attention={attention}
      {...(narrow ? { drawerOpen, onDrawerChange: setDrawer } : { onToggle: toggleNavigation })} />
    {!narrow && <NavigationDivider rail={rail} onChange={setRail} />}
    <div ref={workspaceRef} id="hq-content" tabIndex={-1} className={fill ? 'workspace is-fill' : 'workspace'}
      inert={drawerOpen || undefined} data-hq-overlay={settingsOpen ? 'open' : undefined}>
      {referenceNotice && !settingsOpen && <InlineNotice className="shell-reference-notice" variant="bar" tone="info"
        title={referenceNotice.title} label="Read-only reference" dismissLabel="Dismiss reference"
        onDismiss={() => setReferenceNotice(null)}>{referenceNotice.message}</InlineNotice>}
      <main hidden={settingsOpen} className={fill ? `${PAGE_TRANSITION_CLASS} is-fill` : PAGE_TRANSITION_CLASS} key={`${projectMountId}:${state.domain}`}>
        <ErrorBoundary resetKeys={[projectMountId, state.domain, state.destinations[state.domain]]} title={`${DOMAIN_LABELS[state.domain]} stopped working`}>
        <ModuleNavHostProvider enabled={state.domain === 'design' && !!design}>
        <DesignHeaderContext.Provider value={designHeader}>
        <Module context={(WORKSPACE_DOMAINS as readonly string[]).includes(state.domain) ? WORKSPACE_CONTEXT : context} destination={state.destinations[state.domain]} appearance={theme} desktop={window.hqDesktop ?? BROWSER_PORT}
          {...(hosted ? { presentNavigation: sections.present } : {})}
          references={references} {...(returnFrame ? { returnContext: returnFrame.context } : {})}
          navigate={destination => {
            references.cancelOpen();
            const apply = () => setState(previous => navigate(previous, state.domain, destination));
            // A move to another main section of this domain plays the page transition, like a domain switch does.
            if (isSectionSwitch(state.domain, state.destinations[state.domain], destination)) navigateWithTransition(apply); else apply();
          }} />
        </DesignHeaderContext.Provider>
        </ModuleNavHostProvider>
        </ErrorBoundary>
      </main>
      <GettingStarted storage={storage} domain={state.domain} settingsOpen={settingsOpen} onNavigate={choose} fill={fill} />
      {settingsOpen && <ServiceSettings config={window.hqServices?.config} onClose={closeSettings} onCategory={setSettingsCategory} storage={storage}
        target={settingsTarget} requestId={settingsRequest} appearance={appearance} onAppearanceChange={setAppearance} palette={palette} dark={theme === 'dark'} />}
    </div>
    <CommandPalette domain={state.domain} destinations={state.destinations} settingsOpen={settingsOpen}
      designPlaces={design ? places : undefined}
      designQuickOpen={modules.design?.designQuickOpen ? { source: modules.design.designQuickOpen, context } : undefined}
      projectId={context.id} appearance={appearance} references={references} storage={storage} hostCommands={settingsOpen ? [] : hostCommands}
      returnFrame={returnFrame ? { label: returnFrame.context.label, onBack: goBack } : null}
      onNavigate={choose} onOpenSettings={openSettings} onAppearance={next => changeAppearance(next, false)}
      palettePicker={palettePicker} searchedDomains={searchedDomains} searchGaps={searchGaps} />
    <ToastViewport />
  </div>;
}

export function PresentationShell(props: PresentationShellProps) {
  return <DataSourcesProvider><CommandRegistryProvider><WorkspaceApp {...props} /></CommandRegistryProvider></DataSourcesProvider>;
}
