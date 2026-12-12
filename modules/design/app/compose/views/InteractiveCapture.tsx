import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Button } from '@hq/ui';
import type { CaptureRecord } from '@hq/contracts/preview';
import type { AnnotationRef, Point } from '../../../annotations/src/contract.ts';
import { rectFromPoints } from '../../../annotations/src/geometry.ts';
import { LIMITS } from '../../../annotations/src/validate.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { capturePoint, describePreviewError, isViewportImage, validRegion, withinCapture } from '../preview-frame.ts';
import { draftHold, type CommentDraft, type ReviewDrafts } from '../interactive-drafts.ts';
import { anchorMatches, type InteractiveSnapshot } from '../interactive-workspace.ts';
import { EMPTY_EDIT, selectArea } from '../visual-edits.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';
import { InteractiveAction } from './InteractiveAction.tsx';
import { DraftStatus } from './InteractiveDrafts.tsx';
import { InteractiveEdit, type EditSession } from './InteractiveEdit.tsx';

interface MarkupProps {
  readonly capture: CaptureRecord;
  readonly version: string;
  readonly image: string;
  readonly snapshot: InteractiveSnapshot;
  readonly drafts: ReviewDrafts;
  readonly onDone: () => void;
}

/** All vectors here are children of the saved image's button. The live native frame has no drawing layer. */
function Mark({ mark }: { mark: AnnotationRef }) {
  const { target } = mark.anchor;
  const boxes = target.kind === 'text' ? target.rects : target.kind === 'ink' ? [] : [target.rect];
  const pin = target.kind === 'ink' ? target.points[0] : boxes[0];
  if (!pin) return null;
  return <g className="hqw-saved-mark">
    {boxes.map((rect, index) => <rect key={index} {...rect} />)}
    {target.kind === 'ink' && <polyline points={target.points.map(({ x, y }) => x + ',' + y).join(' ')} />}
    <circle cx={pin.x} cy={pin.y} r={12} />
    <text x={pin.x} y={pin.y} textAnchor="middle" dominantBaseline="central">{mark.letter}</text>
  </g>;
}

export function InteractiveCapture({ capture, image, version, snapshot, drafts, onDone }: MarkupProps) {
  const { interactive } = useDesignWorkspace();
  const { viewport, scroll } = capture;
  const instructions = useId();
  const root = useRef<HTMLElement>(null);
  const board = useRef<HTMLButtonElement>(null);
  const photo = useRef<HTMLImageElement>(null);
  const drag = useRef<{ id: number; start: Point } | null>(null);
  const [loaded, setLoaded] = useState<'loading' | 'ready' | 'failed'>('loading');
  const { store } = drafts;
  const comment = drafts.entries.find((entry): entry is CommentDraft => entry.kind === 'comment' && entry.version === version);
  const [selection, setSelection] = useState<Pick<CommentDraft, 'tool' | 'points'>>({ tool: 'label', points: [] });
  const { tool: kind, points } = comment ?? selection;
  const note = comment?.text ?? '';
  const [cursor, setCursor] = useState<Point>({ x: scroll.x + viewport.w / 2, y: scroll.y + viewport.h / 2 });
  const [visual, setVisual] = useState<(EditSession & { seed?: CommentDraft }) | null>(null);
  const hold = draftHold(drafts);
  const busy = snapshot.busy || snapshot.held || !!hold || !!comment?.pending;
  const blocked = hold ?? (snapshot.held || comment?.pending ? 'Check the earlier save in Review before continuing.'
    : snapshot.busy ? 'Wait for the current action to finish.'
    : snapshot.annotations?.snapshot.readOnly ? 'These comments are read-only. This capture cannot accept new marks.'
    : loaded === 'failed' ? 'The image is missing or has a different size. Capture this page again.'
    : loaded === 'loading' ? 'Loading the captured image…' : null);
  const point = points[0];
  const region = kind === 'box' && point ? rectFromPoints(point, points[1] ?? cursor) : null;
  const complete = points.every(({ x, y }) => x >= scroll.x && y >= scroll.y && x <= scroll.x + viewport.w && y <= scroll.y + viewport.h)
    && (kind === 'label' ? !!point : !!point && !!points[1] && validRegion(point, points[1]));
  const reason = blocked ?? (!complete ? (kind === 'label' ? 'Choose a point on the capture.' : 'Choose two different corners of an area.')
    : !note.trim() ? 'Add a comment about this spot.' : null);
  const marks = snapshot.annotations?.snapshot.editor.document.annotations ?? [];

  useLayoutEffect(() => {
    root.current?.scrollIntoView({ block: 'start' });
    board.current?.focus({ preventScroll: true });
  }, []);

  // Selection alone is transient. Once there is text, keep its geometry on this exact version.
  function setPoints(next: readonly Point[], tool = kind) {
    setSelection({ tool, points: next });
    if (comment && !busy) store.set({ ...comment, tool, points: next });
  }

  function choose(at: Point) {
    setCursor(at);
    if (kind === 'box' && point && points.length === 1 && validRegion(point, at)) setPoints([point, at]);
    else setPoints([at]);
  }

  function position(event: PointerEvent<HTMLButtonElement>) {
    const bounds = photo.current?.getBoundingClientRect();
    return bounds && capturePoint(capture, bounds, { x: event.clientX, y: event.clientY });
  }

  function begin(event: PointerEvent<HTMLButtonElement>) {
    if (blocked || drag.current || !event.isPrimary || event.button !== 0) return;
    const at = position(event);
    if (!at) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, start: at };
    setCursor(at);
    if (kind === 'label' || points.length !== 1) setPoints([at]);
  }

  function finish(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return;
    const { start } = drag.current;
    drag.current = null;
    const at = position(event);
    if (blocked || !at) { setPoints([]); return; }
    if (kind === 'box' && validRegion(start, at)) { setCursor(at); setPoints([start, at]); }
    else choose(at);
  }

  function cancelDrag(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return;
    drag.current = null;
    setPoints([]);
  }

  function handleKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (blocked) return;
    if (event.key === 'Escape') { event.preventDefault(); drag.current = null; setPoints([]); return; }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!event.repeat) choose(cursor);
      return;
    }
    const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    const step = event.shiftKey ? 20 : 1;
    setCursor((old) => withinCapture(capture, { x: old.x + dx * step, y: old.y + dy * step }));
  }

  const discard = () => {
    if (comment) store.clear(comment);
    onDone();
  };
  const save = async () => {
    if (reason || !comment) return;
    const result = await store.commit(comment, async () => {
      if (interactive.snapshot().capture !== capture) return 'refused';
      const saved = await interactive.comment(version, kind, points, note);
      return saved ? 'saved' : interactive.snapshot().held ? 'unknown' : 'refused';
    });
    if (result === 'saved' && interactive.snapshot().capture === capture) onDone();
  };
  const area = kind === 'box' && point && points[1] ? selectArea(capture, point, points[1]) : null;

  return <section ref={root} aria-label="Comment on capture" className="hqw-editor">
    {visual && <InteractiveEdit session={visual} snapshot={snapshot} onClose={() => setVisual(null)} onSaved={() => {
      // Only retire the exact region draft used to start this mockup. A newer note belongs to Review.
      if (visual.seed) store.clear(visual.seed);
      onDone();
    }} />}
    <div className="hqw-actions">
      <h3>Comment on capture</h3>
      <div className="hqw-modes" role="group" aria-label="Comment type">
        {(['label', 'box'] as const).map((tool) => <Button key={tool} size="sm" variant="ghost"
          aria-pressed={kind === tool} disabled={busy} onClick={() => {
            if (kind !== tool) setPoints([], tool);
            board.current?.focus({ preventScroll: true });
          }}>{tool === 'label' ? 'Point' : 'Region'}</Button>)}
      </div>
      <span className="hqw-spacer" />
      <Button size="sm" variant="ghost" disabled={snapshot.busy || drafts.committing} onClick={busy ? onDone : discard}>Cancel</Button>
    </div>
    <p className="hqw-muted" id={instructions}>
      {kind === 'label' ? 'Click a spot.' : 'Drag a box or click two corners.'} Use arrow keys to move, Shift for larger steps, Enter to place and Escape to clear.
    </p>
    <div className="hqw-editor-body">
      <div className="hqw-paper">
        <button ref={board} type="button" className="hqw-drawing" aria-label="Mark captured image" aria-describedby={instructions}
          style={{ width: 'min(100%, ' + viewport.w + 'px, calc(var(--hqw-image-height) * ' + (viewport.w / viewport.h) + '))' }}
          aria-disabled={!!blocked} onPointerDown={begin} onPointerUp={finish} onPointerCancel={cancelDrag} onLostPointerCapture={cancelDrag}
          onPointerMove={(event) => {
            if (blocked || drag.current?.id !== event.pointerId) return;
            const at = position(event);
            if (at) setCursor(at);
          }} onKeyDown={handleKey} onClick={(event) => { if (!blocked && event.detail === 0) choose(cursor); }}>
          <img ref={photo} {...surfaceProps('capture')} src={image} alt={'Saved view of ' + capture.route + capture.state}
            draggable={false} width={viewport.w} height={viewport.h} onError={() => setLoaded('failed')}
            onLoad={({ currentTarget }) => setLoaded(isViewportImage(capture, currentTarget.naturalWidth, currentTarget.naturalHeight) ? 'ready' : 'failed')} />
          {loaded === 'ready' && <svg aria-hidden="true" viewBox={[scroll.x, scroll.y, viewport.w, viewport.h].join(' ')} preserveAspectRatio="none">
            {marks.filter((mark) => anchorMatches(mark.anchor, capture, version)).map((mark) => <Mark key={mark.id} mark={mark} />)}
            {region && <rect {...region} />}
            {point && <circle cx={point.x} cy={point.y} r={8} />}
            <circle className="hqw-cursor" cx={cursor.x} cy={cursor.y} r={12} />
          </svg>}
        </button>
      </div>
      <div className="hqw-stack">
        <p className="hqw-muted">{capture.route}{capture.state} · {viewport.w} × {viewport.h}</p>
        <p role="status" className="hqw-muted">{blocked ?? (complete ? (kind === 'label' ? 'Point selected' : 'Area selected')
          : kind === 'box' && point ? 'Choose the opposite corner' : 'Choose where to comment')}
          {!blocked && <> · {Math.round(cursor.x)}, {Math.round(cursor.y)}</>}</p>
        <label className="hqw-stack">Comment<textarea rows={3} placeholder="What would you change here?" value={note} maxLength={LIMITS.note}
          readOnly={busy} onChange={({ target }) => {
            if (target.value) store.set({ kind: 'comment', text: target.value, version, points, tool: kind, pending: false });
            else if (comment) { setSelection({ tool: kind, points }); store.clear(comment); }
          }} /></label>
        <DraftStatus drafts={drafts} />
        <div className="hqw-actions">
          <InteractiveAction variant="primary" reason={reason} onClick={() => void save()}>Save comment</InteractiveAction>
          {kind === 'box' && <InteractiveAction reason={blocked ?? (!area ? 'Select an area to mock up.' : null)}
            onClick={() => setVisual({ capture, version, image, seed: comment, initial: { ...EMPTY_EDIT, area, note } })}>Mock up area</InteractiveAction>}
          {point && <Button size="sm" variant="ghost" disabled={busy} onClick={() => setPoints([])}>Clear selection</Button>}
        </div>
        <p className="hqw-muted">Save the comment on this capture, then choose whether to include it in a request.</p>
        {snapshot.error && <p role="alert">{describePreviewError(snapshot.error)}</p>}
      </div>
    </div>
  </section>;
}
