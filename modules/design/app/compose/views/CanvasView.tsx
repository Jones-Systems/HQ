import { withSectionErrorBoundary } from './SectionErrorBoundary.tsx';
import { use, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { ProjectContext } from '@hq/contracts';
import { Button, InlineNotice, Presence, StateView } from '@hq/ui';
import { itemSub } from '../../../ui/src/navigation.ts';
import type { DesignSectionProps, JsonValue } from '../../../ui/contract.ts';
import { CanvasWorkspace } from '../../../canvas/src/view/index.ts';
import type { CanvasItemProvider, ProjectId as CanvasProjectId } from '../../../canvas/src/contract.ts';
import type { CanvasSession } from '../../../canvas/src/controller.ts';
import '../../../canvas/src/view/canvas.css';
import { projectId as flowProjectId, type FlowDocument, type FlowId } from '../../../flows/src/contract.ts';
import type { CanvasLink, CanvasStub } from '../../../canvas/src/links.ts';
import { createBoardConnectPort } from '../board-connect-port.ts';
import { deriveBoardBeads, deriveBoardFlows, deriveBoardLinks, deriveBoardStubs } from '../board-links.ts';
import { useProjectContentRevision } from '../content-revision.ts';
import { FAKE_TAG, SYNTHETIC_TAG } from '../labels.ts';
import { canvasSessionToJson, parseCanvasSession } from '../session.ts';
import { createCaptureCache, createFlowCache, createReferenceImageCache, summarizeFlow } from '../canvas-load-cache.ts';
import { createCanvasRenderers } from '../canvas-renderers.tsx';
import { REFERENCES_PROVIDER_ID, type ReferenceCanvasProvider } from '../reference-canvas-contract.ts';

import type { DesignWorkspace } from '../workspace.ts';
import { useDesignProject, useDesignWorkspace } from '../workspace-context.tsx';
import { useBoardFlow, type BoardFlowSource } from './BoardFlow.tsx';
import { ProjectScope } from './ProjectScope.tsx';
import { pendingPlacement, screenTarget } from '../screen-actions.ts';
import { useScreenActions } from './ScreenActions.tsx';
import { SectionFrame } from './SectionFrame.tsx';

type Refreshable = CanvasItemProvider & { readonly refresh: (project: CanvasProjectId) => Promise<unknown> };
const isRefreshable = (provider: CanvasItemProvider): provider is Refreshable => typeof (provider as Partial<Refreshable>).refresh === 'function';

/** What a provider's refresh report says went wrong, in plain words, or `null` when it went fine. */
function problemWith(label: string, report: unknown): string | null {
  if (typeof report !== 'object' || report === null) return null;
  const { status, errors } = report as { status?: unknown; errors?: unknown };
  if (typeof status === 'string' && status !== 'ok') return `${label} is stored in a format this version can't read`;
  if (Array.isArray(errors) && errors.length > 0) return `${label} didn't refresh`;
  return null;
}

/**
 * Asks every provider that can refresh to read its source again, so versions added in Projects since the canvas
 * last opened can be placed without a reload. Providers decide which previously loaded items are still safe to show.
 */
function useFreshSources(providers: readonly CanvasItemProvider[], project: CanvasProjectId, known: readonly string[]) {
  const [problems, setProblems] = useState<readonly string[]>(known);
  const [refreshing, setRefreshing] = useState(true);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setRefreshing(true);
    Promise.all(providers.filter(isRefreshable).map(async (provider) => {
      try { return problemWith(provider.label, await provider.refresh(project)); } catch { return `${provider.label} didn't refresh`; }
    })).then((results) => {
      if (!current) return;
      setProblems(results.filter((result): result is string => result !== null));
      setRefreshing(false);
    });
    return () => { current = false; };
  }, [providers, project, attempt]);
  const retry = useCallback(() => setAttempt((count) => count + 1), []);
  return { problems, refreshing, retry, retried: attempt > 0 };
}

function SourceNotice({ problems, refreshing, retry, retried }: { problems: readonly string[]; refreshing: boolean; retry: () => void; retried: boolean }) {
  // Keep the last wording while the notice slides closed, so it does not blank out as it leaves.
  const [shown, setShown] = useState(problems);
  useEffect(() => { if (problems.length > 0) setShown(problems); }, [problems]);
  return <Presence show={problems.length > 0} motion="collapse" initial={false}>
    <div className="hq-canvas-notice">
      <InlineNotice tone="warning" variant="bar" title="Some sources didn't load" live={retried ? undefined : 'off'}
        actions={[{ label: 'Try again', onAction: retry, busy: refreshing, busyLabel: 'Refreshing' }]}>
        {shown.join('. ')}. Your board layout is unchanged.
      </InlineNotice>
    </div>
  </Presence>;
}

/**
 * Canvas over project views, flows, components and the workspace's linked references.
 * The shell board retains its chrome session. Project-first workspaces also keep one position per board,
 * so the same board can be reached through the shell or a saved project.
 */
function CanvasViewContent({ context, state, navigate, surface }: DesignSectionProps) {
  const workspace = useDesignWorkspace();
  const project = useDesignProject(context);
  const { canvasFor } = workspace;
  const env = use<Awaited<ReturnType<typeof canvasFor>>>(canvasFor(project));
  const scope = <ProjectScope project={project} navigate={navigate} />;
  if (env === null) {
    return <SectionFrame lane="T3 canvas" entry="canvas/src/view › CanvasWorkspace" tags={[workspace.storageTag]} scope={scope}>
      <StateView state="unavailable" title="This project can't be opened on the canvas"
        description="Its identifier can't be used for a canvas. Nothing was changed." />
    </SectionFrame>;
  }
  return <LoadedCanvas key={env.canvasId} env={env} project={project} own={project.id === context.id} state={state} surface={surface} scope={scope} navigate={navigate} />;
}

/**
 * The links between screens on this project's board, with each flow's step beads and the stubs of links that leave a
 * card, all from its saved flows. Reading them never blocks or fails the board: if the flows can't be read, the board
 * simply has none of them drawn.
 */
interface BoardMarks {
  readonly links: readonly CanvasLink[];
  readonly beads: ReturnType<typeof deriveBoardBeads>;
  readonly stubs: readonly CanvasStub[];
  readonly flows: ReturnType<typeof deriveBoardFlows>;
  readonly source: BoardFlowSource | null | undefined;
}
function useBoardLinks(workspace: DesignWorkspace, project: ProjectContext, open: (flow: FlowDocument) => void): BoardMarks {
  const revision = useProjectContentRevision(workspace, project.id);
  const [source, setSource] = useState<BoardFlowSource | null>();
  useEffect(() => {
    let live = true;
    const request = workspace.flowsFor(project, { revision });
    Promise.resolve(request).then(
      (found) => { if (live) setSource(found); },
      () => { if (live) setSource(null); },
    );
    return () => { live = false; };
  }, [workspace, project.id, revision]);
  return useMemo(() => {
    const flows = !source ? [] : 'flows' in source ? source.flows : [source.flow];
    return { source, links: deriveBoardLinks(flows, open), beads: deriveBoardBeads(flows), stubs: deriveBoardStubs(flows, open), flows: deriveBoardFlows(flows, open) };
  }, [source, open]);
}

// A sample retains its camera only in this workspace. Saved boards also keep their own position across restarts.
const projectSessions = new WeakMap<object, CanvasSession>();

const noReferences = () => () => {};
const noRevision = () => 0;

function useReferenceImages(provider: ReferenceCanvasProvider | undefined) {
  // An old preview must not survive unlink, a rights change or a failed refresh, even with the same digest.
  const revision = useSyncExternalStore(provider?.subscribe ?? noReferences, provider?.revision ?? noRevision, noRevision);
  const references = useMemo(() => provider && { provider, images: createReferenceImageCache(provider) }, [provider, revision]);
  useEffect(() => () => { references?.images.dispose(); }, [references]);
  return references;
}

function LoadedCanvas({ env, project, own, state, surface, scope, navigate }: {
  navigate: DesignSectionProps['navigate'];
  env: NonNullable<Awaited<ReturnType<DesignWorkspace['canvasFor']>>>;
  project: ProjectContext;
  /** Only the shell project's camera belongs in this chrome session. */
  own: boolean;
  state: DesignSectionProps['state'];
  surface: DesignSectionProps['surface'];
  scope: ReactNode;
}) {
  const workspace = useDesignWorkspace();
  const { contentFor, flowsFor, readContent } = workspace;
  const screens = useScreenActions({ surface, navigate }, 'Back to canvas');
  // Follows the project's content without ever replacing the mounted board with its loading state.
  const revision = useProjectContentRevision(workspace, project.id);
  const content = use<Awaited<ReturnType<typeof contentFor>>>(contentFor(project, { revision }));
  const resume = workspace.resume;
  const initialPosition = useMemo(() => resume?.board(project.id), [resume, project.id]);
  const session = projectSessions.get(env) ?? initialPosition ?? (own ? parseCanvasSession(state.read()) : undefined);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = useCallback(() => {
    if (timer.current === undefined) return;
    clearTimeout(timer.current);
    timer.current = undefined;
    const position = projectSessions.get(env);
    if (position) resume?.saveBoard(project.id, position);
  }, [resume, project.id, env]);
  useEffect(() => {
    if (!resume) return;
    window.addEventListener('pagehide', flush);
    return () => { window.removeEventListener('pagehide', flush); flush(); };
  }, [resume, flush]);

  // One cache per project and store; each is thrown away with the view.
  const captures = useMemo(() => createCaptureCache({ readContent: () => readContent(project), thumbnails: content.thumbnails }), [workspace, project.id, content.thumbnails, revision]);
  const flows = useMemo(() => createFlowCache(async (flowId) => {
    const loaded = await (await flowsFor(project)).repository.load(flowId as FlowId);
    if (loaded.status !== 'ok') throw new Error('Flow not available');
    return summarizeFlow(loaded.flow);
  }), [workspace, project.id, revision]);
  useEffect(() => () => { captures.dispose(); }, [captures]);
  useEffect(() => () => { flows.dispose(); }, [flows]);
  const references = useReferenceImages('references' in env ? env.references : undefined);
  const renderers = useMemo(() => createCanvasRenderers({ captures, flows, references, surface }), [captures, flows, references, surface]);

  const openFlows = useCallback(() => navigate({ nav: 'resources', section: 'flows' }), [navigate]);
  const openFlow = useCallback((flow: FlowDocument) => navigate({ nav: 'resources', section: 'flows', sub: itemSub(flow.id) }), [navigate]);
  const marks = useBoardLinks(workspace, project, openFlow);
  const openProjects = () => navigate({ nav: 'projects', section: 'projects' });
  const boardFlow = useBoardFlow(workspace, project, content.content, marks.source, openProjects);
  // The saved-flow tool writes a real hotspot. Board-only links never invoke this port.
  const connect = useMemo(() => createBoardConnectPort({
    isScreen: (placement) => env.registry.describe(placement.ref).status === 'ready',
    readContent: () => readContent(project),
    flows: async () => {
      const found = await flowsFor(project);
      return { repository: found.repository, list: () => found.repository.listForProject(flowProjectId(project.id)) };
    },
    changed: () => workspace.contentEvents.notify(project.id),
    open: openFlows,
    newId: (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`,
  }), [env.registry, workspace, project.id, readContent, flowsFor, openFlows]);
  const providers = useMemo(() => env.registry.providers(), [env]);
  const sources = useFreshSources(providers, env.projectId, 'sourceErrors' in env ? env.sourceErrors : []);
  const retrySources = useCallback(() => { captures.retryFailed(); sources.retry(); }, [captures, sources.retry]);

  return <SectionFrame lane="T3 canvas" entry="canvas/src/view › CanvasWorkspace" fill scope={scope} tags={workspace.bridged ? [workspace.storageTag] : [FAKE_TAG, SYNTHETIC_TAG]}
    notes={[`providers: ${providers.map((provider) => provider.label).join(', ')}`, 'camera/selection kept in Design session state']}>
    <CanvasWorkspace key={env.canvasId} projectId={env.projectId} canvasId={env.canvasId} storage={env.storage} registry={env.registry} ids={env.ids}
      incoming={sources.refreshing ? undefined : pendingPlacement(workspace, project.id)}
      renderSelectionActions={(ref, focused) => {
        if (references && ref.providerId === REFERENCES_PROVIDER_ID) return <div className="hq-canvas-screen-actions">
          <Button size="sm" variant="ghost" onClick={() => navigate({ nav: 'resources', section: 'references' })}>Open References</Button>
        </div>;
        const target = workspace.bridged ? screenTarget(project, content.content, ref.revision, ref) : null;
        if (!target?.version.capture.captureDigest) return null;
        return <div className="hq-canvas-screen-actions">
          <Button size="sm" variant="ghost" onClick={() => screens.open('review', target)}>Comment</Button>
          <Button size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => screens.open('visual-edit', target)}>
            Visual edit
          </Button>
          <Button size="sm" variant="secondary" title={focused ? `Play in ${focused.title}` : undefined}
            onClick={() => screens.open('play', { ...target, canvas: { focusedFlow: focused?.document ?? null } })}>Play from here</Button>
        </div>;
      }}
      renderers={renderers} banner={<SourceNotice problems={sources.problems} refreshing={sources.refreshing} retry={retrySources} retried={sources.retried} />}
      links={marks.links} beads={marks.beads} stubs={marks.stubs} flows={marks.flows} connect={connect} {...(session ? { session } : {})}
      onOpenProjects={openProjects} flowFromSelection={boardFlow.flowFromSelection}
      onSessionChange={(next) => {
        if (own) state.write(canvasSessionToJson(next) as JsonValue);
        if (!own || resume) projectSessions.set(env, next);
        if (resume) {
          clearTimeout(timer.current);
          timer.current = setTimeout(flush, 180);
        }
      }} />
    {screens.dialog}
    {boardFlow.dialog}
  </SectionFrame>;
}

export const CanvasView = withSectionErrorBoundary(CanvasViewContent);
