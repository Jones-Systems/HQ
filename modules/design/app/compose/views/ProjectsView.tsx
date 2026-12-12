import { withSectionErrorBoundary } from './SectionErrorBoundary.tsx';
import { use, useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { Button, Presence, Skeleton, FieldError, fieldErrorProps, InlineNotice, useToast, useReducedMotion } from '@hq/ui';
import { ActionButton } from '../../../projects/src/views/controls.ts';
import type { ProjectsUi } from '../../../projects/src/views/ui.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { ProjectsSection } from '../../../projects/src/index.ts';
import '../../../projects/src/projects.css';
import { useDesignSession } from '../design-session.tsx';
import { SCENES } from '../sample/larkspur.ts';
import { Pen, supportsCanvas } from '../sample/raster.ts';
import { DesignWorkspaceContext, useDesignWorkspace } from '../workspace-context.tsx';
import type { CatalogEntryWithSource } from '../catalog-read-port.ts';
import { EnrolledSources, SOURCE_NOTE } from './EnrolledSources.tsx';
import { useEnrolledPreview } from './EnrolledPreview.tsx';
import { EnrolledSourceDetails } from './EnrolledSourceDetails.tsx';
import { interactiveTarget } from '../runtime-ports.ts';
import { isProjectWebsite } from '../project-previews.ts';
import { ProjectWebsite } from './ProjectWebsite.tsx';
import { ScreenFolders } from './ScreenFolders.tsx';
import { InteractivePanel } from './InteractivePanel.tsx';
import { requestPlacement, screenTarget } from '../screen-actions.ts';
import { useScreenActions } from './ScreenActions.tsx';
import { SectionFrame } from './SectionFrame.tsx';

const projectsUi: ProjectsUi = { Presence, Skeleton, FieldError, fieldErrorProps, InlineNotice, useToast, useReducedMotion };

const NO_SUBSCRIBE = () => () => undefined;
const NO_SNAPSHOT = () => undefined;

/** Draw one cover in memory. Only the explicit button builds the sample workspace. */
function SampleOffer({ cover }: { cover: boolean }) {
  const session = useDesignSession();
  const mount = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = mount.current;
    if (!node || !supportsCanvas()) return;
    const scene = SCENES['home-v2'];
    const pen = new Pen(640, 400, scene.viewport);
    if (!pen.context) return;
    scene.draw(pen);
    const { canvas } = pen.context;
    node.append(canvas);
    return () => canvas.remove();
  }, [cover]);
  if (session.mode === 'sample') return null;
  return <div className="hqp-sample-offer">
    <button type="button" className="hqp-example" onClick={session.enterSample}>
      {cover && <span ref={mount} className="hqp-example-cover" aria-hidden="true" />}
      <span>Explore the sample workspace</span>
      <svg aria-hidden="true" width="15" height="15" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.5">
        <path d="M2 8h11m-5-5 5 5-5 5" />
      </svg>
    </button>
    <span>Try a walkthrough in a fictional tea shop. Nothing is saved or sent.</span>
  </div>;
}

type SourceChoice = Pick<CatalogEntryWithSource, 'hostId' | 'rootId' | 'sourceProjectId'>;

function resolveChoice(entries: readonly CatalogEntryWithSource[], choice: SourceChoice) {
  return entries.find(row => row.hostId === choice.hostId && row.rootId === choice.rootId && row.sourceProjectId === choice.sourceProjectId);
}

function ProjectsViewContent({ context, navigate, surface }: DesignSectionProps) {
  const screens = useScreenActions({ surface, navigate }, 'Back to project');
  const workspace = useDesignWorkspace();
  const session = useDesignSession();
  const controller = use(workspace.projectsFor(context));
  const environment = use<Awaited<ReturnType<typeof workspace.discoveryEnv>>>(workspace.discoveryEnv());
  const { readPort } = environment;
  const native = 'chooseRoot' in environment ? environment : null;
  const status = useSyncExternalStore(readPort.subscribe, readPort.status, readPort.status);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<SourceChoice | null>(null);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const previewWorkspace = useEnrolledPreview(workspace, readPort);
  const { interactive } = previewWorkspace;
  const preview = useSyncExternalStore(interactive.subscribe, interactive.snapshot, interactive.snapshot);
  const loaded = useSyncExternalStore(controller.subscribe ?? NO_SUBSCRIBE, controller.getSnapshot ?? NO_SNAPSHOT, controller.getSnapshot ?? NO_SNAPSHOT);
  const entry = selected && !loaded?.active ? resolveChoice(readPort.current(), selected) : null;
  // Invalidation can withdraw and replace the same ID before React's next render.
  useEffect(() => {
    if (!selected) return;
    if (!entry) { setSelected(null); return; }
    return readPort.subscribe(() => {
      if (!resolveChoice(readPort.current(), selected)) setSelected(null);
    });
  }, [readPort, selected, entry]);
  function showPreview() {
    panel.current?.focus({ preventScroll: true });
    panel.current?.scrollIntoView({ block: 'start' });
  }
  // The project opened here scopes Review and Requests; returning to the gallery keeps the last one open.
  // A controller without a store (a rendering double) leaves the scope unchanged.
  useEffect(() => {
    const sync = () => {
      const snapshot = controller.getSnapshot?.();
      const active = snapshot?.active;
      if (!active) return;
      const name = active.record?.name ?? snapshot.registry.projects.find((project) => project.id === active.projectId)?.name ?? active.projectId;
      workspace.activeProject.set({ id: active.projectId, name });
    };
    sync();
    return controller.subscribe?.(sync);
  }, [controller, workspace.activeProject]);
  async function run(action: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await action(); } catch (failure) { setError(failure instanceof Error ? failure.message : 'Project folders are unavailable.'); }
    finally { setBusy(false); }
  }
  const folders = native && <section aria-label="Project folders">
      <div className="hqp-toolbar">
        <ActionButton label="Choose projects folder" reason={busy ? 'Wait for the folder update to finish.' : undefined} onClick={() => void run(native.chooseRoot)} />
        <ActionButton label="Refresh" reason={busy ? 'Wait for the folder update to finish.' : native.roots().length === 0 ? 'Choose a projects folder first.' : undefined} onClick={() => void run(native.refresh)} />
        <ActionButton label="Forget folder" variant="ghost" reason={busy ? 'Wait for the folder update to finish.' : native.roots().length === 0 ? 'Choose a projects folder first.' : undefined} onClick={() => void run(native.forget)} />
      </div>
      {!status.localUnavailable && (native.roots().length === 0
        ? <p>Choose a folder to browse local repositories.</p>
        : <p>{native.roots().map((root) => root.label).join(', ')} · Read-only catalog. Forgetting the folder leaves your files in place.</p>)}
      {busy && <p role="status">Updating project folders…</p>}
      {error && <p role="alert">{error}</p>}
    </section>;
  const library = workspace.screenLibrary;
  const available = useSyncExternalStore(library?.subscribe ?? NO_SUBSCRIBE,
    () => !!library?.snapshot().collections.length, () => false);
  const registryEmpty = loaded !== undefined && loaded.registry.status === 'ready' && loaded.registry.projects.length === 0;
  const frameTags = !status.enrolled && status.entries > 0 ? [workspace.storageTag, status.tag] : [workspace.storageTag];
  const activeProject = loaded?.active?.record;
  const onVersion = (kind: 'review' | 'play' | 'place') => (id: string) => {
    const active = controller.getSnapshot().active;
    if (active?.status !== 'ready') return;
    const project = { id: active.projectId, name: active.record?.name ?? active.projectId };
    const target = screenTarget(project, active.content, id);
    if (!target) return;
    workspace.activeProject.set(project);
    if (kind !== 'place') { screens.open(kind, target); return; }
    requestPlacement(workspace, target);
    navigate({ nav: 'review', section: 'canvas' });
  };
  const canPreview = session.mode !== 'sample' && interactive.catalogAvailable;
  const connected = canPreview && interactive.available && interactive.selectProjectAvailable;
  const choices = preview.items.some(item => !isProjectWebsite(item) &&
    (!status.enrolled || interactiveTarget(item) || workspace.projectPreviews?.destination(item)));
  const hasTargets = choices || (!activeProject && preview.items.some(isProjectWebsite));
  const showSources = preview.session !== null || (hasTargets && (!status.enrolled || connected)) || Boolean(preview.error && interactive.available);
  const emptyCatalog = library && native && !native.roots().length && status.enrolled === 'ready'
    && !status.localUnavailable && !status.entries && !hasTargets;
  const refreshPreviews = () => {
    const current = interactive.snapshot();
    if (canPreview && !current.session && !current.busy && !current.held) void interactive.refresh();
  };
  const scope = status.enrolled && !emptyCatalog && !preview.session && <EnrolledSources environment={environment} status={status}
    onLocalRetry={() => setError(null)}
    onReload={refreshPreviews}>
    {connected && hasTargets && <Button size="sm" variant="secondary" aria-controls={panelId} onClick={showPreview}>
      {choices && workspace.projectPreviews ? 'Live preview & pairing' : 'Live preview'}
    </Button>}
  </EnrolledSources>;
  const sampleOffer = registryEmpty && session.mode !== 'sample'
    ? <SampleOffer cover={!available && !status.entries} /> : null;
  const sources = library ? <>
    <ScreenFolders controller={controller} library={library} />
    {folders && <details className="hqs-repositories"><summary>Repository folders</summary>
      {folders}
      {emptyCatalog && <EnrolledSources environment={environment} status={status} onReload={refreshPreviews} />}
    </details>}
  </> : folders;
  return <SectionFrame lane="T2 projects" entry="projects/src › ProjectsSection" tags={frameTags}
    scope={scope} notes={status.enrolled ? [SOURCE_NOTE] : []}>
    <div hidden={preview.session !== null}>
      {activeProject && workspace.projectPreviews && <ProjectWebsite key={activeProject.id} project={activeProject}
        sites={workspace.projectPreviews} interactive={workspace.interactive}
        blocked={preview.held || preview.busy || preview.destinationEditing || !workspace.interactive.selectProjectAvailable} />}
      {entry && <DesignWorkspaceContext.Provider value={previewWorkspace}>
        <EnrolledSourceDetails key={JSON.stringify(selected)} entry={entry} controller={controller} surface={surface}
          onClose={() => { setSelected(null); trigger.current?.focus(); }}
          onPair={() => { setSelected(null); showPreview(); }} />
      </DesignWorkspaceContext.Provider>}
      <ProjectsSection controller={controller} ui={projectsUi} actions={{
        openCanvas: () => navigate({ nav: 'review', section: 'canvas' }),
        compare: () => navigate({ nav: 'review', section: 'compare' }),
        ...(workspace.bridged ? { annotate: onVersion('review'), play: onVersion('play'), place: onVersion('place') } : {}),
      }} gallery={{ folders: sources, example: sampleOffer, hasCollections: available, onOpenSource: (item, button) => {
        // The tile omits rootId. Its source ID encodes the root, verified by the enrolled projection.
        const rows = readPort.current().filter(row => row.hostId === item.hostId && row.sourceProjectId === item.sourceProjectId);
        const source = rows[0];
        if (rows.length !== 1 || !source || (status.enrolled &&
          (!source.rootId || source.relativePath !== item.relativePath || source.revision !== item.revision))) return;
        trigger.current = button;
        setSelected({ hostId: source.hostId, rootId: source.rootId, sourceProjectId: source.sourceProjectId });
      } }} />
    </div>
    {screens.dialog}
    {canPreview && <div ref={panel} id={panelId} tabIndex={-1} className="hqs-project-panel" hidden={!showSources}>
      <DesignWorkspaceContext.Provider value={previewWorkspace}>
        <InteractivePanel context={context} navigate={navigate} />
      </DesignWorkspaceContext.Provider>
    </div>}
  </SectionFrame>;
}

export const ProjectsView = withSectionErrorBoundary(ProjectsViewContent, true);
