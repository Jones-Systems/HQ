import { useLayoutEffect, useRef, useState } from 'react';
import { Button } from '@hq/ui';
import type { AnnotationRef, Rect, SourceFrame } from '../../../annotations/src/contract.ts';
import { sameCapture } from '../../../annotations/src/marks.ts';
import type { AnnotationSession } from '../annotation-session.ts';
import { EMPTY_EDIT, readVisualEdit, selectArea } from '../visual-edits.ts';
import { VisualEditDialog, type EditSession } from './InteractiveEdit.tsx';

interface SavedEditProps {
  readonly session: AnnotationSession;
  readonly selected?: AnnotationRef;
  readonly disabled?: string;
  readonly claimVisualEdit?: () => boolean;
  readonly select: (id: string) => void;
  readonly onStart: () => void;
}

interface Draft extends EditSession<SourceFrame> {
  readonly controller: AnnotationSession['controller'];
}

function matches(a: SourceFrame, b: SourceFrame) {
  return sameCapture(a, b) && a.scroll.x === b.scroll.x && a.scroll.y === b.scroll.y;
}

const changedMessage = 'The saved version or note changed. Close and review the current version.';

export function mockupSummary(mark: AnnotationRef) {
  const edit = readVisualEdit(mark);
  if (!edit) return null;
  return ['Visual edit', edit.text.trim() || edit.fill, edit.note.trim()].filter(Boolean).join(' · ');
}

export function SavedVisualEdit({ session, selected, disabled: reason, claimVisualEdit, select, onStart }: SavedEditProps) {
  const { target, controller } = session;
  const { frame, captureUrl } = target;
  const current = controller.snapshot.frame;
  const disabled = reason ?? (!current || !matches(frame, current) ? changedMessage : undefined);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const applied = useRef<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const mark = selected && matches(selected.anchor, frame) ? selected : undefined;
  const prior = mark && readVisualEdit(mark);
  const region = mark?.anchor.target.kind === 'region' && mark.kind === 'box' ? mark.anchor.target.rect : null;
  const area = region && selectArea(frame, region, { x: region.x + region.width, y: region.y + region.height });

  function open() {
    if (disabled || !captureUrl || draft) return;
    onStart();
    applied.current = null;
    setError(null);
    setDraft({ controller, capture: frame, version: target.version, image: captureUrl,
      ...(prior && mark ? { mark, initial: prior } : { initial: { ...EMPTY_EDIT, area } }) });
  }

  useLayoutEffect(() => {
    if (!claimVisualEdit?.() || draft || selected || disabled || !captureUrl) return;
    const button = trigger.current;
    if (!button?.isConnected || button.closest('[hidden], [inert], [aria-hidden="true"]')) return;
    // Launching a blank draft must not persist a review position or adopt a selected region.
    setDraft({ controller, capture: frame, version: target.version, image: captureUrl, initial: EMPTY_EDIT });
  }, [claimVisualEdit, draft, selected, disabled, controller, frame, target.version, captureUrl]);

  function stale(edit: Draft) {
    const { editor, frame: current, readOnly, save } = controller.snapshot;
    return edit.controller !== controller || !matches(edit.capture, frame) || captureUrl !== edit.image
      || !current || !matches(edit.capture, current)
      || editor.document.versionId !== edit.version || readOnly || save === 'conflict' || save === 'unknown'
      || (edit.mark !== undefined && !editor.document.annotations.includes(edit.mark));
  }

  function returnToMark() {
    const id = applied.current;
    applied.current = null;
    setDraft(null);
    if (id) select(id);
  }

  async function commit(note: string, { x, y, width, height }: Rect) {
    if (!draft || disabled || stale(draft) || applied.current) return false;
    const tool = controller.snapshot.editor.tool;
    if (!draft.mark) controller.selectTool('box');
    const result = draft.mark
      ? controller.setNote(draft.mark.id, note)
      : controller.draw('box', [{ x, y }, { x: x + width, y: y + height }], note, draft.capture);
    if (!draft.mark) controller.selectTool(tool);
    const id = result.status === 'applied' && (draft.mark?.id ?? result.created?.id);
    if (!id) {
      setError(result.status === 'rejected' && result.reason === 'limit-reached'
        ? 'This version has reached its mark limit.' : 'This visual edit could not be applied.');
      return false;
    }
    applied.current = id;
    if (await controller.save().catch(() => undefined) === 'saved') return true;
    // The edit is already in shared history. Its controller and the desktop review
    // guard now own recovery. Do not report success or apply this mark a second time.
    return 'review' as const;
  }

  const changed = draft && stale(draft);
  return <>
    <Button ref={trigger} size="sm" disabled={!!disabled || !captureUrl} title={disabled} aria-description={disabled} onClick={open}>
      {prior ? 'Edit mockup' : area ? 'Mock up area' : 'Visual edit'}
    </Button>
    {draft && <VisualEditDialog session={draft} commit={commit}
      hold={changed ? changedMessage : disabled ?? null}
      error={error} abandoned={false} hint="Saves a local mark. The original capture stays unchanged."
      onClose={returnToMark} onSaved={returnToMark} />}
  </>;
}
