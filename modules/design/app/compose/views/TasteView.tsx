import { use, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type RefObject } from 'react';
import { Button, PreservedContent } from '@hq/ui';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import type { ProjectContent, VersionRecord } from '../../../projects/src/content.ts';
import type { ThumbnailPort } from '../../../projects/src/contract.ts';
import { DEFAULT_LIMITS } from '../../../projects/src/controller.ts';
import { LazyLoader, THUMBNAIL_MEDIA_TYPES, verifiedDataUrl } from '../../../projects/src/loader.ts';
import { designModule as references } from '../../../references/design-module.ts';
import { projectId, projectVersionSubject, type TasteClientPort } from '../../../taste/src/contract.ts';
import { useTasteQueue } from '../../../taste/src/ui/queue-context.ts';
import { TastePanel } from '../../../taste/src/ui/TastePanel.tsx';
import { PREVIEW_PROJECT, PREVIEW_SUBJECT } from '../../../taste/preview/fake-client.ts';
import type { DesignFeedback } from '../errors.ts';
import { readCapture } from '../flow-captures.ts';
import { FAKE_TAG, SYNTHETIC_TAG } from '../labels.ts';
import { reportTasteFailures, type TasteOperation } from '../taste-failures.ts';
import type { DesignWorkspace } from '../workspace.ts';
import { useDesignProject, useDesignWorkspace } from '../workspace-context.tsx';
import { useProjectContentRevision } from '../content-revision.ts';
import { ProjectScope } from './ProjectScope.tsx';
import { SectionFrame } from './SectionFrame.tsx';
import { withSectionErrorBoundary } from './SectionErrorBoundary.tsx';
import '../../../taste/src/ui/studio.css';

type Navigation = Pick<DesignSectionProps, 'navigate'>;
type ProjectReview = Navigation & Pick<DesignSectionProps, 'context' | 'surface'> & {
  workspace: Extract<DesignWorkspace, { bridged: true }>;
};

function TasteViewContent({ context: shell, navigate, surface }: DesignSectionProps) {
  const workspace = useDesignWorkspace();
  const context = useDesignProject(shell);
  if (workspace.bridged) return <BridgedTaste context={context} workspace={workspace} navigate={navigate} surface={surface} />;
  return <PreviewTaste workspace={workspace} navigate={navigate} />;
}

/** Keep the end of a queue on screen for the receipt and keyboard focus, even after the last removal. */
function useQueueSession() {
  const count = useTasteQueue()?.items.length ?? 0;
  const [opened, setOpened] = useState(count > 0);
  useEffect(() => { if (count > 0) setOpened(true); }, [count]);
  return { count, opened: opened || count > 0, close: () => setOpened(false) };
}

function Inspiration({ navigate, queued, pending }: Navigation & { queued: boolean; pending: boolean }) {
  const queue = useTasteQueue();
  const source = queue?.source;
  const waiting = !!queue?.items.length;
  // The queue drops the sender with its last card. Keep that return route on the receipt only.
  const [lastSource, setLastSource] = useState(source);
  useLayoutEffect(() => {
    if (waiting || !queued) setLastSource(source);
  }, [waiting, queued, source]);
  const back = queued && (waiting ? source : lastSource);
  return <Button size="sm" variant="ghost" disabled={pending} className="taste-inspiration"
    onClick={back ? back.open : () => navigate({ nav: references.nav, section: references.id })}>
    <span aria-hidden="true">←</span>{back ? `Back to ${back.label}` : `Browse ${references.title}`}
  </Button>;
}

/** The labelled review client retains its in-memory fake journal and synthetic subject. */
function PreviewTaste({ workspace, navigate }: Navigation & { workspace: Extract<DesignWorkspace, { bridged: false }> }) {
  const { client } = use(workspace.tasteEnv());
  const { count, opened, close } = useQueueSession();
  const [pending, setPending] = useState(false);
  return <SectionFrame fill lane="T7 taste" entry="taste/src/ui › TastePanel" tags={[FAKE_TAG, SYNTHETIC_TAG]}
    notes={['in-memory fake journal (not durable)', 'seeded for one synthetic project, not the shell project', 'automatic guidance and legacy reuse off']}>
    <div className="taste-studio" data-taste-mode={opened ? 'queue' : 'example'}>
      <div className="taste-bar">
        <Inspiration navigate={navigate} queued={opened} pending={pending} />
        {opened && !count && <Button size="sm" disabled={pending} onClick={close}>Return to example</Button>}
      </div>
      <div className={opened ? 'taste-queue' : 'taste-example'}>
        <TastePanel client={client} subject={opened ? null : PREVIEW_SUBJECT} projectId={PREVIEW_PROJECT}
          projectName="Synthetic taste project" sessionOnly onPendingChange={setPending} showQueue={opened} />
      </div>
    </div>
  </SectionFrame>;
}

function BridgedTaste(props: ProjectReview) {
  const { context, workspace, navigate } = props;
  const revision = useProjectContentRevision(workspace, context.id);
  const { content, thumbnails } = use(workspace.contentFor(context, { revision }));
  const { client, projectId: bound } = use(workspace.tasteFor(context));
  const [binding, setBinding] = useState({ client, generation: 0 });
  if (content.projectId !== context.id || bound !== context.id) throw new Error('Taste project mismatch');
  // A replacement client must not inherit a selection, a pending command or a late read from the old one.
  if (binding.client !== client) {
    setBinding({ client, generation: binding.generation + 1 });
    return null;
  }
  return <SectionFrame fill lane="T7 taste" entry="taste/src/ui › TastePanel" tags={[workspace.storageTag]}
    scope={<ProjectScope project={context} navigate={navigate} />}>
    <TasteSelection key={binding.generation} {...props} content={content} thumbnails={thumbnails} client={client} />
  </SectionFrame>;
}

type VersionChoice = { version: VersionRecord; view: string };
type ImagePorts = Pick<ProjectReview, 'workspace' | 'context' | 'surface'> & {
  thumbnails: ThumbnailPort; images: LazyLoader<string>;
};

function TasteSelection({ content, client, navigate, ...ports }: ProjectReview & {
  content: ProjectContent; client: TasteClientPort; thumbnails: ThumbnailPort;
}) {
  const { count, opened, close } = useQueueSession();
  const [selected, setSelected] = useState('');
  // Share reads for identical digests, with no data retained outside this project/client session.
  const [images] = useState(() => new LazyLoader<string>({ concurrency: 2, retain: 2 }));
  const [pending, setPending] = useState(false);
  const preview = useRef<HTMLDivElement>(null);
  const review = useRef<HTMLDivElement>(null);
  const focusPreview = useRef(false);
  const choices = useMemo(() => {
    const titles = new Map(content.views.map((view) => [view.id, view.title]));
    return content.versions.map((version) => ({ version, view: titles.get(version.viewId) ?? version.viewId })).reverse();
  }, [content]);
  const index = choices.findIndex(({ version }) => version.id === selected);
  const choice = choices[index];
  const queue = opened && !choice;
  const select = (id: string) => {
    if (pending) return;
    if (id && count === 0) close();
    setSelected(id);
  };
  const move = (to: number) => {
    const target = choices[to];
    if (target) select(target.version.id);
  };
  const gallery = !choice && !queue && choices.length > 0;
  useLayoutEffect(() => {
    if (focusPreview.current) {
      const target = choice ? preview.current : review.current?.querySelector<HTMLElement>('.taste-deck-surface');
      target?.focus({ preventScroll: true });
    }
    focusPreview.current = false;
  }, [choice, queue]);
  const openReview = (id: string) => {
    // The launching button goes away. Keep focus on the newly selected design.
    focusPreview.current = true;
    select(id);
  };
  const onReviewKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!choice || event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.altKey
      || event.metaKey || event.shiftKey) return;
    if (event.key === 'Enter' && event.target === preview.current) {
      event.preventDefault();
      if (event.repeat) return;
      const scale = event.currentTarget.querySelector('.taste-overall');
      const score = scale?.querySelector<HTMLInputElement>('input:checked') ?? scale?.querySelector<HTMLInputElement>('input');
      score?.focus();
    } else if (event.key === 'Escape' && (event.target as HTMLElement).closest('.taste-seg')) {
      event.preventDefault();
      event.stopPropagation();
      preview.current?.focus({ preventScroll: true });
    }
  };

  return <div className="taste-studio" data-taste-mode={choice ? 'version' : queue ? 'queue' : gallery ? 'gallery' : 'empty'}>
    <div className="taste-bar">
      <Inspiration navigate={navigate} queued={queue} pending={pending} />
      {queue && !count && choices.length > 0 &&
        <Button size="sm" disabled={pending} onClick={close}>Browse versions</Button>}
      {choice && count > 0 && <div role="group" aria-label={`Waiting to rate: ${count} queued`}>
        <Button size="sm" disabled={pending} onClick={() => openReview('')}>Back to queue ({count})</Button>
      </div>}
      {choices.length > 0 ? <label className="taste-picker">
        <span className="taste-sr">Version to rate</span>
        <select aria-label="Version to rate" value={choice?.version.id ?? ''} disabled={pending}
          onChange={(event) => select(event.target.value)}>
          <option value="">{queue ? 'Choose a saved version to rate.' : count ? `Return to queue (${count})` : 'All saved versions'}</option>
          {choices.map(({ version, view }) => <option key={version.id} value={version.id}>
            {view} · {version.label} · v{version.ordinal}
          </option>)}
        </select>
      </label> : queue && <span className="taste-muted">No saved versions for this project yet.</span>}
      {choice && choices.length > 1 && <div className="taste-stepper">
        <Button size="sm" variant="ghost" aria-label="Previous version" title="Previous version"
          disabled={pending || index === 0} onClick={() => move(index - 1)}>←</Button>
        <span aria-live="polite">{index + 1} / {choices.length}</span>
        <Button size="sm" variant="ghost" aria-label="Next version" title="Next version"
          disabled={pending || index === choices.length - 1} onClick={() => move(index + 1)}>→</Button>
      </div>}
    </div>

    {choice || queue ? <div ref={review} className={choice ? 'taste-review' : 'taste-queue'} onKeyDown={onReviewKeyDown}>
      {choice && <VersionPreview {...ports} images={images} choice={choice} preview={preview} index={index} count={choices.length} move={move} />}
      <RatingSession key={choice?.version.id ?? ''} context={ports.context} client={client} version={choice?.version}
        sessionOnly={ports.workspace.storageTag.status === 'sample'} onPendingChange={setPending} onClear={() => select('')} />
    </div> : gallery ? <VersionGallery {...ports} images={images} choices={choices} select={openReview} />
      : <section className="taste-empty">
        <h2>No saved versions for this project yet.</h2>
        <p>Send an image from References with <strong>Rate taste</strong> to review it here.</p>
        <p className="taste-muted">For project versions, there’s nothing to rate until this project has one. Save a version in Projects to begin.</p>
        <Button onClick={() => navigate({ nav: 'projects', section: 'projects' })}>Open Projects</Button>
      </section>}
  </div>;
}

// Keep image reads bounded independently of the size of a project's version history.
const PAGE_SIZE = 4;

function VersionGallery({ choices, select, ...ports }: ImagePorts & { choices: readonly VersionChoice[]; select: (id: string) => void }) {
  const [start, setStart] = useState(0);
  const page = choices.slice(start, start + PAGE_SIZE);
  return <section className="taste-gallery" aria-label="Saved versions">
    <header>
      <h2>Choose a saved version to rate.</h2>
      <span className="taste-muted">Newest first</span>
      {choices.length > PAGE_SIZE && <div className="taste-stepper">
        <Button size="sm" variant="ghost" disabled={start === 0} onClick={() => setStart(start - PAGE_SIZE)}>Newer</Button>
        <span aria-live="polite">{start + 1}–{start + page.length} of {choices.length}</span>
        <Button size="sm" variant="ghost" disabled={start + PAGE_SIZE >= choices.length} onClick={() => setStart(start + PAGE_SIZE)}>Older</Button>
      </div>}
    </header>
    <div className="taste-gallery-grid">
      {page.map(({ version, view }) => <button className="taste-tile" type="button" key={version.id}
        aria-label={`Review ${version.label}, ${view}, version ${version.ordinal}`} onClick={() => select(version.id)}>
        <VersionImage {...ports} version={version} tile />
        <strong>{version.label}</strong>
        <span className="taste-muted">{view} · v{version.ordinal}</span>
      </button>)}
    </div>
  </section>;
}

function VersionPreview({ choice: { version, view }, preview, index, count, move, ...ports }: ImagePorts & {
  choice: VersionChoice; preview: RefObject<HTMLDivElement | null>; index: number; count: number; move: (index: number) => void;
}) {
  const { w, h } = version.capture.viewport;
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey
      || event.nativeEvent.isComposing || event.currentTarget.querySelector('[data-actual]')) return;
    const to = event.key === 'ArrowLeft' ? index - 1 : event.key === 'ArrowRight' ? index + 1
      : event.key === 'Home' ? 0 : event.key === 'End' ? count - 1 : null;
    if (to === null) return;
    event.preventDefault();
    move(to);
  };
  return <div ref={preview} className="taste-preview" tabIndex={0} role="group" aria-label={`Saved design: ${version.label}`}
    onKeyDown={onKeyDown} aria-keyshortcuts="ArrowLeft ArrowRight Home End Enter">
    <VersionImage {...ports} key={version.id} version={version} />
    <div className="taste-caption">
      <span>{view} · v{version.ordinal} · {w} × {h}</span>
      <span>{count > 1 ? '← → Browse · ' : ''}Enter for scores</span>
    </div>
  </div>;
}

type ImageKind = 'capture' | 'thumbnail';

async function loadImage({ workspace, context, thumbnails }: Pick<ImagePorts, 'workspace' | 'context' | 'thumbnails'>,
  version: VersionRecord, kind: ImageKind, signal: AbortSignal) {
  const ref = version.thumbnail;
  if (kind === 'thumbnail' && ref && THUMBNAIL_MEDIA_TYPES.includes(ref.mediaType) && ref.bytes <= DEFAULT_LIMITS.maxThumbnailBytes) {
    const bytes = await thumbnails.readThumbnail(ref, signal);
    return verifiedDataUrl(ref, bytes, DEFAULT_LIMITS.maxThumbnailBytes);
  }
  const digest = version.capture.captureDigest;
  if (kind === 'capture' && digest) {
    // The saved-flow adapter exposes the composition's read-only capture port. Never open a live
    // preview or an annotation session, and never substitute a similar route or a newer revision.
    const { readCapture: read } = await workspace.flowsFor(context);
    signal.throwIfAborted();
    if (read) {
      const result = await readCapture(async (key) => {
        const bytes = await read(key);
        signal.throwIfAborted();
        return bytes;
      }, digest);
      if (result.status === 'ready') return result.url;
    }
  }
  throw new Error('Saved image unavailable');
}

/** The parent keys this by immutable version id inside one project/client session. */
function VersionImage({ version, workspace, context, thumbnails, surface, images, tile = false }:
  ImagePorts & { version: VersionRecord; tile?: boolean }) {
  const capture = version.capture.captureDigest ? 'capture' : null;
  const thumbnail = version.thumbnail ? 'thumbnail' : null;
  const first: ImageKind | null = tile ? thumbnail ?? capture : capture ?? thumbnail;
  const second: ImageKind | null = capture && thumbnail ? (tile ? capture : thumbnail) : null;
  const [kind, setKind] = useState<ImageKind | null>(first);
  const [url, setUrl] = useState<string | null>(null);
  const [actual, setActual] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (actual) viewport.current?.focus({ preventScroll: true });
  }, [actual]);
  const fit = () => {
    setActual(false);
    viewport.current?.closest<HTMLElement>('.taste-preview')?.focus({ preventScroll: true });
  };
  const fail = () => {
    setActual(false);
    setUrl(null);
    setKind(kind === first ? second : null);
  };
  useEffect(() => {
    if (!kind) return;
    const key = kind === 'capture' ? `capture:${version.capture.captureDigest}` : `thumbnail:${JSON.stringify(version.thumbnail)}`;
    return images.subscribe({
      key, priority: tile ? 'prefetch' : 'visible',
      load: (signal) => loadImage({ workspace, context, thumbnails }, version, kind, signal),
    }, (state) => {
      if (state.status === 'ready') setUrl(state.value);
      if (state.status === 'error') fail();
    });
  }, [images, workspace, context, thumbnails, version, tile, kind]);
  if (!kind || !url) return <span className="taste-image-empty">
    <span>{!first ? 'No image saved with this version.' : kind ? 'Loading image…' : 'Saved image unavailable.'}</span>
    {!tile && first && !kind && <Button size="sm" onClick={() => setKind(first)}>Try image again</Button>}
  </span>;
  return <>
    <div className="taste-image taste-artwork" ref={viewport} data-actual={actual || undefined} tabIndex={actual ? 0 : undefined}
      role={actual ? 'region' : undefined} aria-label={actual ? 'Actual size. Escape to fit image.' : undefined}
      onKeyDown={(event) => {
        if (!actual || event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        fit();
      }} {...surface('capture')}>
      <PreservedContent kind="captured" recordedScheme="light" className="taste-image-well">
        <img src={url} alt={tile ? '' : `${kind === 'capture' ? 'Saved capture' : 'Thumbnail'} of ${version.label}`}
          draggable={false} onError={fail} />
      </PreservedContent>
    </div>
    {!tile && <div className="taste-image-tools">
      <span>{kind === 'capture' ? 'Saved capture' : 'Saved thumbnail'}</span>
      <Button size="sm" variant="ghost" onClick={actual ? fit : () => setActual(true)}>{actual ? 'Fit image' : 'Actual size'}</Button>
    </div>}
  </>;
}

type TasteNotices = Readonly<Partial<Record<TasteOperation, DesignFeedback>>>;

function RatingSession({ context, client, version, sessionOnly, onPendingChange, onClear }: Pick<ProjectReview, 'context'> & {
  sessionOnly: boolean;
  client: TasteClientPort; version: VersionRecord | undefined; onPendingChange: (pending: boolean) => void; onClear: () => void;
}) {
  const [notices, setNotices] = useState<TasteNotices>({});
  const [reads, setReads] = useState(0);
  const report = useCallback((operation: TasteOperation, feedback: DesignFeedback | null) => setNotices((current) => {
    if (feedback === null && current[operation] === undefined) return current;
    const { [operation]: _replaced, ...rest } = current;
    return feedback === null ? rest : { ...rest, [operation]: feedback };
  }), []);
  const reported = useMemo(() => reportTasteFailures(client, report), [client, report]);
  const confirmed = useCallback(() => report('save', null), [report]);
  const recover = (kind: 'retry' | 'reload' | 'check' | 'choose-again') => {
    setNotices({});
    if (kind === 'choose-again') onClear();
    else setReads((count) => count + 1);
  };
  const id = projectId(context.id);
  return <TastePanel client={reported} projectId={id} projectName={context.name} showQueue={!version} sessionOnly={sessionOnly}
    subject={version ? projectVersionSubject(id, version.id, version.label) : null}
    refresh={reads} onPendingChange={onPendingChange} onConfirmed={confirmed}
    notices={Object.values(notices).map((notice) =>
      // Only the deck's Check action looks for its exact pending event and advances a confirmed card.
      !version && notice.action?.kind === 'check' ? null : <TasteNotice key={notice.meta} notice={notice} onAction={recover} />)} />;
}

/** A recovery action may read again. Only the panel's explicit same-entry retry can resubmit a command. */
function TasteNotice({ notice, onAction }: { notice: DesignFeedback; onAction: (kind: 'retry' | 'reload' | 'check' | 'choose-again') => void }) {
  return <div className="taste-notice" role={notice.persistent ? 'alert' : 'status'} data-tone={notice.tone} data-inline={notice.inline}>
    <p><strong>{notice.title}</strong>{notice.description === undefined ? null : ` ${notice.description}`}</p>
    <p><code>{notice.meta}</code></p>
    {notice.action ? <Button size="sm" onClick={() => onAction(notice.action!.kind)}>{notice.action.label}</Button> : null}
  </div>;
}

export const TasteView = withSectionErrorBoundary(TasteViewContent);
