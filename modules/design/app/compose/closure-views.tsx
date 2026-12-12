import { clearReviewRequest, readReviewRequest } from './annotation-request.ts';
import { useToast } from '@hq/ui';
import { use, useMemo, type ComponentType, type ReactNode } from 'react';
import type { DesignSectionProps } from '../../ui/contract.ts';
import type { RequestsSectionProps } from '../sections/requests/View.tsx';
import type { RunsSectionProps } from '../sections/runs/View.tsx';
import type { ReferencesSection } from '../sections/references/View.tsx';
import type { RequestSession } from '../../requests/src/session.ts';
import type { RequestsEnvironment } from '../sections/requests/env.ts';
import { ValidationError, brandId } from '../../requests/src/validate.ts';
import { NO_SOURCE_REVISION_REASON } from '../../requests/ui/model.ts';
import { DraftSourceContext } from '../../requests/ui/DraftEditor.tsx';
import type { SourceVersionChoice } from '../../requests/ui/SourceVersionPicker.tsx';
import { RequestsWorkbench, type RequestContext, type WorkbenchPorts } from '../sections/requests/Workbench.tsx';
import { useDesignProject, useDesignWorkspace } from './workspace-context.tsx';
import { resolveDesignProject } from './active-project.ts';
import { openRequestSection, requestInProject, useRequestTarget } from './request-navigation.ts';
import { ReturnedComparisonProvider } from './returned-comparison.tsx';
import { RequestSource } from './request-source.tsx';
import { ProjectScope } from './views/ProjectScope.tsx';
import { useProjectContentRevision } from './content-revision.ts';
import { SectionFrame } from './views/SectionFrame.tsx';
import { withSectionErrorBoundary } from './views/SectionErrorBoundary.tsx';
import { designModule as importsModule } from '../../imports/design-module.ts';
import { sendToTaste, useHandoffQueue } from './sources/taste-handoff.ts';

/** The project's requests and versions, wired to the Requests and Runs page. Reading is local; only Create writes. */
function RequestPicker({ props, mode, children }: {
  readonly props: DesignSectionProps;
  readonly mode: 'requests' | 'runs';
  readonly children: (session: RequestSession, context: RequestContext) => ReactNode;
}) {
  const workspace = useDesignWorkspace();
  const project = useDesignProject(props.context);
  const env = workspace.closure.requests;
  const target = useRequestTarget(env, mode);
  const revision = useProjectContentRevision(workspace, project.id);
  const { state, navigate, context } = props;
  const currentProject = () => resolveDesignProject(context, workspace.activeProject.current()).id === project.id;
  const ports = useMemo<WorkbenchPorts>(() => ({
    projectId: project.id,
    sessionOnly: workspace.storageTag.status === 'sample',
    loadRequests: () => projectRequests(env, project.id),
    // Versions are read again each time, so one added in Projects appears without a reload.
    async loadVersions() {
      const content = await workspace.readContent(project);
      const titles = new Map<string, string>(content.views.map((view) => [view.id, view.title]));
      return content.versions.map((version): SourceVersionChoice => ({
        id: version.id, viewId: version.viewId, viewTitle: titles.get(version.viewId) ?? 'Untitled view', label: version.label,
        ordinal: version.ordinal, detail: `${version.capture.route} · ${version.capture.viewport.w}×${version.capture.viewport.h}`,
        unavailableReason: version.capture.sourceRevision ? null : NO_SOURCE_REVISION_REASON,
      }));
    },
    async createRequest(versionId) {
      const content = await workspace.readContent(project);
      const version = content.versions.find((item) => item.id === versionId);
      if (!version?.capture.sourceRevision) throw new ValidationError('source', 'This version has no source revision.');
      return env.create({ title: 'New request', sources: [{ projectId: brandId(project.id),
        viewId: brandId(version.viewId), versionId: brandId(version.id), sourceRevision: version.capture.sourceRevision }] });
    },
    readIncoming: () => mode === 'requests' ? readReviewRequest(env, project.id) : null,
    acknowledgeIncoming: (id, available) => {
      if (readReviewRequest(env, project.id) !== id) return;
      clearReviewRequest(env, project.id, id);
      if (available) state.write(id);
    },
    readSelected: () => { const selected = state.read(); return typeof selected === 'string' ? selected : null; },
    writeSelected: (requestId) => state.write(requestId),
    openProjects: () => navigate({ nav: 'projects', section: 'projects' }),
    openRequests: (session, packet) => {
      if (currentProject()) openRequestSection(env, navigate, 'requests', project.id, session, packet);
    },
    openRuns: (session, packet) => {
      if (currentProject()) openRequestSection(env, navigate, 'runs', project.id, session, packet);
    },
  }), [env, project, workspace, state, navigate, context, revision, mode]);
  return <ReturnedComparisonProvider project={project} revision={revision}>
    <RequestsWorkbench contentRevision={revision} mode={mode} target={target} ports={ports} compareSlot={env.compareSlot}>
      {mode === 'requests' && workspace.bridged && workspace.storageTag.status === 'workspace'
        ? (session, context) => <DraftSourceContext.Provider value={(draft, source, label) =>
          <RequestSource key={JSON.stringify([project.id, revision, draft.draftId, source.versionId])}
            project={project} surface={props.surface} draft={draft} source={source} label={label} />}>
          {children(session, context)}
        </DraftSourceContext.Provider>
        : children}
    </RequestsWorkbench>
  </ReturnedComparisonProvider>;
}

async function projectRequests(env: RequestsEnvironment, projectId: string) {
  const sessions: RequestSession[] = [];
  for (const id of await env.store.listRequests()) {
    const session = await env.open(id);
    if (requestInProject(session.state, projectId)) sessions.push(session);
  }
  return sessions;
}

export function mountRequests(Section: ComponentType<RequestsSectionProps>): ComponentType<DesignSectionProps> {
  return withSectionErrorBoundary(function RequestsMount(props) {
    const workspace = useDesignWorkspace();
    const project = useDesignProject(props.context);
    return <SectionFrame lane="Requests" entry="app/sections/requests/View.tsx" tags={[workspace.storageTag]} scope={<ProjectScope project={project} navigate={props.navigate} />}>
      <RequestPicker key={project.id} props={props} mode="requests">{(session, context) => <Section env={workspace.closure.requests} session={session}
        {...(workspace.handoff ? { handoff: { port: workspace.handoff, name: project.name, content: () => workspace.readContent(project) } } : {})}
        example={!workspace.bridged} focusTitle={context.focusTitle} sourceLabel={context.sourceLabel} onOpenReturned={context.openReturned}
        navigation={context.navigation} returnPacket={context.packet} />}</RequestPicker>
    </SectionFrame>;
  });
}

export function mountRuns(Section: ComponentType<RunsSectionProps>): ComponentType<DesignSectionProps> {
  return withSectionErrorBoundary(function RunsMount(props) {
    const workspace = useDesignWorkspace();
    const env = use(workspace.closure.runs());
    const project = useDesignProject(props.context);
    return <SectionFrame lane="Runs" entry="app/sections/runs/View.tsx" tags={[workspace.storageTag]} scope={<ProjectScope project={project} navigate={props.navigate} />}>
      <RequestPicker key={project.id} props={props} mode="runs">{(session, context) => <Section env={env} session={session} now={workspace.closure.requests.clock.now()}
        initialPacket={context.packet} onOpenRequests={context.openRequests} />}</RequestPicker>
    </SectionFrame>;
  });
}

export function mountReferences(Section: typeof ReferencesSection): ComponentType<DesignSectionProps> {
  return withSectionErrorBoundary(function ReferencesMount({ context: shell, navigate }) {
    const context = useDesignProject(shell);
    const workspace = useDesignWorkspace();
    const env = use(workspace.closure.references());
    const toast = useToast();
    const queue = useHandoffQueue(workspace.tasteQueue);
    // Cards already waiting in Taste say so. Only references count; other kinds share the queue.
    const queued = useMemo(() => queue.filter((item) => item.kind === 'reference').map((item) => item.id), [queue]);
    return <SectionFrame lane="References" entry="app/sections/references/View.tsx" tags={[workspace.storageTag]}>
      <Section env={env} currentProject={context} onShowProjects={() => navigate({ nav: 'projects', section: 'projects' })}
        queuedForTaste={queued} onCopyAddress={workspace.handoff?.copy}
        onSendToTaste={(reference) => sendToTaste({
          id: reference.id, kind: 'reference', label: reference.title, detail: reference.detail, from: 'references',
          // Only an image the view already shows as a data: URL goes along; a blob: or other URL would not render in Taste.
          ...(reference.imageUrl?.startsWith('data:') ? { imageUrl: reference.imageUrl } : {}),
        }, navigate, toast, workspace.tasteQueue)}
        onOpenImports={() => navigate({ nav: importsModule.nav, section: importsModule.id })} />
    </SectionFrame>;
  });
}
