import { useEffect, useId, useLayoutEffect, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import type { AnnotationRef, Point, Rect } from '../contract.ts';
import type { OverlayFrame } from '../geometry.ts';
import { changeMark, isMark, within } from '../marks.ts';
import { AnnotationOverlay, type OverlayProps } from './AnnotationOverlay.tsx';
import { TOOL_SPECS } from './AnnotationToolbar.tsx';
import { ReviewIcon } from './ReviewIcon.tsx';

interface CaptureStageProps extends OverlayProps {
  readonly adaptive: boolean;
  readonly cancel: number;
  readonly bounds: Rect;
  readonly stage: RefObject<HTMLDivElement | null>;
  readonly selected?: AnnotationRef;
  readonly unavailable?: string;
  readonly onDelete: () => void;
  readonly onEdit: () => void;
  readonly children?: ReactNode;
}

const STEPS: Readonly<Record<string, Point>> = {
  ArrowUp: { x: 0, y: -1 }, ArrowDown: { x: 0, y: 1 }, ArrowLeft: { x: -1, y: 0 }, ArrowRight: { x: 1, y: 0 },
};

function useFit(stage: CaptureStageProps['stage'], frame: OverlayFrame, adaptive: boolean) {
  const [fit, setFit] = useState(frame.zoom);
  const { w, h } = frame.viewport;
  useLayoutEffect(() => {
    const node = stage.current;
    if (!node || !adaptive) return;
    const measure = () => {
      const width = node.clientWidth - 24;
      const height = node.clientHeight - 24;
      if (width > 0 && height > 0) setFit(Math.min(1, width / w, height / h));
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [adaptive, stage, w, h]);
  return fit;
}

/** Pointer, zoom and keyboard all address the same source CSS pixels. */
export function CaptureStage(props: CaptureStageProps) {
  const { frame, stage, bounds, tool, readOnly, selected, unavailable } = props;
  const fit = useFit(stage, frame, props.adaptive);
  const [scale, setScale] = useState('fit');
  const [cursor, setCursor] = useState<Point | null>(null);
  const [start, setStart] = useState<Point | null>(null);
  useEffect(() => { setStart(null); setCursor(null); }, [tool, props.cancel]);
  const hint = useId();
  const help = useId();
  const zoom = props.adaptive ? (scale === 'fit' ? fit : Number(scale)) : frame.zoom;
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  const movable = selected && props.canReshape?.(selected) !== false && isMark(selected.anchor.target) && (tool === null || tool === 'comment');
  const onKeyDown = (event: KeyboardEvent) => {
    if (readOnly || event.ctrlKey || event.metaKey || event.altKey) return;
    const step = STEPS[event.key];
    const point = cursor ?? center;
    if (step) {
      event.preventDefault();
      const n = event.shiftKey ? 10 : 1;
      const delta = { x: step.x * n, y: step.y * n };
      if (selected && movable && isMark(selected.anchor.target)) {
        props.onReshape?.(selected, changeMark(selected.anchor.target, 'move', delta, bounds));
      } else setCursor(within({ x: point.x + delta.x, y: point.y + delta.y }, bounds));
      return;
    }
    if (selected && (event.key === 'Backspace' || event.key === 'Delete')) {
      event.preventDefault();
      props.onDelete();
      return;
    }
    if (event.key !== 'Enter' || event.repeat) return;
    event.preventDefault();
    if (selected && (tool === null || tool === 'comment')) return props.onEdit();
    if (!tool || tool === 'pick' || tool === 'cite') return;
    if (tool === 'eraser') return props.onErase(point, 8 / zoom);
    if (!start && (tool === 'arrow' || tool === 'box' || tool === 'ink' || (tool === 'comment' && event.shiftKey))) {
      setStart(point);
      setCursor(point);
      return;
    }
    props.onDraw(tool, start ? [start, point] : [point]);
    setStart(null);
    setCursor(null);
  };
  const caption = unavailable ?? (readOnly ? 'Review only' : start ? 'Move to the other end and press Enter.'
    : movable ? 'Drag or use arrow keys to move the mark.'
    : TOOL_SPECS.find((item) => item.tool === tool)?.hint ?? 'Select a mark to move or edit it.');
  const coordinates = cursor && !movable ? `${Math.round(cursor.x)}, ${Math.round(cursor.y)} px` : '';
  return <div className="hqa-stage">
    <div className="hqa-guidance">
      <span id={hint}>{caption}</span>
      {props.adaptive && <select className="hqa-end" aria-label="Capture zoom" value={scale} onChange={(event) => setScale(event.target.value)}>
        <option value="fit">Fit · {Math.round(fit * 100)}%</option>
        {[0.5, 0.75, 1, 1.5, 2].map((s) => <option key={s} value={s}>{s * 100}%</option>)}
      </select>}
      <details className="hqa-keys">
        <summary aria-label={coordinates ? `Keyboard controls · ${coordinates}` : 'Keyboard controls'}>
          <ReviewIcon name="keyboard" />
          <span>{coordinates || 'Keyboard controls'}</span>
          <ReviewIcon name="down" />
        </summary>
        <div id={help}>Focus the screen and use arrows to move by 1 px, or Shift + arrows for 10 px.
          Enter places a point or edits a selection. Shift + Enter starts a region. For shapes, press Enter at each end.
          Delete removes a selection. Esc cancels. M comments, V moves, L labels, B draws a box, A draws an arrow, I draws ink and E erases.
          In a note, press ⌘ + Enter or Ctrl + Enter to finish editing.</div>
      </details>
    </div>
    <div className="hqa-scroller" ref={stage} tabIndex={0} role="group" aria-label="Mark capture" aria-describedby={`${hint} ${help}`}
      onKeyDown={onKeyDown} onPointerDownCapture={(event) => {
        if (event.button !== 0 || readOnly || tool === 'pick' || tool === 'cite') return;
        event.currentTarget.focus({ preventScroll: true });
        setStart(null);
        setCursor(null);
      }}
      onFocus={(event) => {
        if (!readOnly && !selected && event.currentTarget === event.target) setCursor((p) => p ?? center);
      }}>
      <div className="hqa-image" style={{ width: frame.viewport.w * zoom, height: frame.viewport.h * zoom }}>
        {props.children}
        {!unavailable && <AnnotationOverlay {...props} key={`${tool}-${zoom}-${props.cancel}`} frame={{ ...frame, zoom }} cursor={movable ? null : cursor} />}
      </div>
    </div>
  </div>;
}
