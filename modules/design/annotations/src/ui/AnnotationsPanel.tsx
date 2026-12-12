import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import type { AnnotationRef, SourceFrame } from '../contract.ts';
import type { AnnotationController, ControllerSnapshot } from '../controller.ts';
import type { DrawKind, Outcome, Tool } from '../editor.ts';
import type { OverlayFrame } from '../geometry.ts';
import type { MarkTarget } from '../marks.ts';
import { resolveForCapture, resolveForDisplay } from '../resolution.ts';
import { AnnotationList } from './AnnotationList.tsx';
import { AnnotationToolbar, ReviewButton, toolForKey } from './AnnotationToolbar.tsx';
import { CaptureStage } from './CaptureStage.tsx';
import { MarkInspector } from './MarkInspector.tsx';
import './annotations.css';

export { AnnotationList, type AnnotationListProps } from './AnnotationList.tsx';

export interface AnnotationsPanelProps {
  readonly controller: AnnotationController;
  readonly overlayFrame: OverlayFrame;
  /** Saved screens fit the image, pin every edit to this frame and share the controller's save queue. */
  readonly sourceFrame?: SourceFrame;
  readonly durable?: boolean;
  readonly unavailable?: string;
  readonly children?: ReactNode;
  readonly header?: ReactNode;
  readonly title?: string;
  readonly copyText?: (text: string) => Promise<void>;
  readonly onReviewStart?: () => void;
  /** Composition supplies the local draft action. The annotations section knows nothing about sending work. */
  readonly renderRequest?: (mark: AnnotationRef) => ReactNode;
  /** Structured mockups have an editor of their own. Preserve the region they were drawn against. */
  readonly mockup?: {
    readonly summary: (mark: AnnotationRef) => string | null;
    readonly action: (mark: AnnotationRef | undefined, disabled: string | undefined, select: (id: string) => void) => ReactNode;
  };
}

export function AnnotationSaveState({ controller, snapshot, durable }: {
  controller: AnnotationController; snapshot: ControllerSnapshot; durable: boolean;
}) {
  if (snapshot.readOnly) return <span role="status">Unsupported annotations · read-only</span>;
  const { save } = snapshot;
  const failed = save === 'failed' || save === 'unknown' || save === 'conflict';
  const message = save === 'unknown' ? 'Save unconfirmed. Check before continuing.'
    : save === 'conflict' ? 'Saved marks changed elsewhere. Copy your edits before reopening HQ.'
    : save === 'failed' ? 'Changes could not be saved.'
    : !durable ? 'Session only' : save === 'saving' ? 'Saving…' : save === 'dirty' ? 'Unsaved changes'
    : save === 'saved' ? 'Saved on this device' : 'Saves on this device';
  return <span role="status" className={failed ? 'hqa-error' : 'hqa-muted'}>{message}
    {(save === 'unknown' || save === 'failed') && <ReviewButton onClick={() => void controller.save().catch(() => undefined)}>
      {save === 'unknown' ? 'Check save' : 'Try again'}
    </ReviewButton>}
  </span>;
}

function rejection(outcome: Outcome | null): string {
  if (outcome?.status !== 'rejected') return '';
  switch (outcome.reason) {
    case 'empty-gesture': return 'Drag between two different points.';
    case 'stale-mark': return 'This mark changed. Select it again to edit.';
    case 'invalid-anchor': return 'The mark could not be placed. Try a shorter stroke.';
    case 'limit-reached': return 'This version has reached its mark limit.';
    case 'unavailable': return 'Pick and Cite need a live preview.';
    case 'nothing-to-undo':
    case 'nothing-to-redo': return '';
    default: return 'This change could not be applied to the selected capture.';
  }
}

export function AnnotationsPanel(props: AnnotationsPanelProps) {
  const { controller, overlayFrame, sourceFrame, unavailable, title } = props;
  const snapshot = useSyncExternalStore((listener) => controller.subscribe(listener), () => controller.snapshot, () => controller.snapshot);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [revisitOnly, setRevisitOnly] = useState(false);
  const [toolChoice, setToolChoice] = useState<Tool | null>('comment');
  const [cancel, setCancel] = useState(0);
  const [focusNote, setFocusNote] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const stage = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);
  const note = useRef<HTMLTextAreaElement>(null);
  const { editor, resolved, pendingNote } = snapshot;
  const { document } = editor;
  const { viewport, scroll } = overlayFrame;
  const frame = sourceFrame ?? snapshot.frame;
  const bounds = { ...scroll, width: viewport.w, height: viewport.h };
  const tool = sourceFrame ? toolChoice : editor.tool;
  const locked = snapshot.readOnly ? 'These annotations use an unsupported or invalid format and are read-only.'
    : unavailable ?? (!frame || frame.versionId !== document.versionId ? 'The capture is unavailable.'
      : snapshot.save === 'conflict' ? 'The stored annotations changed.' : snapshot.save === 'unknown' ? 'Check the last save first.' : undefined);
  const revisit = new Set<string>(document.revisit);
  const shown = document.annotations.map((mark) => sourceFrame ? resolveForCapture(mark, sourceFrame)
    : resolved.find((r) => r.annotation === mark) ?? resolveForDisplay(mark, frame ?? mark.anchor));
  const statuses = new Map(shown.map((item) => [item.annotation.id, item.status]));
  const selected = document.annotations.find((mark) => mark.id === selectedId);
  const mismatch = selected && statuses.get(selected.id) === 'other-version';
  const summary = selected && props.mockup?.summary(selected);
  const disabled = mismatch ? 'This mark belongs to a different capture.' : locked;
  const failure = rejection(snapshot.lastOutcome);

  useEffect(() => sourceFrame ? controller.autosave() : undefined, [controller, sourceFrame]);
  useEffect(() => {
    if (!sourceFrame) void controller.refreshResolution();
  }, [controller, document.annotations, snapshot.frame, sourceFrame]);
  useEffect(() => {
    if (focusNote && summary) {
      rail.current?.querySelector<HTMLElement>('[data-mockup-summary]')?.focus({ preventScroll: true });
      setFocusNote(false);
    } else if (focusNote && note.current) {
      if (selected) stage.current?.querySelector(`svg [data-letter="${selected.letter}"]`)?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      note.current.focus();
      note.current.scrollIntoView?.({ block: 'nearest' });
      setFocusNote(false);
    }
  }, [focusNote, selected, summary]);
  useEffect(() => { setCopyState('idle'); }, [document]);

  const selectTool = (next: Tool | null) => {
    if (locked) return;
    if (sourceFrame) setToolChoice(next);
    else controller.selectTool(next);
    if (next !== null) setSelectedId(null);
  };
  const done = () => {
    setCancel((n) => n + 1);
    setSelectedId(null);
    setFocusNote(false);
    stage.current?.focus();
  };
  const choose = (id: string, edit: boolean) => {
    props.onReviewStart?.();
    if (rail.current) rail.current.scrollTop = 0;
    if (tool !== 'comment' && tool !== null) selectTool(null);
    setSelectedId(id);
    setFocusNote(edit);
    if (!edit) stage.current?.focus({ preventScroll: true });
  };
  const draw = (kind: DrawKind, points: Parameters<AnnotationController['draw']>[1]) => {
    if (locked || tool !== kind) return;
    // Compare and Review can share the same controller. Use this surface's tool and frame at commit time.
    if (sourceFrame) controller.selectTool(kind);
    const result = controller.draw(kind, points, undefined, frame);
    if (result.status === 'applied' && result.created) {
      setRevisitOnly(false);
      choose(result.created.id, kind === 'comment' || kind === 'label');
    }
  };
  const reshape = (original: AnnotationRef, target: MarkTarget) => {
    if (!locked && !props.mockup?.summary(original)) controller.reshape(original, target, frame);
  };
  const remove = () => {
    if (selected && !disabled) { controller.remove(selected.id); done(); }
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (!event.currentTarget.contains(event.target as Node) || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (tool === 'pick' || tool === 'cite') selectTool(null);
      done();
      return;
    }
    const target = event.target as HTMLElement;
    if (locked || target.closest('textarea, input, select, [contenteditable=true]')) return;
    const key = event.key.toLowerCase();
    if ((event.metaKey || event.ctrlKey) && key === 'z') {
      event.preventDefault();
      if (event.shiftKey) controller.redo();
      else controller.undo();
      return;
    }
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    const next = toolForKey(key);
    if (key === 'v' || next) {
      event.preventDefault();
      if ((next === 'pick' || next === 'cite') && (sourceFrame || !controller.canPickOrCite)) return;
      selectTool(next && next !== tool ? next : null);
      stage.current?.focus();
    }
  };
  const copy = async () => {
    const options = title ? { title } : undefined;
    try {
      if (props.copyText) await props.copyText(controller.exportText(options));
      else if (controller.hasClipboard) await controller.copy(options);
      else return setCopyState('manual');
      setCopyState('copied');
    } catch { setCopyState('manual'); }
  };

  return <div className="hqa-review" style={{ minWidth: 0 }} onKeyDown={onKeyDown}>
    {(props.header || sourceFrame) && <div className="hqa-heading">
      {props.header}
      {props.mockup?.action(selected, disabled, (id) => { setRevisitOnly(false); choose(id, false); })}
      <AnnotationSaveState controller={controller} snapshot={snapshot} durable={!!props.durable} />
    </div>}
    <AnnotationToolbar tool={tool} liveAvailable={!sourceFrame && controller.canPickOrCite} canUndo={editor.past.length > 0}
      canRedo={editor.future.length > 0} readOnly={!!locked} disabledReason={locked} editAfterPlacement={!!sourceFrame}
      pendingNote={pendingNote} onPendingNote={(value) => controller.setPendingNote(value)}
      onTool={(next) => { selectTool(next); stage.current?.focus(); }}
      onUndo={() => controller.undo()} onRedo={() => controller.redo()} onCopy={copy} />
    {failure && <div className="hqa-notice" role="alert">{failure}</div>}
    {copyState !== 'idle' && <div className="hqa-notice" role="status">
      {copyState === 'copied' ? 'Annotations copied' : <label>Copy the notes and locations manually
        <textarea aria-label="Annotation export" readOnly rows={3} onFocus={(event) => event.currentTarget.select()}
          value={controller.exportText(title ? { title } : undefined)} />
      </label>}
      <ReviewButton onClick={() => setCopyState('idle')}>Dismiss</ReviewButton>
    </div>}
    <div className="hqa-work">
      <CaptureStage adaptive={!!sourceFrame} cancel={cancel} stage={stage} bounds={bounds} frame={overlayFrame} tool={tool} resolved={shown}
        revisit={revisit} selectedId={selected?.id ?? null} selected={mismatch ? undefined : selected}
        readOnly={!!locked} unavailable={unavailable} onDraw={draw} onReshape={reshape}
        canReshape={(annotation) => !props.mockup?.summary(annotation)}
        onErase={(point, radius, original) => {
          if (locked) return;
          if (sourceFrame) controller.selectTool('eraser');
          if (controller.erase(point, radius, frame, original).status === 'applied') props.onReviewStart?.();
        }}
        onSelect={(id) => choose(id, false)} onEdit={() => setFocusNote(true)} onClearSelection={done} onDelete={remove}>
        {props.children}
      </CaptureStage>
      <aside ref={rail} className="hqa-rail" aria-label="Review marks">
        {selected && <MarkInspector key={selected.id} summary={summary} noteRef={note} mark={selected} bounds={bounds} locked={disabled}
          revisit={revisit.has(selected.id)} onReshape={reshape} onDelete={remove} onDone={done}
          onToggleRevisit={() => controller.toggleRevisit(selected.id)}
          onNote={(id, value, group) => controller.setNote(id, value, group)}
          onFinishNote={() => {
            if (sourceFrame && controller.snapshot.save === 'dirty') void controller.save().catch(() => undefined);
          }}>
          {!disabled && props.renderRequest?.(selected)}
        </MarkInspector>}
        <AnnotationList compact summary={props.mockup?.summary} annotations={document.annotations} revisit={revisit} statuses={statuses}
          selectedId={selected?.id ?? null} readOnly={!!locked} revisitOnly={revisitOnly} onRevisitOnly={setRevisitOnly}
          onSelect={(id) => choose(id, true)} onNote={(id, value) => controller.setNote(id, value)}
          onToggleRevisit={(id) => { props.onReviewStart?.(); controller.toggleRevisit(id); }} onDelete={(id) => controller.remove(id)} />
      </aside>
    </div>
  </div>;
}
