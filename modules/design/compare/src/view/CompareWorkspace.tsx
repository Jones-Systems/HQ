import {
  Button, InlineNotice, Menu, Presence, Skeleton, StatusChip, StatusIndicator, useAsyncAction, useToast,
} from '@hq/ui';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { CompareController, ControllerError } from '../controller.ts';
import { parseVersionId } from '../ids.ts';
import { baselineOf, MAX_PANELS, type Panel } from '../model.ts';
import { parseViewport, sameViewport } from '../presets.ts';
import { ComparePanel, type PanelActions, type PanelSlots } from './ComparePanel.tsx';
import { ActionButton, chain, flattenVersions, labelVersions, localScroll } from './parts.tsx';
import { SwipeStage } from './SwipeStage.tsx';
import { BeforeAfter, BeforeAfterControls, CompareMatrix, pairAvailability, type BeforeAfterSide } from './modes.tsx';
import { PANEL_GAP, stripNavigation, usePanelStrip } from './strip.ts';
import { applyViewportMatch, crossfadeReason, planViewportMatch, SWIPE_DEFAULT, swipeAvailability, type CompareMode } from './swipe.ts';

/** What the toolbar tells the composition's slot, so tools it adds can step aside (and say why) in swipe mode. */
export interface CompareToolsContext {
  readonly mode: CompareMode;
  /** A derived preview has no single capture to annotate. */
  readonly crossfade: boolean;
  /** False until the comparison has a panel. */
  readonly hasPanels: boolean;
  /** True when at least one panel shows a static capture, which is what marks attach to. */
  readonly hasCapture: boolean;
}

export interface CompareWorkspaceProps extends PanelSlots {
  readonly controller: CompareController;
  readonly title?: string;
  /** Extra tools at the end of the toolbar, for example annotation tools. */
  readonly renderTools?: (context: CompareToolsContext) => ReactNode;
  /** Opens Projects, where versions are added. Without it the empty state still says where to go, but can't take you there. */
  readonly onOpenProjects?: () => void;
  /** The layout, when a route owns it. Without it the workspace keeps the choice itself, starting side by side. */
  readonly mode?: CompareMode;
  /** Called when a layout is chosen. With `mode`, the caller stores the choice (for example in the route). */
  readonly onModeChange?: (mode: CompareMode) => void;
}

const ERROR_TEXT: Readonly<Record<ControllerError, string>> = {
  'unknown-panel': 'That panel no longer exists.',
  'duplicate-panel': 'A panel with that identity already exists.',
  'too-many-panels': 'The comparison already has the maximum number of panels.',
  'last-panel': 'A comparison keeps at least one panel.',
  'static-viewport-fixed': 'A static capture keeps the viewport it was captured at. Choose a capture at another viewport or switch to live preview.',
  'no-capture': 'That version has no saved capture. Choose a version with a capture.',
  'no-capture-at-viewport': 'This version has no capture at that viewport.',
  'capture-version-mismatch': 'The capture does not belong to the chosen version, so it is not shown.',
  'unknown-preset': 'Unknown viewport preset.',
  'unknown-version': 'That exact version is not available.',
  'save-failed': 'The layout could not be saved. Your changes are still here.',
  'disposed': 'This comparison is closed.',
};

function useActions(controller: CompareController, panel: Panel): PanelActions {
  return useMemo(() => ({
    resize: (width) => controller.resize(panel.id, width),
    scroll: (position) => controller.scroll(panel.id, position),
    setRole: (role) => controller.setRole(panel.id, role),
    applyPreset: (presetId) => controller.applyPreset(panel.id, presetId),
    selectVersion: (raw, mode) => {
      const id = parseVersionId(raw);
      if (id !== null) void controller.selectVersion(panel.id, id, mode);
    },
    addPanel: () => controller.addPanel(panel.id),
    removePanel: () => {
      const panels = controller.getSnapshot().comparison.panels;
      const at = panels.findIndex((item) => item.id === panel.id);
      const neighbour = panels[at + 1] ?? panels[at - 1];
      controller.removePanel(panel.id);
      // The removed panel took focus with it; hand it to the nearest panel's Details button.
      if (neighbour !== undefined) requestAnimationFrame(() => {
        const target = [...document.querySelectorAll('[data-panel-id]')].find((element) => element.getAttribute('data-panel-id') === neighbour.id);
        target?.querySelector<HTMLElement>('.cmp-details-toggle')?.focus();
      });
    },
  }), [controller, panel.id]);
}

function PanelSlot(props: Omit<Parameters<typeof ComparePanel>[0], 'actions'> & { readonly controller: CompareController }) {
  const { controller, ...rest } = props;
  return <ComparePanel {...rest} actions={useActions(controller, rest.panel)} />;
}

function SwipeSlot({ controller, ...rest }: Omit<Parameters<typeof SwipeStage>[0], 'baselineActions' | 'candidateActions'> & { readonly controller: CompareController }) {
  const baselineActions = useActions(controller, rest.pair.baseline);
  const candidateActions = useActions(controller, rest.pair.candidate);
  return <SwipeStage {...rest} baselineActions={baselineActions} candidateActions={candidateActions} />;
}

const PLUS = <svg width="12" height="12" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M8 3v10M3 8h10" /></svg>;

function PanelNavigation({ strip, widths, width, move }: ReturnType<typeof usePanelStrip>) {
  const [left, setLeft] = useState(0);
  useEffect(() => {
    const element = strip.current;
    if (!element) return;
    const read = () => setLeft(element.scrollLeft);
    read();
    element.addEventListener('scroll', read);
    return () => element.removeEventListener('scroll', read);
  }, [strip]);
  const range = stripNavigation(widths, width, left);
  if (!range) return null;
  return <div className="cmp-navigation" role="group" aria-label="Panel navigation">
    <ActionButton size="sm" variant="ghost" aria-label="Previous panel" title="Previous panel"
      reason={range.previous === null ? 'At the first panel.' : null} onAction={() => move(range.previous)}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
    </ActionButton>
    <span aria-live="polite">{range.first}{range.last !== range.first && `–${range.last}`} / {widths.length}</span>
    <ActionButton size="sm" variant="ghost" aria-label="Next panel" title="Next panel"
      reason={range.next === null ? 'At the last panel.' : null} onAction={() => move(range.next)}>
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
    </ActionButton>
  </div>;
}

/** All four layouts share one exact set of pinned panels. Viewing aids are local to this workspace. */
export function CompareWorkspace({ controller, title = 'Compare', renderTools, onOpenProjects, mode: modeProp, onModeChange, renderOverlay, renderHostSurface, overlaysOpen, rendererZoomFactor, onHostSurfacePlacement }: CompareWorkspaceProps) {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const toast = useToast();
  const [actualSize, setActualSize] = useState(false);
  const [blend, setBlend] = useState<{ controller: CompareController; mode: CompareMode; panels: readonly Panel[] } | null>(null);
  const [ownMode, setOwnMode] = useState<CompareMode>('side-by-side');
  const mode = modeProp ?? ownMode;
  const setMode = (next: CompareMode) => { setBlend(null); setOwnMode(next); onModeChange?.(next); };
  const [swipe, setSwipe] = useState(SWIPE_DEFAULT);
  const [side, setSide] = useState<BeforeAfterSide>('before');
  const { comparison } = snapshot;
  const { panels } = comparison;
  const baseline = baselineOf(comparison);
  const leader = baseline ?? panels[0] ?? null;

  // Versions are added in Projects, away from this view, so every visit reads the catalog again.
  useEffect(() => { void controller.loadCatalog({ refresh: true }); }, [controller]);

  const catalogVersions = useMemo(() => labelVersions(flattenVersions(snapshot.versions), snapshot.catalog.views),
    [snapshot.versions, snapshot.catalog.views]);
  const availability = useMemo(() => swipeAvailability(panels, snapshot.runtime), [panels, snapshot.runtime]);
  const beforeAfter = useMemo(() => pairAvailability(panels), [panels]);
  // A layout that can't be shown yet (a route can ask for any) falls back to the strip, and the page says why.
  const unavailable = mode === 'swipe' && !availability.ok ? availability.reason
    : mode === 'before-after' && !beforeAfter.ok ? beforeAfter.reason : null;
  const effective: CompareMode = unavailable !== null || (mode === 'matrix' && panels.length === 0 && catalogVersions.length === 0) ? 'side-by-side' : mode;
  const choicesFor = (panel: Panel) => {
    if (catalogVersions.length > 0) return catalogVersions;
    const own = snapshot.runtime.get(panel.id)?.version;
    return own == null ? undefined : snapshot.versions.get(own.viewId);
  };

  const showingStrip = effective === 'side-by-side' && panels.length > 0;
  const layout = usePanelStrip(panels, showingStrip, actualSize);

  const save = useAsyncAction(async () => {
    if (!(await controller.save())) throw new Error('Your layout changes are still on this screen. Nothing was lost.');
  }, { error: 'Couldn’t save the layout', retry: true });
  const failed = snapshot.lastError === 'save-failed';
  const saveState = save.pending ? 'saving' : failed ? 'failed' : snapshot.dirty ? 'dirty' : 'saved';

  const mismatched = leader === null ? [] : panels.filter((panel) => !sameViewport(panel.viewport, leader.viewport));
  const matchReason = leader === null ? 'Add a panel first.'
    : mismatched.length === 0 ? `Every panel already uses the ${baseline === null ? 'first panel’s' : 'baseline’s'} viewport.`
      : parseViewport(leader.viewport) === null ? 'This capture exceeds the live preview viewport limits.'
      : mismatched.every((panel) => panel.source.kind === 'static-capture')
        ? 'The other panels are static captures, which keep the viewport they were captured at.' : null;
  const matchAll = () => {
    if (leader === null) return;
    const skipped = controller.matchViewports(leader.id);
    if (skipped.length > 0) {
      toast.show({
        tone: 'info', title: 'Matched the live panels',
        description: `${skipped.length === 1 ? 'One static capture keeps' : `${skipped.length} static captures keep`} the viewport it was captured at.`,
      });
    }
  };

  let add: ReactNode;
  if (panels.length >= MAX_PANELS) {
    add = <ActionButton size="sm" reason={`A comparison holds up to ${MAX_PANELS} panels.`} onAction={() => undefined}>Add panel</ActionButton>;
  } else if (catalogVersions.length > 0) {
    add = <Menu size="sm" trigger={<>{PLUS} Add panel</>} items={catalogVersions.map((version) => {
      const disabled = version.captures.length === 0 && snapshot.preview === null;
      return { id: version.versionId, label: disabled ? `${version.label} (no capture)` : version.label, disabled,
        onSelect: () => { void controller.addVersionPanel(version.versionId); } };
    })} />;
  } else {
    const loading = snapshot.catalog.status === 'idle' || snapshot.catalog.status === 'loading';
    add = <ActionButton size="sm" reason={loading ? 'Loading the versions you can add…'
      : snapshot.catalog.status === 'failed' ? 'Retry loading versions first.' : 'There are no versions to add yet. Add versions in Projects.'}
      onAction={() => undefined}>Add panel</ActionButton>;
  }

  const shownError = useRef<ControllerError | null>(null);
  const inlineError = snapshot.lastError !== null && snapshot.lastError !== 'save-failed' ? snapshot.lastError : null;
  if (inlineError !== null) shownError.current = inlineError;

  const pair = availability.ok ? availability.pair : null;
  const pairLayout = effective === 'before-after' || effective === 'swipe';
  const fadeReason = crossfadeReason(pair, snapshot.runtime);
  // The panel objects change on document scroll. Only the ordered pins and their geometry own the outer pan.
  const left = beforeAfter.ok ? beforeAfter.pair.baseline : null;
  const right = beforeAfter.ok ? beforeAfter.pair.candidate : null;
  const leftRuntime = left && snapshot.runtime.get(left.id);
  const rightRuntime = right && snapshot.runtime.get(right.id);
  const compatible = left?.source.kind === 'static-capture' && right?.source.kind === 'static-capture'
    && leftRuntime?.status === 'ready' && rightRuntime?.status === 'ready' && sameViewport(left.viewport, right.viewport);
  const panRef = useMemo(() => localScroll(actualSize && compatible), [
    controller, effective, actualSize, compatible, left?.id, left?.source, left?.viewport, leftRuntime?.imageSize,
    right?.id, right?.source, right?.viewport, rightRuntime?.imageSize,
  ]);
  // Invalidate synchronously. A route or source change must never play a frame of the next pair.
  const crossfade = pairLayout && fadeReason === null && blend?.controller === controller
    && blend.mode === effective && blend.panels === panels;
  useEffect(() => { if (!crossfade && blend !== null) setBlend(null); }, [blend, crossfade]);
  const matchPlan = pair === null ? null : planViewportMatch(pair, (panel) => snapshot.runtime.get(panel.id)?.version ?? null);
  const hasCapture = panels.some((panel) => panel.source.kind === 'static-capture');

  let content: ReactNode;
  if (snapshot.catalog.status === 'failed' && panels.length === 0) {
    content = null;
  } else if (effective === 'matrix') {
    content = <CompareMatrix controller={controller} snapshot={snapshot} />;
  } else if (panels.length === 0) {
    const loading = snapshot.catalog.status === 'idle' || snapshot.catalog.status === 'loading';
    content = <div className="cmp-empty-state hq-enter-fade" aria-busy={loading || undefined}>
      {loading ? <>
        <Skeleton shape="text" lines={2} width="240px" />
        <span role="status" className="cmp-empty-status">Loading versions…</span>
      </> : <>
        <h2>Nothing to compare yet</h2>
        <p>{catalogVersions.length > 0 ? 'Choose a version to start comparing.' : 'Add versions in Projects to compare them.'}</p>
        <div className="cmp-empty-actions">
          {catalogVersions.length > 0 && add}
          <ActionButton size="sm" variant={catalogVersions.length > 0 ? 'secondary' : 'primary'}
            reason={onOpenProjects === undefined ? 'Projects isn’t available from here.' : null} onAction={() => onOpenProjects?.()}>Open Projects</ActionButton>
        </div>
      </>}
    </div>;
  } else if (effective === 'before-after' && !crossfade && beforeAfter.ok) {
    content = <BeforeAfter pair={beforeAfter.pair} side={side} onSide={setSide} renderPanel={(panel) => <PanelSlot controller={controller} panel={panel} actualSize={actualSize} panRef={panRef} fullFrame
      index={panels.indexOf(panel)} runtime={snapshot.runtime.get(panel.id)} versions={choicesFor(panel)} preview={snapshot.preview}
      canRemove={panels.length > 1} canAdd={panels.length < MAX_PANELS} renderOverlay={renderOverlay} renderHostSurface={renderHostSurface}
      overlaysOpen={overlaysOpen} rendererZoomFactor={rendererZoomFactor} onHostSurfacePlacement={onHostSurfacePlacement} />} />;
  } else if ((effective === 'swipe' || crossfade) && pair !== null) {
    content = <SwipeSlot controller={controller} pair={pair} baselineRuntime={snapshot.runtime.get(pair.baseline.id)}
      candidateRuntime={snapshot.runtime.get(pair.candidate.id)} baselineChoices={choicesFor(pair.baseline) ?? []} candidateChoices={choicesFor(pair.candidate) ?? []}
      value={swipe} onChange={setSwipe} matchPlan={matchPlan} onMatch={() => { if (matchPlan !== null) applyViewportMatch(controller, matchPlan); }}
      actualSize={actualSize} panRef={panRef} documentStart={effective === 'before-after' ? (side === 'before' ? pair.baseline : pair.candidate).scroll : undefined}
      onEndCrossfade={crossfade ? () => setBlend(null) : undefined} />;
  } else {
    content = <div className="cmp-strip" ref={layout.strip} style={{ gap: PANEL_GAP }}>
      {panels.map((panel, index) => <PanelSlot key={panel.id} controller={controller} panel={panel} index={index} actualSize={actualSize}
        displayWidth={layout.widths[index]} onResizePanel={layout.resize}
        runtime={snapshot.runtime.get(panel.id)} versions={choicesFor(panel)}
        preview={snapshot.preview} canRemove={panels.length > 1} canAdd={panels.length < MAX_PANELS}
        renderOverlay={renderOverlay} renderHostSurface={renderHostSurface}
        overlaysOpen={overlaysOpen} rendererZoomFactor={rendererZoomFactor} onHostSurfacePlacement={onHostSurfacePlacement} />)}
    </div>;
  }

  return <div className="cmp-workspace">
    <div className="cmp-toolbar" role="group" aria-label="Comparison">
      <div className="cmp-toolbar-group">
        <h1 className="hq-sr-only">{title}</h1>
        <div className="cmp-segmented" role="group" aria-label="Comparison mode">
          <Button size="sm" variant="ghost" aria-pressed={effective === 'side-by-side'} onClick={() => setMode('side-by-side')}>Side by side</Button>
          <ActionButton size="sm" variant="ghost" aria-pressed={effective === 'before-after'} reason={beforeAfter.ok ? null : beforeAfter.reason}
            onAction={() => setMode('before-after')}>Before / after</ActionButton>
          <ActionButton size="sm" variant="ghost" aria-pressed={effective === 'swipe'} reason={availability.ok ? null : availability.reason}
            onAction={() => setMode('swipe')}>Swipe</ActionButton>
          <Button size="sm" variant="ghost" aria-pressed={effective === 'matrix'} onClick={() => setMode('matrix')}>Matrix</Button>
        </div>
        {panels.length > 0 && effective !== 'matrix' && <label className="cmp-select">
          <span className="hq-sr-only">Capture size</span>
          <select value={actualSize ? 'actual' : showingStrip && layout.custom ? 'custom' : 'fit'}
            onChange={(event) => {
              setBlend(null);
              if (showingStrip) layout.setCustom(event.target.value === 'custom');
              setActualSize(event.target.value === 'actual');
            }}>
            <option value="fit">Fit</option>
            <option value="actual">100%</option>
            {showingStrip && <option value="custom" title="Fit captures within individual panel widths">Custom</option>}
          </select>
        </label>}
        {pairLayout && <ActionButton size="sm" aria-pressed={crossfade} reason={fadeReason}
          onAction={() => setBlend(crossfade ? null : { controller, mode: effective, panels })}>Crossfade</ActionButton>}
        {showingStrip && <ActionButton size="sm" variant="ghost" aria-pressed={comparison.syncScroll} className="cmp-sync"
          reason={panels.length < 2 ? 'Add a second panel to sync scrolling.' : null}
          onAction={() => controller.setSyncScroll(!comparison.syncScroll, leader?.id ?? null)}>
          Synced scroll <span className="cmp-toggle-state">{comparison.syncScroll ? 'On' : 'Off'}</span>
        </ActionButton>}
        {!pairLayout && <ActionButton size="sm" variant="ghost" className="cmp-match" reason={matchReason} onAction={matchAll}>Match viewports</ActionButton>}
      </div>
      <div className="cmp-toolbar-group cmp-toolbar-context">
        {panels.length > 0 && !pairLayout && add}
        {showingStrip && <PanelNavigation {...layout} />}
        {effective === 'before-after' && !crossfade && <BeforeAfterControls side={side} onSide={setSide} />}
      </div>
      <div className="cmp-toolbar-group cmp-toolbar-end">
        {renderTools?.({ mode: effective, crossfade, hasPanels: panels.length > 0, hasCapture })}
        <span key={saveState} className={chain('cmp-save-state', saveState === 'saved' && save.status === 'success' && 'hq-flash')}>
          {saveState === 'saving' ? <StatusIndicator tone="neutral" busy label="Saving…" />
            : saveState === 'failed' ? <StatusIndicator tone="danger" label="Couldn’t save" detail="changes kept here" action={{ label: 'Retry', onAction: () => { void save.run(); } }} />
              : saveState === 'dirty' ? <StatusIndicator tone="warning" label="Unsaved changes" />
                : <StatusIndicator tone="success" label="Saved" />}
        </span>
        <ActionButton size="sm" variant={snapshot.dirty || failed ? 'secondary' : 'ghost'} busy={save.pending} busyLabel="Saving…" reason={snapshot.dirty || failed || save.pending ? null : 'There are no unsaved changes.'}
          onAction={() => { void save.run(); }}>Save layout</ActionButton>
        {snapshot.preview?.qualification === 'labelled-fake' && <StatusChip tone="info" label="Labelled fake previews" className="cmp-example" />}
      </div>
    </div>
    <Presence show={inlineError !== null} motion="collapse" initial={false}>
      <div className="cmp-notice-slot">
        <InlineNotice tone="warning" variant="bar" title="Nothing changed" onDismiss={() => controller.dismissError()}>
          {shownError.current === null ? '' : ERROR_TEXT[shownError.current]}
        </InlineNotice>
      </div>
    </Presence>
    {snapshot.catalog.status === 'failed' && <InlineNotice tone="warning" variant="bar" title="Couldn’t load all versions"
      actions={[{ label: 'Retry', onAction: () => { void controller.loadCatalog(); } }]} />}
    {unavailable !== null && panels.length > 0 && <p className="cmp-mode-note hq-enter-fade" role="status" data-mode-fallback={mode}>
      Showing side by side instead. {unavailable}
    </p>}
    {content}
  </div>;
}
