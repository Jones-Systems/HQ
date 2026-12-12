import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Button, Dialog, Portal } from '@hq/ui';
import type { CaptureRecord } from '@hq/contracts/preview';
import type { AnnotationRef, Rect } from '../../../annotations/src/contract.ts';
import { anchorMatches, type InteractiveSnapshot } from '../interactive-workspace.ts';
import { describePreviewError } from '../preview-frame.ts';
import { editProblem, visualNote, type EditFrame, type VisualEdit } from '../visual-edits.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';
import { InteractiveEditFields } from './InteractiveEditFields.tsx';
import { InteractiveEditStage } from './InteractiveEditStage.tsx';
import './InteractiveEdit.css';

export interface EditSession<T extends EditFrame = CaptureRecord> {
  readonly capture: T;
  readonly version: string;
  readonly image: string;
  readonly initial: VisualEdit;
  readonly mark?: AnnotationRef;
}

interface EditProps {
  readonly session: EditSession;
  readonly snapshot: InteractiveSnapshot;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}

/** A local draft over a saved image. The shared dialog also fences the separate native preview. */
export function InteractiveEdit({ session, snapshot, onClose, onSaved }: EditProps) {
  const { capture, version, image, mark } = session;
  const { interactive } = useDesignWorkspace();
  const annotation = snapshot.annotations?.snapshot;
  const stale = snapshot.version !== version || snapshot.capture !== capture || snapshot.image !== image
    || !annotation?.frame || !anchorMatches(annotation.frame, capture, version)
    || (mark && (!annotation.editor.document.annotations.includes(mark) || !anchorMatches(mark.anchor, capture, version)));
  const blocked = snapshot.held ? 'Check the previous save before continuing.'
    : snapshot.busy ? 'Wait for the current action to finish.'
    : stale ? 'The capture or comment changed. Close this draft and review the current capture.'
    : annotation?.readOnly ? 'These comments are read-only.'
    : null;

  async function commit(note: string, { x, y, width, height }: Rect) {
    // Reopening changes only the note, in one undoable transaction. The original region, letter
    // and inclusion choice remain intact. Recheck identity after the workspace's async status read.
    const saved = mark
      ? await interactive.editMark(version, (controller) => controller.snapshot.editor.document.annotations.includes(mark)
        ? controller.setNote(mark.id, note) : { status: 'rejected', reason: 'stale-mark' })
      : await interactive.comment(version, 'box', [{ x, y }, { x: x + width, y: y + height }], note);
    return Boolean(saved);
  }
  return <VisualEditDialog session={session} commit={commit} onClose={onClose} onSaved={onSaved}
    hold={blocked} abandoned={!!stale || snapshot.held} error={snapshot.error ? describePreviewError(snapshot.error) : null}
    hint="Saves a comment on this capture. Your site stays unchanged." />;
}

interface DialogProps extends Pick<EditProps, 'onClose' | 'onSaved'> {
  readonly session: EditSession<EditFrame>;
  readonly hold: string | null;
  readonly abandoned: boolean;
  readonly error: string | null;
  readonly hint: string;
  /** Only a confirmed write is true. An applied but unconfirmed saved-screen mark belongs to Review. */
  readonly commit: (note: string, source: Rect) => Promise<boolean | 'review'>;
}

function reserveNotifications(dialog: HTMLElement, stack: HTMLElement) {
  // Keep the image and click targets still as compact confirmations expire. Tall stacks need their own column.
  const minEditorWidth = 320;
  let bottom = 0;
  let right = 0;
  function fit() {
    const box = stack.getBoundingClientRect();
    const occupied = box.height > 0 ? Math.ceil(window.innerHeight - box.top) : 0;
    const inset = Math.ceil(window.innerWidth - box.left);
    const beside = occupied > window.innerHeight / 3 && box.left >= minEditorWidth;
    if (occupied > 0 && !beside) {
      bottom = Math.max(bottom, occupied);
      right = Math.max(right, inset);
    }
    const shareFooter = !beside && window.innerWidth - right >= minEditorWidth;
    dialog.style.setProperty('--hqw-edit-side', `${beside ? inset : 0}px`);
    dialog.style.setProperty('--hqw-edit-footer-right', `${shareFooter ? right : 0}px`);
    dialog.style.setProperty('--hqw-edit-footer-height', `${shareFooter ? bottom : 0}px`);
    dialog.style.setProperty('--hqw-edit-footer-bottom', `${beside || shareFooter ? 0 : bottom}px`);
  }
  function resize() { bottom = right = 0; fit(); }
  fit();
  const observer = new ResizeObserver(fit);
  observer.observe(stack);
  window.addEventListener('resize', resize);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', resize);
  };
}

export function VisualEditDialog({ session, commit, onClose, onSaved, hold, error, hint, abandoned }: DialogProps) {
  const { capture, version, image, initial, mark } = session;
  const board = useRef<HTMLButtonElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const keep = useRef<HTMLButtonElement>(null);
  const text = useRef<HTMLTextAreaElement>(null);
  const [loaded, setLoaded] = useState<boolean | null>(null);
  const [original, setOriginal] = useState(false);
  const [sample, setSample] = useState<'color' | 'fill' | null>(null);
  const [discard, setDiscard] = useState(false);
  const [quitPaused, setQuitPaused] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'review' | 'refused' | 'unknown'>('idle');
  const saving = saveState === 'saving';
  const finished = saveState === 'saved' || saveState === 'review';
  const writing = useRef(false);
  const [edit, setEdit] = useState(initial);
  const unsaved = useRef(false);
  const [past, setPast] = useState<readonly VisualEdit[]>([]);
  const [future, setFuture] = useState<readonly VisualEdit[]>([]);
  const group = useRef<string | undefined>(undefined);
  const blocked = hold ?? (saveState === 'unknown' ? 'Save unconfirmed. Check the capture before trying again.'
    : saving ? 'Wait for the current action to finish.'
    : loaded === false ? 'The image is missing or has a different size. Capture this page again.'
    : loaded === null ? 'Loading the saved image…' : null);
  const problem = blocked ?? (sample ? 'Sample a color from the saved image or press Escape.'
    : original ? 'Switch to Mockup to edit or save.'
    : mark && visualNote(edit, version) === mark.note ? 'Make a change to update this comment.' : editProblem(capture, edit, version));
  const locked = !!blocked || original || discard;

  // Quit can arrive before React renders the last keystroke. Track the local draft
  // independently of the annotation writer and the region comment that seeded it.
  function updateEdit(next: VisualEdit) {
    unsaved.current = JSON.stringify(next) !== JSON.stringify(initial);
    setEdit(next);
    if (!unsaved.current) setQuitPaused(false);
    if (saveState === 'refused') setSaveState('idle');
  }

  function incompleteInput() {
    // Number and color fields keep incomplete text out of the preview model.
    return Array.from(form.current?.querySelectorAll('input') ?? []).find(input =>
      input.getAttribute('aria-invalid') === 'true' || !input.validity.valid);
  }

  useLayoutEffect(() => {
    if (finished) return;
    function beforeUnload(event: BeforeUnloadEvent) {
      if (!writing.current && !unsaved.current && !incompleteInput()) return;
      event.preventDefault();
      if (typeof event.returnValue === 'string') event.returnValue = 'Unsaved visual edit';
      setQuitPaused(true);
    }
    window.addEventListener('beforeunload', beforeUnload);
    return () => window.removeEventListener('beforeunload', beforeUnload);
  }, [finished]);

  useLayoutEffect(() => {
    const dialog = form.current?.closest<HTMLElement>('.hqw-edit');
    const stack = document.querySelector<HTMLElement>('.hq-toast-viewport');
    if (dialog && stack) return reserveNotifications(dialog, stack);
  }, []);

  // Release the modal focus trap before returning to Review or selecting an applied mark.
  useEffect(() => {
    if (saveState === 'saved') onSaved();
    else if (saveState === 'review') onClose();
  }, [saveState, onSaved, onClose]);
  const wasDiscarding = useRef(false);
  useLayoutEffect(() => {
    if (discard) keep.current?.focus();
    else if (wasDiscarding.current) board.current?.focus({ preventScroll: true });
    wasDiscarding.current = discard;
  }, [discard]);

  function change(patch: Partial<VisualEdit>, field?: string) {
    if (locked || writing.current) return;
    const next = { ...edit, ...patch };
    if (JSON.stringify(next) === JSON.stringify(edit)) return;
    if (!field || group.current !== field) setPast([...past.slice(-63), edit]);
    group.current = field;
    updateEdit(next);
    setFuture([]);
  }

  function step(redo: boolean) {
    const next = (redo ? future : past).at(-1);
    if (!next || sample || locked || writing.current) return;
    group.current = undefined;
    setPast(redo ? [...past, edit] : past.slice(0, -1));
    setFuture(redo ? future.slice(0, -1) : [...future, edit]);
    updateEdit(next);
  }

  function shortcut(event: KeyboardEvent) {
    if (event.defaultPrevented || event.altKey || !(event.ctrlKey || event.metaKey) || event.nativeEvent.isComposing) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
    const key = event.key.toLowerCase();
    if (key !== 'z' && key !== 'y') return;
    event.preventDefault();
    step(key === 'y' || event.shiftKey);
  }

  function cancel() {
    if (writing.current) return;
    if (sample) setSample(null);
    else if (discard) setDiscard(false);
    else if ((!abandoned || quitPaused) && (unsaved.current || incompleteInput())) setDiscard(true);
    else onClose();
  }

  async function save() {
    if (problem || !edit.area || writing.current || !form.current) return;
    // Incomplete input stays in the field. Do not silently save the last valid preview.
    const invalid = incompleteInput();
    if (invalid) { invalid.focus(); return; }
    if (!form.current.reportValidity()) return;
    writing.current = true;
    setSaveState('saving');
    const note = visualNote(edit, version);
    try {
      const result = await commit(note, edit.area.source);
      if (result === true) { setSaveState('saved'); return; }
      if (result === 'review') { setSaveState('review'); return; }
      setSaveState('refused');
    } catch {
      // A missing result cannot authorize a second write.
      setSaveState('unknown');
    }
    unsaved.current = true;
    writing.current = false;
  }

  if (finished) return null;
  const location = capture.route + capture.state;
  const failure = error ?? (saveState === 'unknown' ? blocked : saveState === 'refused' && !hold ? 'Could not save this visual edit.' : null);
  const warning = saving ? 'Saving this visual edit. Quit again after it’s saved.'
    : blocked ? 'Quit paused. Choose Cancel to confirm discard, then quit again.'
    : 'Unsaved visual edit. Save or choose Cancel to discard, then quit again.';
  const actions = discard ? <>
    <span role="alert">{quitPaused && 'Quit paused. '}Discard this draft?</span>
    <Button ref={keep} onClick={cancel}>Keep editing</Button>
    <Button variant="danger" onClick={onClose}>Discard draft</Button>
  </> : <>
    {quitPaused ? <span role="alert">{warning}{!saving && (failure || problem) && <> {failure ?? problem}</>}</span>
      : failure ? <span role="alert">{failure}</span> : <span role="status">{problem ?? hint}</span>}
    <Button variant="ghost" disabled={saving} onClick={cancel}>Cancel</Button>
    <Button variant="primary" disabled={!!problem && !saving} busy={saving} busyLabel="Saving" onClick={() => void save()}>
      {mark ? 'Update visual edit' : 'Save visual edit'}
    </Button>
  </>;

  return <Portal>
    <div onKeyDown={shortcut}>
      <Dialog open className="hqw-edit" initialFocusRef={board} onClose={cancel} dismissOnScrim={false} actions={actions}
        title={<>Visual edit <span aria-hidden="true" className="hqw-edit-local">Local mockup</span>
          <span aria-hidden="true" className="hqw-edit-route" title={location}>{location}</span>
          <span aria-hidden="true">{capture.viewport.w} × {capture.viewport.h}</span></>}>
        <div className="hqw-edit-layout" inert={discard || saving}>
          <InteractiveEditStage capture={capture} image={image} loaded={loaded} edit={edit} board={board} disabled={!!blocked}
            original={original} canRedraw={!mark} onCompare={setOriginal} onLoad={setLoaded}
            sample={sample} onSample={(hex) => {
              if (sample && hex) change({ [sample]: hex });
              setSample(null);
            }}
            undo={!sample && !locked && past.length ? () => step(false) : undefined}
            redo={!sample && !locked && future.length ? () => step(true) : undefined}
            onArea={(area) => change({ area })} onType={() => text.current?.focus()} />
          <form ref={form} aria-label="Visual edit properties" onSubmit={(event) => event.preventDefault()}
            onChange={() => { if (!unsaved.current) setQuitPaused(false); }}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && event.defaultPrevented && !unsaved.current) setQuitPaused(false);
            }}
            onBlur={() => { group.current = undefined; }}>
            <fieldset disabled={locked || !!sample}>
              <InteractiveEditFields capture={capture} edit={edit} text={text} change={change} onSample={setSample} />
            </fieldset>
          </form>
        </div>
      </Dialog>
    </div>
  </Portal>;
}
