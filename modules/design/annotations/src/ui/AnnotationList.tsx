import { useEffect, useId, useState } from 'react';
import type { AnnotationId, AnnotationRef } from '../contract.ts';
import type { AnchorStatus } from '../resolution.ts';
import { LIMITS } from '../validate.ts';
import { ReviewButton } from './AnnotationToolbar.tsx';
import { markSummary } from './MarkInspector.tsx';

const STATUS_TEXT: Readonly<Record<AnchorStatus, string>> = {
  exact: 'Anchored',
  reflowed: 'Re-found at a new position',
  changed: 'Element text changed',
  'frame-mismatch': 'Shown at the original viewport width',
  missing: 'Not found in this render',
  'other-version': 'This mark belongs to a different capture.',
};

export interface AnnotationListProps {
  readonly annotations: readonly AnnotationRef[];
  readonly revisit: ReadonlySet<string>;
  readonly statuses: ReadonlyMap<string, AnchorStatus>;
  readonly selectedId: string | null;
  readonly readOnly: boolean;
  readonly revisitOnly: boolean;
  readonly onRevisitOnly: (value: boolean) => void;
  readonly onSelect: (id: AnnotationId) => void;
  readonly onNote: (id: AnnotationId, note: string) => void;
  readonly onToggleRevisit: (id: AnnotationId) => void;
  readonly onDelete: (id: AnnotationId) => void;
  /** Saved captures have a separate inspector. Live previews edit notes in place. */
  readonly compact?: boolean;
  readonly summary?: (mark: AnnotationRef) => string | null;
}

/** Live previews own their save lifecycle and commit only once on blur. */
function NoteField({ letter, note, readOnly, onCommit }: { letter: string; note: string; readOnly: boolean; onCommit: (note: string) => void }) {
  const [draft, setDraft] = useState(note);
  useEffect(() => setDraft(note), [note]);
  return <textarea aria-label={`Note for ${letter}`} value={draft} readOnly={readOnly} rows={2} maxLength={LIMITS.note}
    onChange={(event) => setDraft(event.target.value)} onBlur={() => { if (draft !== note) onCommit(draft); }} />;
}

export function AnnotationList(props: AnnotationListProps) {
  const listId = useId();
  const visible = props.revisitOnly ? props.annotations.filter((a) => props.revisit.has(a.id)) : props.annotations;
  return <section className="hqa-list" aria-label="Annotations">
    <div className="hqa-row hqa-count">
      <strong>{visible.length} {visible.length === 1 ? 'mark' : 'marks'}</strong>
      <label className="hqa-end">
        <input type="checkbox" checked={props.revisitOnly} onChange={(event) => props.onRevisitOnly(event.target.checked)} />
        Show Revisit only
      </label>
    </div>
    {!visible.length && <p className="hqa-empty">{props.revisitOnly ? 'No marks flagged. Clear the filter to see all marks.'
      : props.readOnly ? 'No marks to show.' : props.compact ? 'Choose Comment and click or drag on the screen. Your notes will appear here.'
        : 'Choose a tool and mark the preview to start.'}</p>}
    <ol>
      {visible.map((annotation) => {
        const marked = props.revisit.has(annotation.id);
        const description = `${listId}-${annotation.letter}`;
        const status = props.statuses.get(annotation.id);
        const locked = props.readOnly || status === 'other-version' ? 'This mark is read-only.' : undefined;
        return <li key={annotation.id} data-letter={annotation.letter} aria-current={props.selectedId === annotation.id ? 'true' : undefined}>
          <div className="hqa-row">
            <ReviewButton className="hqa-item" onClick={() => props.onSelect(annotation.id)}
              aria-label={`Select annotation ${annotation.letter}`} aria-describedby={description}>
              <span className="hqa-letter">{annotation.letter}</span>
              <span className="hqa-item-text" id={description}>{props.summary?.(annotation) ?? (props.compact && annotation.note.trim() ? annotation.note : markSummary(annotation))}</span>
            </ReviewButton>
            {(!props.compact || props.selectedId !== annotation.id) && <ReviewButton aria-pressed={marked} reason={locked}
              title="Flag for a second look" variant={marked ? 'secondary' : 'ghost'} onClick={() => props.onToggleRevisit(annotation.id)}>Revisit</ReviewButton>}
            {!props.compact && <ReviewButton variant="danger-ghost" reason={locked} onClick={() => props.onDelete(annotation.id)}>Delete</ReviewButton>}
          </div>
          {status && status !== 'exact' && <div className="hqa-muted">{STATUS_TEXT[status]}</div>}
          {!props.compact && <NoteField letter={annotation.letter} note={annotation.note} readOnly={!!locked}
            onCommit={(note) => props.onNote(annotation.id, note)} />}
        </li>;
      })}
    </ol>
  </section>;
}
