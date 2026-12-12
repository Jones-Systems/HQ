import { useRef, type ReactNode, type Ref } from 'react';
import type { AnnotationId, AnnotationRef, Rect } from '../contract.ts';
import { targetBounds } from '../geometry.ts';
import { changeMark, isMark, isPin, markName, type Handle, type MarkTarget } from '../marks.ts';
import { LIMITS } from '../validate.ts';
import { ReviewButton } from './AnnotationToolbar.tsx';
import { ReviewIcon } from './ReviewIcon.tsx';

export function markSummary(mark: AnnotationRef): string {
  const { target } = mark.anchor;
  if (target.kind === 'text') return `“${target.quote.replace(/\s+/gu, ' ').trim()}”`;
  if (target.kind === 'element') return target.path.split(' > ').slice(-2).join(' > ');
  return markName(mark);
}

function Coordinate({ name, label, value, onChange }: {
  name: string; label: string; value: number; onChange: (value: number) => void;
}) {
  // Round only the displayed value. Just tabbing through the fields must preserve sub-pixel geometry.
  const shown = Number(value.toFixed(2));
  return <label>{label}<input type="number" step="any" aria-label={name} defaultValue={shown} key={value}
    onBlur={(event) => {
      const field = event.currentTarget;
      const next = field.valueAsNumber;
      field.value = String(shown);
      if (Number.isFinite(next) && next !== shown) onChange(next);
    }}
    onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.currentTarget.value = String(shown);
        event.currentTarget.blur();
      } else if (event.key === 'Enter') {
        event.preventDefault();
        event.currentTarget.blur();
      }
    }} /></label>;
}

function Position({ mark, bounds, onReshape }: {
  mark: AnnotationRef; bounds: Rect; onReshape: (mark: AnnotationRef, next: MarkTarget) => void;
}) {
  const { target } = mark.anchor;
  if (!isMark(target)) return null;
  const box = targetBounds(target);
  if (!box) return null;
  const field = (name: string, label: string, value: number, handle: Handle, axis: 'x' | 'y') =>
    <Coordinate name={name} label={label} value={value} onChange={(next) => {
      const delta = { x: 0, y: 0 };
      delta[axis] = next - value;
      onReshape(mark, changeMark(target, handle, delta, bounds));
    }} />;
  const sized = mark.kind !== 'label' && !isPin(mark);
  return <details className="hqa-position">
    <summary>{sized ? 'Position and size' : 'Position'} <span>CSS px</span></summary>
    <div className="hqa-fields">
      {mark.kind === 'arrow' && target.kind === 'ink' ? <>
        {field('Tail X', 'Tail X', target.points[0]!.x, 'tail', 'x')}
        {field('Tail Y', 'Tail Y', target.points[0]!.y, 'tail', 'y')}
        {field('Tip X', 'Tip X', target.points[1]!.x, 'head', 'x')}
        {field('Tip Y', 'Tip Y', target.points[1]!.y, 'head', 'y')}
      </> : <>
        {field('Position X', 'X', box.x, 'move', 'x')}
        {field('Position Y', 'Y', box.y, 'move', 'y')}
        {sized && (target.kind !== 'ink' || box.width > 0) && field('Width', 'Width', box.width, 'se', 'x')}
        {sized && (target.kind !== 'ink' || box.height > 0) && field('Height', 'Height', box.height, 'se', 'y')}
      </>}
    </div>
  </details>;
}

export interface MarkInspectorProps {
  readonly mark: AnnotationRef;
  readonly bounds: Rect;
  readonly revisit: boolean;
  readonly noteRef: Ref<HTMLTextAreaElement>;
  readonly summary?: string | null;
  readonly locked?: string;
  readonly onNote: (id: AnnotationId, value: string, group: symbol) => void;
  readonly onFinishNote: () => void;
  readonly onReshape: (mark: AnnotationRef, next: MarkTarget) => void;
  readonly onDelete: () => void;
  readonly onToggleRevisit: () => void;
  readonly onDone: () => void;
  readonly children?: ReactNode;
}

export function MarkInspector(props: MarkInspectorProps) {
  const { mark, locked } = props;
  const group = useRef(Symbol());
  return <section className="hqa-inspector" aria-label={`Edit annotation ${mark.letter}`}>
    <div className="hqa-row hqa-mark-heading">
      <strong className="hqa-letter">{mark.letter}</strong>
      <strong>{markName(mark)}</strong>
      <div className="hqa-end">
        <ReviewButton aria-label="Revisit" aria-pressed={props.revisit}
          reason={locked} title={props.revisit ? 'Remove the Revisit flag' : 'Flag for a second look'} onClick={props.onToggleRevisit}>
          <ReviewIcon name="flag" />Revisit
        </ReviewButton>
      </div>
    </div>
    {!isMark(mark.anchor.target) && <div className="hqa-excerpt">{markSummary(mark)}</div>}
    {props.summary ? <div className="hqa-excerpt" data-mockup-summary="" tabIndex={-1}>
      {props.summary}
      <details><summary>Change details</summary><p style={{ whiteSpace: 'pre-wrap' }}>{mark.note}</p></details>
    </div> : <textarea ref={props.noteRef} aria-label={`Note for ${mark.letter}`} value={mark.note} rows={3} maxLength={LIMITS.note}
      aria-keyshortcuts="Control+Enter Meta+Enter"
      placeholder={mark.kind === 'label' ? 'Text to show on the screen' : 'What should change here?'}
      readOnly={!!locked} onFocus={() => { group.current = Symbol(); }}
      onKeyDown={(event) => {
        if (event.key !== 'Enter' || !(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey || event.nativeEvent.isComposing) return;
        event.preventDefault();
        event.stopPropagation();
        props.onDone();
      }}
      onChange={(event) => props.onNote(mark.id, event.target.value, group.current)}
      onBlur={props.onFinishNote} />}
    <div className="hqa-row">
      <ReviewButton variant="secondary" title="Return to the screen (⌘/Ctrl Enter or Esc)" onClick={props.onDone}>
        <ReviewIcon name="done" />Done
      </ReviewButton>
      <div className="hqa-end">
        <ReviewButton aria-label="Delete" reason={locked} variant="danger-ghost" title="Remove this mark (Delete)" onClick={props.onDelete}>
          <ReviewIcon name="delete" />Delete
        </ReviewButton>
      </div>
    </div>
    {locked ? <p className="hqa-muted">{locked}</p> : !props.summary && <Position mark={mark} bounds={props.bounds} onReshape={props.onReshape} />}
    {props.children}
  </section>;
}
