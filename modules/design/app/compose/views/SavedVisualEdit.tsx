import { useRef, useState } from 'react';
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
  readonly select: (id: string) => void;
  readonly onStart: () => void;
}

interface Draft extends EditSession<SourceFrame> {
  readonly controller: AnnotationSession['controller'];
}

function matches(a: SourceFrame, b: SourceFrame) {
  return sameCapture(a, b) && a.scroll.x === b.scroll.x && a.scroll.y === b.scroll.y;
}

export function mockupSummary(mark: AnnotationRef) {
  const edit = readVisualEdit(mark);
  if (!edit) return null;
  return ['Visual edit', edit.text.trim() || edit.fill, edit.note.trim()].filter(Boolean).join(' · ');
}

export function SavedVisualEdit({ session, selected, disabled, select, onStart }: SavedEditProps) {
  const { target, controller } = session;
  const { frame, captureUrl } = target;
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState<string | null>(null);
  const applied = useRef<string | null>(null);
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

  function stale(edit: Draft) {
    const { editor, readOnly, save } = controller.snapshot;
    return edit.controller !== controller || !matches(edit.capture, frame) || captureUrl !== edit.image
      || editor.document.versionId !== edit.version || readOnly || save === 'conflict' || save === 'unknown'
      || (edit.mark !== undefined && !editor.document.annotations.includes(edit.mark));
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
    // The edit is now a single entry in the shared history. Let the panel show its real
    // save or recovery state even when the write failed. Never apply the same edit twice.
    await controller.save().catch(() => undefined);
    return true;
  }

  const changed = draft && stale(draft);
  return <>
    <Button size="sm" disabled={!!disabled || !captureUrl} title={disabled} onClick={open}>
      {prior ? 'Edit mockup' : area ? 'Mock up area' : 'Visual edit'}
    </Button>
    {draft && <VisualEditDialog session={draft} commit={commit}
      hold={changed ? 'The saved version or note changed. Close and review the current version.' : disabled ?? null}
      error={error} abandoned={false} hint="Saves a local mark. The original capture stays unchanged."
      onClose={() => setDraft(null)}
      onSaved={() => { setDraft(null); if (applied.current) select(applied.current); }} />}
  </>;
}
