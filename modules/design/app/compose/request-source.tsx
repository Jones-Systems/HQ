import type { ProjectContext } from '@hq/contracts';
import { Button, Dialog, Portal } from '@hq/ui';
import { useEffect, useId, useState } from 'react';
import { parseAnnotationRef } from '../../annotations/src/validate.ts';
import type { ProjectContent, VersionRecord } from '../../projects/src/content.ts';
import type { AnnotationRef, RequestDraft, SourceRef } from '../../requests/src/contract.ts';
import type { DesignSectionProps } from '../../ui/contract.ts';
import { sourcesMatch } from '../sections/requests/handoff.ts';
import { CAPTURE_REASONS, readCapture, type CaptureState } from './flow-captures.ts';
import { isViewportImage } from './preview-frame.ts';
import type { DesignWorkspace } from './workspace.ts';
import { useDesignWorkspace } from './workspace-context.tsx';
import './request-source.css';

interface SourceProps {
  project: ProjectContext;
  surface: DesignSectionProps['surface'];
  draft: RequestDraft;
  source: SourceRef;
  label: string;
}

/** The draft owns its copy of the mark. Never resolve a letter against today's annotation document. */
function placement(item: AnnotationRef, version: VersionRecord) {
  const { target, viewport, scroll } = item.anchor;
  if ((target.kind !== 'region' && target.kind !== 'element') || !parseAnnotationRef(item)) return null;
  // A legacy capture without an offset only establishes a local origin.
  if (scroll.x !== (version.capture.scroll?.x ?? 0) || scroll.y !== (version.capture.scroll?.y ?? 0)) return null;
  const { width, height } = target.rect;
  const x = target.rect.x - scroll.x, y = target.rect.y - scroll.y;
  const point = width === 0 && height === 0 && item.kind === 'box';
  if ((!point && (!width || !height)) || x < 0 || y < 0 || x + width > viewport.w || y + height > viewport.h) return null;
  return <span key={item.id} aria-hidden="true" className="hqd-source-mark" data-letter={item.letter}
    data-point={point || undefined} data-right={x > viewport.w / 2 || undefined} data-top={y < viewport.h / 2 || undefined}
    style={{ left: `${100 * x / viewport.w}%`, top: `${100 * y / viewport.h}%`,
      width: `${100 * width / viewport.w}%`, height: `${100 * height / viewport.h}%` }}>
    <span>{item.letter}</span>
  </span>;
}

/** Keyed by project, content revision, draft and chosen version. Text edits revalidate pins without reading the blob again. */
export function RequestSource(props: SourceProps) {
  const workspace = useDesignWorkspace();
  const { project, draft, source } = props;
  const [snapshot, setSnapshot] = useState<{ workspace: DesignWorkspace; content: ProjectContent | null }>();
  useEffect(() => {
    let current = true;
    void workspace.readContent(project).catch(() => null).then(content => {
      if (current) setSnapshot({ workspace, content });
    });
    return () => { current = false; };
  }, [workspace, project]);

  const content = snapshot?.workspace === workspace ? snapshot.content : undefined;
  if (content === undefined) return <Unavailable reason={CAPTURE_REASONS.loading} />;
  if (!content || content.projectId !== project.id || !draft.sources.includes(source) || !sourcesMatch(draft, content)) {
    return <Unavailable reason="Couldn’t verify the source for this draft." />;
  }
  const version = content.versions.find(item => item.id === source.versionId);
  const digest = version?.capture.captureDigest;
  if (!version || !digest) return <Unavailable reason={CAPTURE_REASONS.none} />;
  return <SavedImage key={digest} {...props} version={version} digest={digest} />;
}

function Unavailable({ reason }: { reason: string }) {
  const id = useId();
  return <button type="button" className="hqd-request-source" aria-disabled="true" aria-label="Inspect source" aria-describedby={id}>
    <span id={id} role="status">{reason}</span>
    <span className="hqd-source-action">Inspect source</span>
  </button>;
}

function SavedImage({ project, draft, source, surface, label, version, digest }: SourceProps & {
  version: VersionRecord; digest: string;
}) {
  const workspace = useDesignWorkspace();
  const [capture, setCapture] = useState<CaptureState>({ status: 'loading' });
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [open, setOpen] = useState(false);
  const [hideMarks, setHideMarks] = useState(false);
  const description = useId();
  useEffect(() => {
    let current = true;
    async function load() {
      // The flow adapter exposes the workspace's local blob reader, with no live preview or annotation session.
      if (!workspace.bridged || workspace.storageTag.status !== 'workspace') return { status: 'missing' } as const;
      const { readCapture: read } = await workspace.flowsFor(project);
      if (!current || !read) return { status: 'missing' } as const;
      return readCapture(async key => {
        const bytes = await read(key);
        return current ? bytes : null;
      }, digest);
    }
    void load().then(state => { if (current) setCapture(state); }, () => {
      if (current) setCapture({ status: 'unreadable' });
    });
    return () => { current = false; };
  }, [workspace, project, digest]);

  if (capture.status !== 'ready') return <Unavailable reason={CAPTURE_REASONS[capture.status]} />;
  const marks = draft.annotations.filter(item => item.anchor.versionId === source.versionId);
  const frame = { viewport: version.capture.viewport, scroll: version.capture.scroll ?? { x: 0, y: 0 } };
  const placed = size && isViewportImage(frame, size.width, size.height)
    ? marks.map(item => placement(item, version)).filter(Boolean) : [];
  const image = (inspect: boolean) => <span className="hqd-source-stage">
    <span className="hqd-source-pixels">
      <img {...surface('capture')} alt={`Saved capture of ${label}`} src={capture.url} draggable={false}
        onLoad={({ currentTarget }) => setSize({ width: currentTarget.naturalWidth, height: currentTarget.naturalHeight })}
        onError={() => setCapture({ status: 'unreadable' })} />
      {(!inspect || !hideMarks) && placed}
    </span>
  </span>;

  return <>
    <button type="button" className="hqd-request-source" aria-label="Inspect source" aria-haspopup="dialog"
      aria-describedby={description} onClick={() => { setHideMarks(false); setOpen(true); }}>
      {image(false)}
      <span id={description} className="hq-sr-only">{label} · Preview only</span>
      <span className="hqd-source-action">
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
          <path d="M2 6V2h4m4 0h4v4m0 4v4h-4m-4 0H2v-4" />
        </svg>
        Inspect source
      </span>
    </button>
    {open && <Portal>
      <Dialog open title="Source preview" className="hqd-source-inspect" onClose={() => setOpen(false)}
        actions={<>
          {placed.length > 0 && <Button onClick={() => setHideMarks(!hideMarks)}>{hideMarks ? 'Show marks' : 'Hide marks'}</Button>}
          <Button onClick={() => setOpen(false)}>Back to draft</Button>
        </>}>
        {image(true)}
        <div className="hqd-source-caption" role="region" aria-label="Source details" tabIndex={0}>
          <p>{label} · Revision {source.sourceRevision}</p>
          {marks.length > 0 && <ul>{marks.map(mark =>
            <li key={mark.id}><strong>{mark.letter}</strong> {mark.note}</li>)}</ul>}
          {size && placed.length < marks.length && <p>Some marks couldn’t be positioned on this image.</p>}
        </div>
      </Dialog>
    </Portal>}
  </>;
}
