import { withSectionErrorBoundary } from './SectionErrorBoundary.tsx';
import { use, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { animateElement, Button, Dialog, InlineNotice, Portal, Select, useReducedMotion, useToast } from '@hq/ui';
import { itemIdOf, itemSub } from '../../../ui/src/navigation.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import type { FlowDocument, Screen, ScreenId } from '../../../flows/src/contract.ts';
import type { FlowRepository } from '../../../flows/src/repository.ts';
import { otherProjectFlows, type OtherProjectFlow } from '../flow-lookup.ts';
import type { InteractiveSnapshot } from '../interactive-workspace.ts';
import { FlowsWorkspace, parseFlowMode, type FlowMode, type FlowsUi } from '../../../flows/src/views.ts';
import '../../../flows/src/flows.css';
import '../../../flows/src/flow-authoring.css';
import { flowPlaces, rememberScreen, rememberedScreen } from '../flow-selection.ts';
import { ScreenReviewDialog } from './ScreenReviewDialog.tsx';
import { FlowAuthoring } from './FlowAuthoring.tsx';
import { FlowAction } from './FlowAction.tsx';
import { FAKE_TAG, SYNTHETIC_TAG } from '../labels.ts';
import { useFlowCapturePreviews } from '../flow-captures.ts';
import { catalogProject, interactiveTarget, type InteractiveCatalogItem } from '../runtime-ports.ts';
import { sendToTaste, useHandoffQueue } from '../sources/taste-handoff.ts';

import { useDesignProject, useDesignWorkspace } from '../workspace-context.tsx';
import { useProjectContentRevision } from '../content-revision.ts';
import { InteractivePanel } from './InteractivePanel.tsx';
import { FlowModeSwitch } from './FlowModeSwitch.tsx';
import { ProjectScope } from './ProjectScope.tsx';
import { SectionFrame } from './SectionFrame.tsx';

type DesignWorkspace = import('../workspace.ts').DesignWorkspace;

const screensText = (count: number): string => `${count} ${count === 1 ? 'screen' : 'screens'}`;

/** F1's motion and notice primitives, handed to the section, which never imports `@hq/ui` itself. */
function useFlowsUi(): FlowsUi {
  const reduced = useReducedMotion();
  return useMemo<FlowsUi>(() => ({
    motion: { reduced, animate: animateElement },
    action: ({ reason, hint, ...props }) => <FlowAction reason={reason} hint={hint} {...props} />,
    focus: (title, player, close) => <Portal>
      <Dialog open className="hqd-flows__focus" title={title} onClose={close}>{player}</Dialog>
    </Portal>,
    notice: (notice) => <InlineNotice tone={notice.tone} title={notice.title}>{notice.detail}</InlineNotice>,
  }), [reduced]);
}

/** "Rate this flow": queues the flow for Taste and confirms with one toast that can open Taste. Nothing is rated here. */
function useRateFlow(flow: FlowDocument | null, navigate: DesignSectionProps['navigate']): { readonly onRate?: () => void; readonly rated?: boolean } {
  const toast = useToast();
  const { tasteQueue } = useDesignWorkspace();
  const queue = useHandoffQueue(tasteQueue);
  if (flow === null) return {};
  return {
    rated: queue.some((item) => item.kind === 'flow' && item.id === flow.id),
    onRate: () => { sendToTaste({ id: flow.id, kind: 'flow', label: flow.title, detail: screensText(flow.screens.length), from: 'flows' }, navigate, toast, tasteQueue); },
  };
}

/** Flows whose screens pin exact project versions; the binding of each screen is shown, never assumed. */
function FlowsViewContent({ context: shell, navigate, sub, subExplicit, navigateSub, state, surface }: DesignSectionProps) {
  const workspace = useDesignWorkspace();
  // The project opened in Projects (or the sample), not only the shell's: Flows works on the same project as Review.
  const context = useDesignProject(shell);
  const modes = { mode: parseFlowMode(sub), onModeChange: navigateSub } as const;
  if (workspace.bridged) return <BridgedFlows context={context} navigate={navigate} workspace={workspace}
    state={state} surface={surface} sub={sub} subExplicit={subExplicit} navigateSub={navigateSub} />;
  return <ExampleFlows context={context} navigate={navigate} workspace={workspace} {...modes} />;
}

function ExampleFlows({ context, navigate, workspace, mode, onModeChange }: { mode: FlowMode; onModeChange: (mode: FlowMode) => void; navigate: DesignSectionProps['navigate']; context: DesignSectionProps['context']; workspace: Extract<DesignWorkspace, { bridged: false }> }) {
  const revision = useProjectContentRevision(workspace, context.id);
  const { flow, binding, previews, warm } = use(workspace.flowsFor(context, { revision }));
  const ui = useFlowsUi();
  const rate = useRateFlow(flow, navigate);
  return <SectionFrame lane="T11 flows" entry="flows/src/views.ts › FlowsWorkspace" tags={[FAKE_TAG, SYNTHETIC_TAG]}
    notes={[previews.label, `${warm.loaded} thumbnails verified, ${warm.failed.length} failed`]}>
    <FlowsWorkspace key={flow.id} flow={flow} previews={previews} ui={ui} {...rate} mode={mode} onModeChange={onModeChange} modeSwitcher={<FlowModeSwitch mode={mode} onChange={onModeChange} />}
      pins={{ scope: `project ${flow.projectId}`, sameProject: binding.sameProject, items: binding.screens }} />
  </SectionFrame>;
}

/** A captured state is the JSON string of the URL hash; anything else is not a live location. */
function liveLocation(screen: Screen): string | null {
  if (screen.state === '') return screen.route;
  try { const hash: unknown = JSON.parse(screen.state); return typeof hash === 'string' && (hash === '' || hash.startsWith('#')) ? screen.route + hash : null; }
  catch { return null; }
}

type LibraryProps = Pick<DesignSectionProps, 'context' | 'navigate' | 'navigateSub' | 'sub' | 'subExplicit' | 'state' | 'surface'> & {
  readonly workspace: Extract<DesignWorkspace, { bridged: true }>;
};

function switchHold(live: InteractiveSnapshot, available: boolean) {
  if (!available) return 'Project selection is unavailable in this workspace.';
  if (live.destinationEditing) return 'Apply or cancel the capture destination change before switching projects.';
  if (live.held) return 'Check the earlier action before switching projects.';
  return live.busy ? 'Wait for the current action to finish before switching projects.' : null;
}

function BridgedFlows(props: LibraryProps) {
  const { workspace, context, navigate, navigateSub } = props;
  const { interactive } = workspace;
  const panel = useRef<HTMLDivElement>(null);
  const live = useSyncExternalStore(interactive.subscribe, interactive.snapshot, interactive.snapshot);
  const hasTarget = useMemo(() => live.items.some(item => interactiveTarget(item)), [live.items]);
  const showLive = Boolean(live.session || hasTarget || live.error);
  const [destination, setDestination] = useState<OtherProjectFlow | null>(null);
  // select() closes the old preview and changes the project before its flow read completes.
  // Route once, only after that exact source and walkthrough have both been confirmed.
  useEffect(() => {
    if (!destination) return;
    setDestination(null);
    const current = interactive.snapshot();
    if (context.id === destination.projectId && current.selected === destination.item
      && current.flow?.id === destination.id && current.flow.projectId === destination.projectId
      && current.flow.screens.length && !switchHold(current, interactive.selectProjectAvailable)) {
      navigateSub(itemSub(destination.id));
    }
  }, [destination, context.id, interactive, navigateSub]);
  const switchProject = (other: OtherProjectFlow) => {
    const current = interactive.snapshot();
    if (current.items !== live.items || current.selected !== live.selected || current.session?.sessionId !== live.session?.sessionId
      || switchHold(current, interactive.selectProjectAvailable)) return;
    void interactive.select(other.item).then(ok => {
      if (ok) setDestination(other);
    });
  };
  return <SectionFrame lane="T11 flows" entry="flows/src/views.ts › FlowsWorkspace" tags={[workspace.storageTag]} scope={<ProjectScope project={context} navigate={navigate} />}>
    <FlowLibrary key={context.id} {...props} switchProject={switchProject}
      showPreview={showLive ? () => panel.current?.scrollIntoView({ block: 'start' }) : null} />
    {workspace.interactive.catalogAvailable && <div ref={panel} className="hqd-flows__preview" hidden={!showLive}>
      <InteractivePanel context={context} navigate={navigate} />
    </div>}
  </SectionFrame>;
}

function useOtherFlows(workspace: LibraryProps['workspace'], repository: FlowRepository, items: readonly InteractiveCatalogItem[], project: string) {
  const [result, setResult] = useState<{
    items: readonly InteractiveCatalogItem[];
    repository: FlowRepository;
    choices: readonly OtherProjectFlow[];
    signal: AbortSignal;
  } | null>(null);
  useEffect(() => {
    if (!items.length) { setResult(null); return; }
    let request: AbortController;
    const refresh = () => {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      setResult(null);
      void Promise.resolve().then(() => otherProjectFlows(repository, items, project, signal)).then(choices => {
        if (!signal.aborted) setResult({ items, repository, choices, signal });
      }, () => { /* The local library remains available if the key listing fails. */ });
    };
    refresh();
    const unsubscribe = workspace.contentEvents.subscribeAll(refresh);
    return () => { unsubscribe(); request.abort(); };
  }, [workspace.contentEvents, repository, items, project]);
  const choices = result?.items === items && result.repository === repository && !result.signal.aborted ? result.choices : [];
  // Another window can remove the document without sending a local notification.
  // Check the chosen key before select() can close the current preview or change project.
  const stillAvailable = async (choice: OtherProjectFlow) => {
    if (!result || result.signal.aborted) return false;
    const read = await repository.load(choice.id).catch(() => null);
    if (result.signal.aborted) return false;
    if (read?.status === 'ok' && read.flow.projectId === choice.projectId && read.flow.screens.length) return true;
    setResult(previous => previous === result ? { ...result, choices: choices.filter(item => item !== choice) } : previous);
    return false;
  };
  return { choices, stillAvailable };
}

function FlowLibrary({ context, navigate, workspace, state, surface, sub, subExplicit, navigateSub, showPreview, switchProject }: LibraryProps & {
  readonly showPreview: (() => void) | null;
  readonly switchProject: (other: OtherProjectFlow) => void;
}) {
  const library = useRef<HTMLDivElement>(null);
  const mode = parseFlowMode(sub);
  const requested = sub === null ? null : itemIdOf(sub);
  const revision = useProjectContentRevision(workspace, context.id);
  const { flows: saved, readCapture, repository } = use(workspace.flowsFor(context, { revision }));
  // Hold a confirmed write only until the deferred library refresh reaches the notifying revision.
  const [pending, setPending] = useState<{ flow: FlowDocument; revision: number } | null>(null);
  const flows = pending && pending.revision > revision ? [pending.flow, ...saved.filter((item) => item.id !== pending.flow.id)] : saved;

  const { interactive } = workspace;
  const toast = useToast();
  const controls = useFlowsUi();
  const ui: FlowsUi = {
    ...controls,
    review: (screen, close) => <ScreenReviewDialog project={context} navigate={navigate} surface={surface}
      title={screen.title} back="Back to flow" close={close} versionId={screen.versionId} captureDigest={screen.captureDigest ?? ''} />,
  };
  const live = useSyncExternalStore(interactive.subscribe, interactive.snapshot, interactive.snapshot);
  const { choices: elsewhere, stillAvailable } = useOtherFlows(workspace, repository, live.items, context.id);
  const hold = elsewhere.length ? switchHold(live, interactive.selectProjectAvailable) : null;
  const [places, setPlaces] = useState(() => flowPlaces(state));
  const [selection, setSelection] = useState(() => ({
    requested, chosen: (subExplicit && requested) || places.find((place) => place.project === context.id)?.flow || requested,
    generation: 0,
  }));
  let chosen = selection.chosen;
  if (selection.requested !== requested) {
    chosen = requested ?? chosen;
    setSelection({ ...selection, requested, chosen });
  }
  const missing = subExplicit && requested !== null && requested === chosen && !flows.some((item) => item.id === requested);
  const flow = flows.find((item) => item.id === chosen) ?? (missing ? null : flows[0] ?? null);
  useEffect(() => {
    if (flow && mode === 'player' && (selection.generation > 0 || subExplicit && requested === flow.id)) {
      library.current?.querySelector<HTMLElement>('[data-stage]')?.focus({ preventScroll: true });
    }
  }, [flow?.id, selection.generation]);
  const current = flow ? rememberedScreen(places, flow) ?? flow.start : undefined;
  const previews = useFlowCapturePreviews(flow?.screens ?? [], readCapture, current);
  const remember = (item: FlowDocument, id: ScreenId) => {
    const next = rememberScreen(state, places, item, id);
    if (places !== next) setPlaces(next);
  };
  const rate = useRateFlow(flow, navigate);
  const choose = (item: FlowDocument) => {
    setSelection({ requested, chosen: item.id, generation: selection.generation + 1 });
    navigateSub(itemSub(item.id));
  };
  const onSaved = (item: FlowDocument, screen: ScreenId) => {
    remember(item, screen);
    setPending({ flow: item, revision: workspace.contentEvents.revision(context.id) });
    choose(item);
  };
  const selectionAttempt = useRef(0);
  useEffect(() => () => { selectionAttempt.current++; }, [sub]);
  const selectFlow = async (id: string) => {
    const attempt = ++selectionAttempt.current;
    const match = flows.find((item) => item.id === id);
    if (match) { choose(match); return; }
    const other = elsewhere.find(entry => entry.id === id);
    if (!other || hold || !await stillAvailable(other)) return;
    if (library.current && attempt === selectionAttempt.current) switchProject(other);
  };
  const bound = flow !== null && live.session !== null && !live.busy && !live.held && !live.destinationEditing && live.selected !== null
    && catalogProject(live.selected).id === String(flow.projectId);
  const openLive = bound ? (screen: Screen) => {
    const location = liveLocation(screen);
    if (location === null) {
      toast.show({ tone: 'warning', title: 'This screen cannot be opened live', meta: 'Its captured state is not a page location' });
      return;
    }
    void interactive.navigate(location);
    showPreview?.();
  } : undefined;
  const projects = () => navigate({ nav: 'projects', section: 'projects' });
  return <div ref={library} className="hqd-flow-library" data-layout={flow ? mode : 'empty'}>
    <div className="hqd-flow-library__bar">
      {flows.length + elsewhere.length > 1 || (!flow && flows.length + elsewhere.length > 0)
        ? <Select label="Saved flows" hideLabel size="sm" value={flow?.id ?? ''} title={flow?.title} placeholder="Choose a flow" description={hold} onChange={(event) => void selectFlow(event.currentTarget.value)}>
          {flows.map((item) => <option key={item.id} value={item.id}>{item.title} · {screensText(item.screens.length)}</option>)}
          {elsewhere.length > 0 && <optgroup label="Switch project">
            {elsewhere.map(other => <option key={other.id} value={other.id} disabled={!!hold}>
              {other.title} · {other.item.entry.displayName}
            </option>)}
          </optgroup>}
        </Select> : <h2 className="hqd-flows__title" title={flow?.title}>{flow?.title ?? 'Flows'}</h2>}
      {flow && <FlowModeSwitch mode={mode} onChange={navigateSub} />}
      <div className="hqd-flow-library__authoring">
        <FlowAuthoring store={{
          project: context.id, repository, readContent: () => workspace.readContent(context), changed: () => workspace.contentEvents.notify(context.id),
        }} flow={flow} readCapture={readCapture} currentScreen={current ?? null}
          onSaved={onSaved} onProjects={projects} />
      </div>
    </div>
    {flow ? <FlowsWorkspace key={`${flow.id}/${selection.generation}`} flow={flow} previews={previews} ui={ui} {...rate}
      initialScreenId={current} onScreenChange={(screen) => remember(flow, screen)}
      mode={mode} onModeChange={navigateSub} library={workspace.storageTag.status === 'sample' ? 'sample' : 'saved'}
      {...(openLive ? { onOpenLive: openLive } : {})} />
      : missing ? <InlineNotice tone="warning" title="This flow isn’t available in this project.">
        {flows.length ? 'Choose another saved flow.' : 'Open its project or create a flow here.'}
      </InlineNotice> : <section className="hqd-flows__empty" aria-labelledby="hqd-flows-empty-title">
        <h2 id="hqd-flows-empty-title">No saved flows for this project yet</h2>
        <p>Choose New flow to arrange saved screen versions and link them together.</p>
        <div>
          <Button size="sm" onClick={projects}>Open Projects</Button>
          {showPreview && <Button size="sm" variant="ghost" onClick={showPreview}>Go to the live preview</Button>}
        </div>
      </section>}
  </div>;
}

export const FlowsView = withSectionErrorBoundary(FlowsViewContent, true);
