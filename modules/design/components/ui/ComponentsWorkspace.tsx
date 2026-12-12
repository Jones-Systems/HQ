import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button, InlineNotice, Skeleton, StateView, TextField, useToast } from '@hq/ui';
import type {
  ClockPort, ComponentId, ComponentSource, DesignSystem, MotionStudy, PropValues, RenderInput, VariantId, VariantSet,
} from '../src/contract.ts';
import { tokensUsedBy, WIDTH_PRESETS } from '../src/model/blueprint.ts';
import type { WidthPreset } from '../src/model/blueprint.ts';
import { resolveRenderInput } from '../src/model/props.ts';
import { resolveTokens } from '../src/model/tokens.ts';
import type { ComponentLibrary } from '../src/workspace/library.ts';
import { ComponentSurface } from './ComponentSurface.tsx';
import type { StageBackdrop } from './ComponentSurface.tsx';
import { HeldBlueprint } from './HeldBlueprint.tsx';
import { larkspurIllustration } from './LarkspurIllustration.tsx';
import { MotionPlayer } from './MotionPlayer.tsx';
import { PropsPanel } from './PropsPanel.tsx';
import { SegmentedControl } from './SegmentedControl.tsx';
import { TokenBoard } from './TokenBoard.tsx';
import { useChangeFlash } from './useChangeFlash.ts';
import { VariantStrip } from './VariantStrip.tsx';
import type { ComponentRunnerPort } from '../src/runner.ts';

/** What "Rate taste" sends: the component, revision and variant on the stage. The composed view turns it into a handoff. */
export interface ComponentTasteSubject {
  readonly componentId: ComponentId;
  readonly name: string;
  readonly revision: number;
  readonly variantId: VariantId | null;
  readonly variantName: string;
}

export interface ComponentsWorkspaceProps {
  /** Optional host capability. Capability-free previews omit it and show the token value instead. */
  readonly copyTokenId?: (id: string) => Promise<void>;
  readonly runner?: ComponentRunnerPort;
  /** Set by the host only in the in-memory Larkspur project. Durable projects can use the same component IDs. */
  readonly larkspurSample?: boolean;
  readonly library: ComponentLibrary;
  readonly clock: ClockPort;
  /** Resolved HQ chrome appearance; previews keep their own color scheme. */
  readonly appearance: 'light' | 'dark';
  /** Queues the shown component and variant for a Taste rating. Omit it and the action is not offered. */
  readonly onSendToTaste?: (subject: ComponentTasteSubject) => void;
  /**
   * Which view is showing, when the host's route decides it. Without it the tabs keep their own state (isolated previews).
   * With it, choosing a tab or a library entry asks the host to navigate through `onNavigate` instead of changing it here.
   */
  readonly view?: ComponentsView;
  /** The library entry the route names. Unknown to this library, it is said so and the first entry is shown instead. */
  readonly itemId?: string | null;
  readonly onNavigate?: (next: { readonly view: ComponentsView; readonly itemId?: ComponentId }) => void;
}

export type ComponentsView = 'components' | 'tokens' | 'motion';
type Tab = ComponentsView;
const TABS: readonly { readonly id: Tab; readonly label: string }[] = [
  { id: 'components', label: 'Components' },
  { id: 'tokens', label: 'Tokens' },
  { id: 'motion', label: 'Motion' },
];

const BACKDROPS: readonly { readonly value: StageBackdrop; readonly label: string }[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];
const WIDTHS: readonly { readonly value: WidthPreset; readonly label: string }[] = WIDTH_PRESETS.map((value) => ({ value, label: value === 'fit' ? 'Fit' : String(value) }));

interface Selection {
  readonly source: ComponentSource;
  readonly variants: VariantSet | null;
  readonly variantId: VariantId | null;
  readonly overrides: PropValues;
}

interface CatalogEntry {
  readonly id: ComponentId;
  readonly name: string;
  readonly revision: number;
  readonly variantCount: number;
}

function useTokens(systems: readonly DesignSystem[]): Readonly<Record<string, string>> {
  return useMemo(() => Object.assign({}, ...systems.map((system) => resolveTokens(system).values)), [systems]);
}

/** Roving-tab keyboard model for the section tabs. */
function onTabKey(event: KeyboardEvent<HTMLButtonElement>, current: Tab, choose: (tab: Tab) => void) {
  const index = TABS.findIndex((tab) => tab.id === current);
  const next = event.key === 'ArrowRight' ? (index + 1) % TABS.length
    : event.key === 'ArrowLeft' ? (index + TABS.length - 1) % TABS.length
      : event.key === 'Home' ? 0 : event.key === 'End' ? TABS.length - 1 : -1;
  if (next < 0) return;
  event.preventDefault();
  choose((TABS[next] as { id: Tab }).id);
}

/** Filter the catalog without changing the routed component or discarding work in the inspector. */
function LibraryNav({ id, hidden, catalog, current, onOpen }: {
  readonly id: string;
  readonly hidden: boolean;
  readonly catalog: readonly CatalogEntry[];
  readonly current: ComponentId | null;
  readonly onOpen: (id: ComponentId) => void;
}) {
  const [filter, setFilter] = useState('');
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const query = filter.trim().toLowerCase();
  const results = catalog.filter((entry) => entry.name.toLowerCase().includes(query) || entry.id.toLowerCase().includes(query));
  const clear = () => { setFilter(''); search.current?.focus(); };
  return <nav className="hqc-library" aria-label="Components" id={id} hidden={hidden}>
    <div className="hqc-filter">
      <TextField ref={search} type="search" label="Filter components" hideLabel placeholder="Filter components" value={filter}
        aria-describedby={`${id}-hint`} onChange={(event) => setFilter(event.currentTarget.value)}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Escape' && filter !== '') {
            event.preventDefault();
            event.stopPropagation();
            clear();
          } else if (event.key === 'ArrowDown' && results.length > 0) {
            event.preventDefault();
            list.current?.querySelector('button')?.focus();
          } else if (event.key === 'Enter' && results.length === 1 && results[0]) {
            event.preventDefault();
            onOpen(results[0].id);
          }
        }} />
      <span className="hq-sr-only" id={`${id}-hint`}>Search by name or ID. Down moves to results. Enter opens a single match. Escape clears.</span>
      <span className="hqc-meta" role="status">{query ? `${results.length} of ${catalog.length}` : `${catalog.length} component${catalog.length === 1 ? '' : 's'}`}</span>
    </div>
    {results.length === 0 ? <div className="hqc-no-results">
      <p className="hqc-note">No matches</p>
      <Button size="sm" variant="ghost" onClick={clear}>Clear filter</Button>
    </div> : <ul ref={list}>
      {results.map((entry) => <li key={entry.id}>
        <button type="button" className="hqc-lib-item hq-press" aria-current={current === entry.id ? 'true' : undefined}
          title={`${entry.name} · ${entry.id} · r${entry.revision} · ${entry.variantCount} variants`} onClick={() => onOpen(entry.id)}>
          <span className="hqc-lib-name">{entry.name}</span>
          <span className="hqc-lib-meta hqc-mono">{entry.id}</span>
        </button>
      </li>)}
    </ul>}
  </nav>;
}

function PanelToggle({ id, label, open, onToggle }: {
  readonly id: string;
  readonly label: 'Library' | 'Inspector';
  readonly open: boolean;
  readonly onToggle: () => void;
}) {
  const action = `${open ? 'Hide' : 'Show'} ${label.toLowerCase()}`;
  return <Button size="sm" variant="ghost" title={action} aria-label={action} aria-expanded={open} aria-controls={id} onClick={onToggle}>
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.3">
      <rect x="1.5" y="2" width="13" height="12" rx="2" />
      <path d={label === 'Library' ? 'M6 2v12' : 'M10 2v12'} />
    </svg>
    <span>{label}</span>
  </Button>;
}

interface StageProps {
  readonly selection: Selection;
  readonly larkspurSample: boolean;
  readonly placementKey: string;
  readonly input: RenderInput;
  readonly systems: readonly DesignSystem[];
  readonly tokens: Readonly<Record<string, string>>;
  readonly runner: ComponentRunnerPort | undefined;
  readonly backdrop: StageBackdrop;
  readonly width: WidthPreset;
  readonly onBackdrop: (value: StageBackdrop) => void;
  readonly onWidth: (value: WidthPreset) => void;
  readonly onSendToTaste: ComponentsWorkspaceProps['onSendToTaste'];
}

/** Keep the surface host and its ancestors untransformed for overlay placement. */
function Stage({ selection, larkspurSample, placementKey, input, systems, tokens, runner, backdrop, width, onBackdrop, onWidth, onSendToTaste }: StageProps) {
  const { source } = selection;
  const variantName = selection.variants?.variants.find((variant) => variant.id === input.variantId)?.name ?? 'Base';
  const changes = useChangeFlash(`${source.componentId}:${source.revision}`, input.props);
  const used = useMemo(() => tokensUsedBy(systems, source.componentId, tokens), [systems, source.componentId, tokens]);
  const illustration = larkspurSample && runner === undefined ? larkspurIllustration(input) : null;
  const tools = <div className="hqc-stage-tools">
    <SegmentedControl label="Backdrop" options={BACKDROPS} value={backdrop} onChange={onBackdrop} />
    <SegmentedControl label="Width" options={WIDTHS} value={width} onChange={onWidth} />
  </div>;
  return <div className="hqc-stage-block">
    <div className="hqc-stage-head">
      <h2 className="hqc-stage-title"><strong>{source.name}</strong> <span>{variantName} · r{source.revision}</span></h2>
      {onSendToTaste === undefined ? null : <Button size="sm" onClick={() => onSendToTaste({
        componentId: source.componentId, name: source.name, revision: source.revision, variantId: input.variantId, variantName,
      })} title="Queue this component and variant for a Taste rating">Rate taste</Button>}
    </div>
    {illustration === null && tools}
    <ComponentSurface source={source} input={input} runner={runner} backdrop={backdrop} placementKey={placementKey}
      illustration={illustration !== null} afterFrame={illustration !== null && tools}
      held={<HeldBlueprint source={source} variantName={variantName} variantKey={input.variantId ?? '~base'} props={input.props}
        width={width} tokens={used} changes={changes} illustration={illustration} />} />
  </div>;
}

export function ComponentsWorkspace({ library, clock, appearance, runner, larkspurSample = false, onSendToTaste, copyTokenId, view, itemId = null, onNavigate }: ComponentsWorkspaceProps) {
  const toast = useToast();
  const [ownTab, setOwnTab] = useState<Tab>('components');
  const tab = view ?? ownTab;
  const setTab = (next: Tab) => { if (onNavigate !== undefined && view !== undefined) onNavigate({ view: next }); else setOwnTab(next); };
  const [catalog, setCatalog] = useState<readonly CatalogEntry[]>([]);
  const [systems, setSystems] = useState<readonly DesignSystem[]>([]);
  const [studies, setStudies] = useState<readonly MotionStudy[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [reloading, setReloading] = useState(false);
  const [selection, setSelection] = useState<Selection | null>(null);
  const [studyIndex, setStudyIndex] = useState(0);
  const [motionTarget, setMotionTarget] = useState<ComponentSource | null>(null);
  const [motionProblem, setMotionProblem] = useState<string | null>(null);
  const [backdrop, setBackdrop] = useState<StageBackdrop>('grid');
  const [width, setWidth] = useState<WidthPreset>('fit');
  const tabRefs = useRef<Partial<Record<Tab, HTMLButtonElement | null>>>({});
  const [ownItem, setOwnItem] = useState<ComponentId | null>(null);
  const [openError, setOpenError] = useState<ComponentId | null>(null);
  const [openAttempt, setOpenAttempt] = useState(0);
  const [libraryOpen, setLibraryOpen] = useState(true);
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const libraryId = useId();
  const inspectorId = useId();
  const tokens = useTokens(systems);

  useEffect(() => {
    let live = true;
    setReloading(true);
    void (async () => {
      const entries: CatalogEntry[] = [];
      for (const id of await library.listComponents()) {
        const revision = (await library.revisions(id)).at(-1);
        if (revision === undefined) continue;
        const source = await library.getSource(id, revision);
        entries.push({ id, name: source.name, revision, variantCount: (await library.getVariants(source))?.variants.length ?? 0 });
      }
      const loadedSystems = await library.listDesignSystems();
      const loadedStudies: MotionStudy[] = [];
      for (const id of await library.listMotionStudies()) {
        const latest = (await library.motionRevisions(id)).at(-1);
        if (latest !== undefined) loadedStudies.push(await library.getMotionStudy(id, latest));
      }
      if (!live) return;
      setCatalog(entries);
      setSystems(loadedSystems);
      setStudies(loadedStudies);
      setLoaded(true);
      setLoadError(null);
    })().catch((error: unknown) => { if (live) setLoadError(String(error)); })
      .finally(() => { if (live) setReloading(false); });
    return () => { live = false; };
  }, [library, reloadKey]);

  // One request belongs to one destination. Returning to the current component also cancels an outstanding open.
  const current = selection?.source.componentId;
  const routed = catalog.find((entry) => entry.id === (itemId ?? ownItem ?? current))?.id;
  const unknownItem = loaded && itemId !== null && routed === undefined ? itemId : null;
  const target = routed ?? catalog[0]?.id;
  useEffect(() => {
    setOpenError(null);
    if (tab !== 'components' || target === undefined || current === target) return;
    let live = true;
    void (async () => {
      const session = await library.getSession(target);
      const revision = session?.revision ?? (await library.revisions(target)).at(-1);
      if (revision === undefined) throw new Error('Missing component revision');
      const source = await library.getSource(target, revision);
      const variants = await library.getVariants(source);
      if (live) setSelection({ source, variants, variantId: session?.variantId ?? null, overrides: session?.overrides ?? {} });
    })().catch(() => { if (live) setOpenError(target); });
    return () => { live = false; };
  }, [library, tab, target, current, openAttempt]);

  const openEntry = (id: ComponentId) => {
    if (onNavigate !== undefined && view !== undefined) onNavigate({ view: 'components', itemId: id });
    else setOwnItem(id);
  };

  const study = studies[studyIndex];
  useEffect(() => {
    let live = true;
    setMotionTarget(null);
    setMotionProblem(null);
    if (study?.component === undefined) return;
    void library.getSource(study.component.componentId, study.component.revision)
      .then((source) => { if (live) setMotionTarget(source); })
      .catch(() => { if (live) setMotionProblem('The study’s component revision is unavailable.'); });
    return () => { live = false; };
  }, [library, study]);

  const input = useMemo(() => {
    if (selection === null) return null;
    try {
      return resolveRenderInput(selection.source, selection.variants, selection.variantId, selection.overrides, tokens);
    } catch {
      return resolveRenderInput(selection.source, selection.variants, null, {}, tokens);
    }
  }, [selection, tokens]);

  const motionInput = useMemo(() => (motionTarget === null ? null : resolveRenderInput(motionTarget, null, null, {}, tokens)), [motionTarget, tokens]);

  const update = (next: Selection) => {
    setSelection(next);
    // Only the panel session is persisted; the source revision is never written here.
    void library.saveSession(next.source, next.variants, next.variantId, next.overrides)
      .catch(() => toast.error('Could not save your selection', { id: 'hqc-session-save', description: 'It is kept for this session only.' }));
  };

  const choose = (next: Tab) => {
    setTab(next);
    tabRefs.current[next]?.focus();
  };
  const retry = () => setReloadKey((key) => key + 1);

  return <div className="hqc-root" data-appearance={appearance}>
    <div className="hqc-toolbar">
      <div className="hqc-tabs" role="tablist" aria-label="Components and motion">
        {TABS.map((item) => <button
          key={item.id}
          ref={(element) => { tabRefs.current[item.id] = element; }}
          type="button"
          role="tab"
          id={`hqc-tab-${item.id}`}
          aria-selected={tab === item.id}
          aria-controls={`hqc-panel-${item.id}`}
          tabIndex={tab === item.id ? 0 : -1}
          onClick={() => setTab(item.id)}
          onKeyDown={(event) => onTabKey(event, tab, choose)}
        >{item.label}</button>)}
      </div>
      {tab === 'components' && catalog.length > 0 && <div className="hqc-panel-toggles" role="group" aria-label="Workspace panels">
        <PanelToggle id={libraryId} label="Library" open={libraryOpen} onToggle={() => setLibraryOpen(!libraryOpen)} />
        {selection !== null && <PanelToggle id={inspectorId} label="Inspector" open={inspectorOpen} onToggle={() => setInspectorOpen(!inspectorOpen)} />}
      </div>}
    </div>
    {loadError !== null && loaded ? <InlineNotice tone="danger" title="Could not load components"
      actions={[{ label: 'Retry', onAction: retry, busy: reloading, busyLabel: 'Retrying' }]}>
      Showing what loaded earlier. Nothing was changed.
    </InlineNotice> : null}

    {!loaded && loadError !== null ? <StateView state="error" title="Could not load components" description={loadError} action={{ label: 'Try again', onAction: retry }} /> : null}
    {!loaded && loadError === null ? <div className="hqc-loading" aria-busy="true">
      <p className="hqc-visually-hidden" role="status">Loading components…</p>
      <Skeleton shape="block" height="36px" />
      <Skeleton shape="block" height="96px" />
      <Skeleton shape="block" height="220px" />
    </div> : null}

    {loaded && tab === 'components' && unknownItem !== null ? <InlineNotice tone="warning" title="That component isn’t in this library">
      “{unknownItem}” isn’t one of this project’s components, so the first one is shown. Pick another from the library.
    </InlineNotice> : null}
    {tab === 'components' && openError !== null && <InlineNotice tone="danger" title={`Could not open ${openError}`}
      actions={[{ label: 'Retry', onAction: () => setOpenAttempt((attempt) => attempt + 1) }]}>
      {selection === null ? 'Try again or choose another component.' : `Still showing ${selection.source.name}.`}
    </InlineNotice>}
    {loaded && tab === 'components' ? <div role="tabpanel" id="hqc-panel-components" aria-labelledby="hqc-tab-components" className="hqc-bench">
      {catalog.length === 0 ? <div className="hqc-empty">
        <p className="hqc-note">This project has no components yet. Components are listed here once the project has them.</p>
        <div className="hqc-empty-actions">
          <Button size="sm" onClick={() => setTab('tokens')}>See tokens</Button>
          <Button size="sm" onClick={() => setTab('motion')}>See motion studies</Button>
        </div>
      </div> : <>
        <LibraryNav id={libraryId} hidden={!libraryOpen} catalog={catalog} current={current ?? null} onOpen={openEntry} />
        {selection === null || input === null ? (openError === null && <div className="hqc-loading hqc-bench-loading" aria-busy="true">
          <Skeleton shape="block" height="96px" />
          <Skeleton shape="block" height="220px" />
        </div>) : <>
          <section className="hqc-preview" aria-label="Component preview" aria-busy={current !== target && openError === null}>
            <Stage selection={selection} input={input} systems={systems} tokens={tokens} runner={runner} larkspurSample={larkspurSample}
              placementKey={`${libraryOpen}-${inspectorOpen}`} backdrop={backdrop} width={width}
              onBackdrop={setBackdrop} onWidth={setWidth} onSendToTaste={onSendToTaste} />
            <VariantStrip source={selection.source} variants={selection.variants} variantId={input.variantId}
              onSelect={(variantId) => update({ ...selection, variantId })} />
          </section>
          <div id={inspectorId} className="hqc-inspector" hidden={!inspectorOpen}>
            <PropsPanel key={selection.source.digest}
              source={selection.source}
              variants={selection.variants}
              variantId={input.variantId}
              overrides={selection.overrides}
              resolved={input.props}
              onOverrides={(overrides) => update({ ...selection, overrides })}
            />
          </div>
        </>}
      </>}
    </div> : null}

    {loaded && tab === 'tokens' ? <div role="tabpanel" id="hqc-panel-tokens" aria-labelledby="hqc-tab-tokens">
      {systems.length === 0 ? <div className="hqc-empty">
        <p className="hqc-note">This project has no design system yet, so there are no tokens to show. Tokens appear here when it has one.</p>
        <div className="hqc-empty-actions"><Button size="sm" onClick={() => setTab('components')}>Back to components</Button></div>
      </div> : systems.map((system) => <TokenBoard key={system.id} system={system} copyTokenId={copyTokenId} />)}
    </div> : null}

    {loaded && tab === 'motion' ? <div role="tabpanel" id="hqc-panel-motion" aria-labelledby="hqc-tab-motion">
      {motionProblem === null ? null : <InlineNotice tone="warning" title="Study component unavailable">{motionProblem}</InlineNotice>}
      {studies.length > 1 ? <label className="hqc-field">Study
        <select value={studyIndex} onChange={(event) => setStudyIndex(Number(event.target.value))}>
          {studies.map((item, index) => <option key={item.id} value={index}>{item.title}</option>)}
        </select>
      </label> : null}
      {study === undefined ? <div className="hqc-empty">
        <p className="hqc-note">This project has no motion studies yet. A study replays how one component moves; it needs a component to study.</p>
        <div className="hqc-empty-actions"><Button size="sm" onClick={() => setTab('components')}>Back to components</Button></div>
      </div> : <MotionPlayer
        study={study}
        target={motionTarget === null || motionInput === null ? null : { source: motionTarget, input: motionInput }}
        clock={clock}
        runner={runner}
        onSaveDraft={async (draft) => {
          const saved = await library.saveMotionStudy(draft);
          setStudies((current) => current.map((item, index) => (index === studyIndex ? saved : item)));
          return saved;
        }}
      />}
    </div> : null}
  </div>;
}
