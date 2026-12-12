import { Suspense, startTransition, use, useLayoutEffect, useState, type ReactNode } from 'react';
import { Button, ErrorBoundary, InlineNotice } from '@hq/ui';
import type { ProjectContext } from '@hq/contracts';
import { Opening } from '../../../ui/src/view/Opening.tsx';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import type { AnnotationRef } from '../../../annotations/src/contract.ts';
import { redactLocalPaths } from '../../../annotations/src/export.ts';
import { AnnotationsPanel } from '../../../annotations/src/ui/AnnotationsPanel.tsx';
import { ReviewButton } from '../../../annotations/src/ui/AnnotationToolbar.tsx';
import type { AnnotationSession } from '../annotation-session.ts';
import { annotationRequestReason, createAnnotationRequest, reviewDraftFor, selectReviewRequest, type ReviewDraft } from '../annotation-request.ts';
import { FAKE_TAG, SYNTHETIC_TAG } from '../labels.ts';
import { useDesignProject, useDesignWorkspace } from '../workspace-context.tsx';
import { useProjectContentRevision } from '../content-revision.ts';
import { useProtectComments } from '../ReviewCloseBoundary.tsx';
import { ProjectScope } from './ProjectScope.tsx';
import { withSectionErrorBoundary } from './SectionErrorBoundary.tsx';
import { SectionFrame } from './SectionFrame.tsx';
import { SavedVisualEdit, mockupSummary } from './SavedVisualEdit.tsx';

export interface SavedScreenReviewProps {
  /** Use the project that owns the saved version, even when the shell has a different active project. */
  readonly project: ProjectContext;
  readonly versionId: string;
  readonly captureDigest: string;
  readonly surface: DesignSectionProps['surface'];
  readonly navigate?: DesignSectionProps['navigate'];
  /** Only the Canvas Visual edit gesture supplies a one-shot request for a new mockup. */
  readonly claimVisualEdit?: () => boolean;
  /** Invoked only on the separate Open in Requests click. */
  readonly onOpenRequest?: (requestId: string) => void;
}

type ReviewContext = Omit<SavedScreenReviewProps, 'versionId' | 'captureDigest'> & { readonly session: AnnotationSession };

function DraftReceipt({ pending, open, retry, durable, canOpenList }: {
  pending: Promise<ReviewDraft>; open?: (id: string | undefined) => void; retry: ReactNode; durable: boolean; canOpenList: boolean;
}) {
  const result = use(pending);
  if (result.status === 'blocked') return <><span role="alert">{result.reason}</span>{retry}</>;
  return <>
    {result.status === 'saved' ? <span role="status">{durable ? 'Private draft saved' : 'Session draft created'} · Nothing sent
      <br />{result.title}</span> : <span role="alert">{result.reason}</span>}
    {open && (result.requestId || canOpenList) && <Button size="sm" onClick={() => open(result.requestId)}>Open in Requests</Button>}
  </>;
}

function DraftAction({ project, session, mark, onOpenRequest, navigate }: ReviewContext & { mark: AnnotationRef }) {
  const workspace = useDesignWorkspace();
  const [attempt, setAttempt] = useState<{ mark: AnnotationRef; result: Promise<ReviewDraft> } | null>(null);
  const pending = attempt?.mark === mark ? attempt.result : reviewDraftFor(session, mark);
  const create = <ReviewButton variant="primary" reason={annotationRequestReason(session, mark)}
    onClick={() => setAttempt({ mark, result: createAnnotationRequest(workspace, project, session, mark) })}>
    Create request
  </ReviewButton>;
  const open = (id: string | undefined) => {
    if (id && onOpenRequest) return onOpenRequest(id);
    if (!navigate) return;
    if (id) selectReviewRequest(workspace.closure.requests, project.id, id);
    navigate({ nav: 'requests', section: 'requests' });
  };
  return <div className="hqa-request">
    {pending ? <Suspense fallback={<span role="status">Creating a private draft…</span>}>
      <DraftReceipt pending={pending} open={navigate || onOpenRequest ? open : undefined} retry={create} canOpenList={!!navigate}
        durable={workspace.storageTag.status === 'workspace'} />
    </Suspense> : <>{create}<span className="hqa-muted">Draft only · this note, mark and capture reference</span></>}
  </div>;
}

function VersionDetails({ session }: { session: AnnotationSession }) {
  const { source, target } = session;
  const { viewport, route, state, captureDigest } = target.frame;
  return <details className="hqa-source">
    <summary>v{source.ordinal} · {viewport.w} × {viewport.h}</summary>
    <dl>
      <dt>Screen</dt><dd>{redactLocalPaths(source.view || source.viewId)}</dd>
      <dt>Version</dt><dd>{target.version}</dd>
      <dt>Location</dt><dd>{redactLocalPaths(route + state) || 'Unspecified'}</dd>
      <dt>Revision</dt><dd>{source.sourceRevision ? redactLocalPaths(source.sourceRevision) : 'Not recorded'}</dd>
      <dt>Capture</dt><dd>{captureDigest}</dd>
    </dl>
  </details>;
}

async function copyNotes(text: string): Promise<void> {
  const clipboard = globalThis.navigator?.clipboard;
  if (!clipboard) throw new Error('Clipboard unavailable');
  await clipboard.writeText(text);
}

function ReviewSurface(props: ReviewContext & { picker?: ReactNode; onReviewStart?: () => void; checking?: boolean }) {
  const workspace = useDesignWorkspace();
  const { target, controller, source } = props.session;
  useProtectComments(workspace.storageTag.status === 'workspace' ? controller : null);
  const { viewport } = target.frame;
  const startReview = () => {
    // Choosing a mark while the image loads supersedes the original Canvas gesture.
    props.claimVisualEdit?.();
    workspace.resume?.screens.mark(props.project.id, target.version, target.frame.captureDigest);
    props.onReviewStart?.();
  };
  const capture = props.surface('capture');
  const image = workspace.bridged ? target.captureUrl : target.thumbnailUrl;
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const unavailable = !image ? 'The saved capture is unavailable on this device.'
    : status === 'error' ? 'The capture image could not be displayed.' : status === 'loading' ? 'Loading the capture…' : undefined;
  const screen = [source.view, source.label].filter(Boolean).join(' · ');
  const header = <>
    {props.picker ?? <strong className="hqa-pinned">{screen}</strong>}
    <VersionDetails session={props.session} />
    {workspace.bridged && (!image || status === 'error') && <Button size="sm" onClick={() => {
      props.claimVisualEdit?.();
      setStatus('loading');
      workspace.retry(props.project.id);
    }}>Retry capture</Button>}
  </>;
  return <AnnotationsPanel controller={controller} sourceFrame={target.frame} overlayFrame={{ viewport, scroll: target.frame.scroll, zoom: 1 }}
    title={workspace.bridged ? screen : `Synthetic · ${screen}`} durable={workspace.storageTag.status === 'workspace'}
    header={header} unavailable={unavailable} copyText={copyNotes} onReviewStart={startReview}
    mockup={workspace.bridged && target.captureUrl ? {
      summary: mockupSummary,
      action: (selected, disabled, select) => <SavedVisualEdit key={target.version} session={props.session}
        claimVisualEdit={status === 'ready' && !props.checking ? props.claimVisualEdit : undefined}
        selected={selected} disabled={disabled ?? (props.checking ? 'Checking the saved version…' : undefined)}
        select={select} onStart={startReview} />,
    } : undefined}
    renderRequest={(mark) => <DraftAction {...props} mark={mark} />}>
    <div {...capture} aria-label={workspace.bridged ? (target.captureUrl ? 'Saved capture' : 'Capture unavailable') : 'Synthetic capture thumbnail (not a real version)'}
      style={{ ...capture.style, width: '100%', height: '100%', position: 'relative', overflow: 'hidden' }}>
      {image && status !== 'error' && <img src={image} alt="" draggable={false} onLoad={() => setStatus('ready')} onError={() => setStatus('error')}
        style={{ width: '100%', height: '100%', display: 'block', objectFit: 'fill' }} />}
    </div>
  </AnnotationsPanel>;
}

function PinnedVersion(props: SavedScreenReviewProps) {
  const workspace = useDesignWorkspace();
  const revision = useProjectContentRevision(workspace, props.project.id);
  const session = use(workspace.annotationSessionFor(props.project, { selection: props.versionId, revision }));
  const matches = session?.selection === 'explicit' && session.source.projectId === props.project.id
    && session.target.version === props.versionId && session.target.frame.versionId === props.versionId
    && session.target.frame.captureDigest === props.captureDigest;
  const available = matches && !!session.target.captureUrl;
  useLayoutEffect(() => {
    // A later retry or restored capture must not launch an old request.
    if (!available) props.claimVisualEdit?.();
  }, [available, props.claimVisualEdit]);
  if (!matches) {
    return <p role="alert">The saved version does not match this screen. Reopen the screen before marking it.</p>;
  }
  return <ReviewSurface {...props} session={session} key={available ? 'stored' : 'missing'}
    checking={revision !== workspace.contentEvents.revision(props.project.id)} />;
}

/** Embed inside the existing DesignWorkspaceContext in a sized Flow or Canvas pane. Never follows the latest version. */
export function SavedScreenReview(props: SavedScreenReviewProps) {
  const workspace = useDesignWorkspace();
  if (!props.versionId?.trim() || !props.captureDigest?.trim()) return <p role="status">Save this screen with a capture before marking it.</p>;
  return <ErrorBoundary key={JSON.stringify([props.project.id, props.versionId, props.captureDigest])}
    fallback={({ reset }) => <InlineNotice tone="danger" live="assertive" title="This screen could not be opened"
      actions={[{ label: 'Try again', onAction: () => { props.claimVisualEdit?.(); workspace.retry(props.project.id); reset(); } }]}>
      Check that this version still has a saved capture.
    </InlineNotice>}>
    <Opening fallback={<p role="status">Opening this saved screen…</p>}><PinnedVersion {...props} /></Opening>
  </ErrorBoundary>;
}

function NoVersionToAnnotate({ navigate }: { readonly navigate: DesignSectionProps['navigate'] }) {
  return <div className="hqd-empty-guide">
    <p>No saved project version is available to annotate.</p>
    <p>Annotations mark up the capture of one saved version, and this project has no version with a capture yet. Save one in Projects, then come back to mark it up.</p>
    <Button variant="primary" onClick={() => navigate({ nav: 'projects', section: 'projects' })}>Open Projects</Button>
  </div>;
}

function AnnotationsViewContent({ context, surface, navigate }: DesignSectionProps) {
  const workspace = useDesignWorkspace();
  const project = useDesignProject(context);
  const [choice, setChoice] = useState<{ projectId: string; version: string } | null>(null);
  const revision = useProjectContentRevision(workspace, project.id);
  const content = workspace.bridged && workspace.resume ? use(workspace.contentFor(project, { revision })).content : null;
  const selection = choice?.projectId === project.id ? choice.version : content && workspace.resume?.screens.review(content);
  const session = use(workspace.annotationSessionFor(project, { revision, ...(selection ? { selection } : {}) }));
  const scope = <ProjectScope project={project} navigate={navigate} />;
  if (!session) return <SectionFrame lane="T5 annotations" entry="annotations/src/ui › AnnotationsPanel" tags={[workspace.storageTag]} scope={scope}>
    <NoVersionToAnnotate navigate={navigate} />
  </SectionFrame>;
  const { target } = session;
  const picker = <label className="hqa-version">Version
    <select aria-label="Annotation version" value={target.version} onChange={(event) => {
      const version = event.currentTarget.value;
      const digest = content?.versions.find(item => item.id === version)?.capture.captureDigest;
      if (digest) workspace.resume?.screens.mark(project.id, version, digest);
      startTransition(() => setChoice({ projectId: project.id, version }));
    }}>
      {session.choices.map((item) => <option key={item.id} value={item.id}>{item.view ? `${item.view} · ` : ''}{item.label}</option>)}
    </select>
  </label>;
  return <SectionFrame lane="T5 annotations" entry="annotations/src/ui › AnnotationsPanel" scope={scope} fill
    tags={workspace.bridged ? [workspace.storageTag] : [FAKE_TAG, SYNTHETIC_TAG]}
    notes={[`pinned to ${target.version}`, workspace.bridged ? (target.captureUrl ? 'saved capture image' : 'Capture bytes unavailable') : 'thumbnail stands in for the capture']}>
    <ReviewSurface key={JSON.stringify([project.id, target.version, target.frame.captureDigest, !!target.captureUrl])}
      session={session} project={project} surface={surface} navigate={navigate} picker={picker}
      onReviewStart={choice?.projectId === project.id ? undefined : () => {
        // An idle default follows new captures. Once the owner starts reviewing, keep that exact screen.
        startTransition(() => setChoice({ projectId: project.id, version: target.version }));
      }} />
  </SectionFrame>;
}

export const AnnotationsView = withSectionErrorBoundary(AnnotationsViewContent);
