import { useId, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { AnnotationRef, Point, Rect } from '../contract.ts';
import type { DrawKind, Tool } from '../editor.ts';
import { overlayToSourcePoint, rectFromPoints, sourceToOverlayPoint, sourceToOverlayRect, type OverlayFrame } from '../geometry.ts';
import { changeMark, clamp, handlesFor, isMark, within, type Handle, type MarkTarget } from '../marks.ts';
import { resolveForDisplay, type AnchorStatus, type ResolvedAnnotation } from '../resolution.ts';
import { LIMITS } from '../validate.ts';

export interface OverlayProps {
  readonly frame: OverlayFrame;
  /** Compare lays out the entire scrollable document, while a still shows only the captured viewport. */
  readonly extent?: { readonly width: number; readonly height: number };
  readonly tool: Tool | null;
  readonly resolved: readonly ResolvedAnnotation[];
  readonly revisit: ReadonlySet<string>;
  readonly selectedId: string | null;
  readonly readOnly: boolean;
  readonly cursor?: Point | null;
  /** Points are source CSS px. */
  readonly onDraw: (kind: DrawKind, points: readonly Point[]) => void;
  readonly onErase: (point: Point, radius: number, original?: AnnotationRef) => void;
  readonly onSelect: (id: string) => void;
  readonly canReshape?: (mark: AnnotationRef) => boolean;
  readonly onReshape?: (original: AnnotationRef, target: MarkTarget) => void;
  readonly onClearSelection?: () => void;
}

type Gesture = {
  readonly id: number;
  readonly start: Point;
  readonly tool: Tool | null;
  readonly edit?: { readonly original: AnnotationRef; readonly handle: Handle };
  readonly erase?: AnnotationRef;
  readonly points: readonly Point[];
};

const MARK = 'var(--hq-accent, #285bb5)';
const PAPER = 'var(--hq-on-accent, #fff)';
const ERASER_RADIUS_PX = 8;
const THRESHOLD = 4;

function dashFor(status: AnchorStatus): string | undefined {
  return status === 'missing' || status === 'frame-mismatch' || status === 'changed' ? '6 4' : undefined;
}

function extend(gesture: Gesture, point: Point, zoom: number): Gesture {
  const { points, start, tool } = gesture;
  if (tool === 'ink' && !gesture.edit) {
    const last = points.at(-1)!;
    if (point.x === last.x && point.y === last.y) return gesture;
    // Keep the first over-limit sample so the reducer rejects the whole gesture instead of silently truncating it.
    return points.length > LIMITS.points ? gesture : { ...gesture, points: [...points, point] };
  }
  const dragged = Math.hypot(point.x - start.x, point.y - start.y) * zoom >= THRESHOLD;
  return { ...gesture, points: dragged || gesture.edit ? [start, point] : [start] };
}

function editTarget(gesture: Gesture, bounds: Rect): MarkTarget | null {
  if (!gesture.edit || gesture.points.length < 2) return null;
  const { original, handle } = gesture.edit;
  const { target } = original.anchor;
  const end = gesture.points.at(-1)!;
  return isMark(target) ? changeMark(target, handle, { x: end.x - gesture.start.x, y: end.y - gesture.start.y }, bounds) : null;
}

/** Keep the letter legible at the edges without shifting the underlying point or shape. */
function Badge({ anchor, mark, width, height, selected, revisit }: {
  anchor: Point; mark: AnnotationRef; width: number; height: number; selected: boolean; revisit: boolean;
}) {
  if (anchor.x < 0 || anchor.y < 0 || anchor.x > width || anchor.y > height) return null;
  const radius = Math.max(10, 5 + mark.letter.length * 3.5);
  const x = clamp(anchor.x + radius + 3, radius + 2, width - radius - 2);
  const y = clamp(anchor.y - radius - 3, radius + 2, height - radius - 2);
  const label = mark.kind === 'label' ? mark.note.trim().replace(/\s+/gu, ' ') : '';
  const left = x > width / 2;
  const room = (left ? x : width - x) - radius - 5;
  const max = Math.max(1, Math.floor((room - 14) / 7));
  const chars = Array.from(label);
  const text = chars.length > max ? chars.slice(0, max - 1).join('') + '…' : label;
  const length = Math.min(room, 14 + Math.min(chars.length, max) * 7);
  return <g data-mark-badge="" style={{ cursor: 'grab' }}>
    <line x1={anchor.x} y1={anchor.y} x2={x} y2={y} stroke={MARK} strokeWidth={2} />
    <circle cx={anchor.x} cy={anchor.y} r={3} stroke={PAPER} strokeWidth={1.5} fill={MARK} />
    {revisit && <circle cx={x} cy={y} r={radius + 3} stroke={MARK} strokeWidth={1.5} strokeDasharray="2 2" fill="none" />}
    <circle cx={x} cy={y} r={radius} fill={selected ? PAPER : MARK} stroke={selected ? MARK : PAPER} strokeWidth={2} />
    <text x={x} y={y} textAnchor="middle" dominantBaseline="central" fill={selected ? MARK : PAPER} fontSize={11} fontWeight={700}>{mark.letter}</text>
    {text && length > 14 && <g transform={`translate(${left ? x - radius - 4 - length : x + radius + 4},${y})`}>
      <title>{mark.note}</title>
      <rect y={-11} width={length} height={22} rx={5} fill={MARK} stroke={PAPER} />
      <text x={7} dominantBaseline="central" fill={PAPER} fontSize={12} fontWeight={600} textLength={length - 14} lengthAdjust="spacingAndGlyphs">{text}</text>
    </g>}
  </g>;
}

/** The SVG and capture share one box. Live Pick and Cite pass all pointer events to the preview agent. */
export function AnnotationOverlay(props: OverlayProps) {
  const { frame, tool, readOnly, onReshape } = props;
  const [preview, setPreview] = useState<Gesture | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const markerId = useId();
  const bounds = { ...frame.scroll, width: props.extent?.width ?? frame.viewport.w, height: props.extent?.height ?? frame.viewport.h };
  const width = bounds.width * frame.zoom;
  const height = bounds.height * frame.zoom;
  const selectable = !!onReshape && (tool === null || tool === 'comment');
  const capturing = !readOnly && (selectable || (tool !== null && tool !== 'pick' && tool !== 'cite'));
  const sourcePoint = (event: ReactPointerEvent<SVGSVGElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return within(overlayToSourcePoint({
      x: (event.clientX - box.left) * (box.width ? width / box.width : 1),
      y: (event.clientY - box.top) * (box.height ? height / box.height : 1),
    }, frame), bounds);
  };
  const reset = () => { gesture.current = null; setPreview(null); };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!capturing || event.button !== 0 || gesture.current) return;
    event.preventDefault();
    const hit = event.target as Element;
    const letter = hit.closest('[data-letter]')?.getAttribute('data-letter');
    const mark = letter && (selectable || tool === 'eraser') ? props.resolved.find((r) => r.annotation.letter === letter) : undefined;
    const start = sourcePoint(event);
    const handle = (hit.closest('[data-handle]')?.getAttribute('data-handle') ?? 'move') as Handle;
    if (mark && selectable) {
      props.onSelect(mark.annotation.id);
      if (mark.status !== 'exact' || props.canReshape?.(mark.annotation) === false || !isMark(mark.annotation.anchor.target)) return;
    } else if (tool === null) { props.onClearSelection?.(); return; }
    event.currentTarget.setPointerCapture?.(event.pointerId);
    gesture.current = {
      id: event.pointerId, start, tool, points: [start],
      ...(mark && selectable ? { edit: { original: mark.annotation, handle } } : {}),
      ...(mark && tool === 'eraser' ? { erase: mark.annotation } : {}),
    };
    setPreview(gesture.current);
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId || !capturing || current.tool !== tool) return;
    gesture.current = extend(current, sourcePoint(event), frame.zoom);
    setPreview(gesture.current);
  };
  const onPointerUp = (event: ReactPointerEvent<SVGSVGElement>) => {
    const current = gesture.current;
    if (!current || current.id !== event.pointerId) return;
    reset();
    if (!capturing || current.tool !== tool) return;
    const end = sourcePoint(event);
    const next = extend(current, end, frame.zoom);
    if (next.edit) {
      const target = editTarget(next, bounds);
      if (target && target !== next.edit.original.anchor.target) onReshape?.(next.edit.original, target);
    } else if (tool === 'eraser') props.onErase(end, ERASER_RADIUS_PX / frame.zoom, next.erase);
    else if (tool) props.onDraw(tool, next.points);
  };
  const cancel = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (gesture.current?.id === event.pointerId) reset();
  };
  const toOverlay = (p: Point) => sourceToOverlayPoint(p, frame);
  const polyline = (points: readonly Point[]) => points.map(toOverlay).map((p) => `${p.x},${p.y}`).join(' ');
  const edit = preview && editTarget(preview, bounds);
  const stroke = preview && !preview.edit && preview.tool === tool ? preview.points : null;
  const area = stroke && stroke.length > 1 && (tool === 'box' || tool === 'comment')
    ? rectFromPoints(toOverlay(stroke[0]!), toOverlay(stroke.at(-1)!)) : null;
  const cursor = props.cursor && toOverlay(props.cursor);

  return <svg role="img" aria-label="Annotations overlay" data-testid="annotation-overlay" viewBox={`0 0 ${width} ${height}`}
    preserveAspectRatio="none" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', userSelect: 'none',
      pointerEvents: capturing ? 'auto' : 'none', touchAction: capturing ? 'none' : 'auto', cursor: capturing && tool ? 'crosshair' : 'default' }}
    onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}
    onPointerCancel={cancel} onLostPointerCapture={cancel}>
    <defs>
      <marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill={MARK} />
      </marker>
    </defs>
    {props.resolved.map((item) => {
      if (item.status === 'other-version') return null;
      const { annotation, status, rects, points } = edit && preview?.edit?.original === item.annotation
        ? resolveForDisplay({ ...item.annotation, anchor: { ...item.annotation.anchor, target: edit } }, item.annotation.anchor) : item;
      const selected = props.selectedId === annotation.id;
      const weight = selected ? 3 : 2;
      const dash = dashFor(status);
      const origin = rects[0] ?? points[0];
      const move = selectable && props.canReshape?.(annotation) !== false && isMark(annotation.anchor.target) ? 'move' : undefined;
      return <g key={annotation.id} data-letter={annotation.letter} data-status={status}>
        {annotation.kind === 'label' ? null : rects.map((rect, i) => {
          const r = sourceToOverlayRect(rect, frame);
          return <rect key={i} x={r.x} y={r.y} width={r.width} height={r.height}
            fill={annotation.kind === 'cite' || selected ? MARK : 'none'} fillOpacity={0.12}
            stroke={MARK} strokeWidth={weight} strokeDasharray={dash} style={{ cursor: move }} />;
        })}
        {annotation.kind === 'box' && rects.map((rect, i) => {
          const r = sourceToOverlayRect(rect, frame);
          if (!r.width && !r.height) return null;
          if (!r.width || !r.height) return <line key={i} x1={r.x} x2={r.x + r.width} y1={r.y} y2={r.y + r.height}
            stroke={MARK} strokeWidth={weight} style={{ cursor: move }} />;
          return selectable && <rect key={i} {...r} fill="none" stroke="transparent" strokeWidth={12} style={{ cursor: move }} />;
        })}
        {points.length > 0 && <>
          {selectable && <polyline points={polyline(points)} fill="none" stroke="transparent" strokeWidth={12} style={{ cursor: move }} />}
          <polyline points={polyline(points)} fill="none" stroke={MARK} strokeWidth={weight} strokeDasharray={dash}
            strokeLinecap="round" strokeLinejoin="round" markerEnd={annotation.kind === 'arrow' ? `url(#${markerId})` : undefined} style={{ cursor: move }} />
        </>}
        {origin && <Badge anchor={toOverlay(origin)} mark={annotation} width={width} height={height}
          selected={selected} revisit={props.revisit.has(annotation.id)} />}
        {selected && move && status === 'exact' && handlesFor(annotation).map(({ handle, point }) => {
          const p = toOverlay(point);
          return <g key={handle} data-handle={handle} style={{ cursor: handle === 'tail' || handle === 'head' ? 'crosshair' : handle + '-resize' }}>
            <circle cx={p.x} cy={p.y} r={8} fill="transparent" />
            <circle cx={p.x} cy={p.y} r={4} fill={PAPER} stroke={MARK} strokeWidth={2} />
          </g>;
        })}
      </g>;
    })}
    {area ? <rect {...area} fill={MARK} fillOpacity={0.1} stroke={MARK} strokeWidth={2} strokeDasharray="4 3" />
      : stroke && <polyline points={polyline(stroke)} fill="none" stroke={MARK} strokeWidth={2}
        markerEnd={tool === 'arrow' ? `url(#${markerId})` : undefined} strokeDasharray={tool === 'ink' ? undefined : '4 3'} />}
    {cursor && <g transform={`translate(${cursor.x},${cursor.y})`} pointerEvents="none">
      <circle r={8} stroke={PAPER} strokeWidth={4} fill="none" />
      <path d="M-12 0h24M0 -12v24" stroke={MARK} strokeWidth={2} />
    </g>}
  </svg>;
}
