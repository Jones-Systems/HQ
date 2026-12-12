import type { CanvasArrangement, NodeId, Point, Rect } from './contract.ts';
import { MIN_NODE_SIZE, movableIds, selectionBounds } from './arrangement.ts';
import { translateRect } from './geometry.ts';

/** A visible alignment guide, in world units. `axis: 'x'` is a vertical line at x = `at`. */
export interface SnapGuide { readonly axis: 'x' | 'y'; readonly at: number; readonly from: number; readonly to: number }
export interface SnapResult { readonly delta: Point; readonly guides: readonly SnapGuide[] }
export interface SnapOptions {
  /** Snap distance in screen pixels; converted to world units with `zoom`. */
  readonly thresholdPx?: number;
  readonly zoom: number;
  readonly disabled?: boolean;
}

type Axis = 'x' | 'y';
const lines = (rect: Rect, axis: Axis): readonly number[] => axis === 'x'
  ? [rect.x, rect.x + rect.width / 2, rect.x + rect.width]
  : [rect.y, rect.y + rect.height / 2, rect.y + rect.height];

function targetsFor(arrangement: CanvasArrangement, moving: ReadonlySet<string>): Rect[] {
  return [
    ...arrangement.artboards.filter((board) => !moving.has(board.id)).map((board) => board.frame),
    ...arrangement.items.filter((item) => !moving.has(item.id) && !item.hidden).map((item) => item.frame),
  ];
}

interface Match { readonly offset: number; readonly at: number | null }
const none: Match = { offset: 0, at: null };

function solve(arrangement: CanvasArrangement, targets: readonly Rect[], axis: Axis, edges: readonly number[], options: SnapOptions): Match {
  if (options.disabled || !edges.length) return none;
  const threshold = (options.thresholdPx ?? 6) / options.zoom;
  let best: Match | null = null;
  for (const target of targets) {
    for (const at of lines(target, axis)) {
      for (const edge of edges) {
        const offset = at - edge;
        if (Math.abs(offset) <= threshold && (!best || Math.abs(offset) < Math.abs(best.offset))) best = { offset, at };
      }
    }
  }
  if (best) return best;
  if (!arrangement.grid.snap) return none;
  const start = edges[0]!;
  return { offset: Math.round(start / arrangement.grid.size) * arrangement.grid.size - start, at: null };
}

function guidesFor(targets: readonly Rect[], frame: Rect, x: Match, y: Match): SnapGuide[] {
  const guides: SnapGuide[] = [];
  const span = (axis: Axis, at: number) => {
    const start = (rect: Rect) => axis === 'x' ? rect.y : rect.x;
    const end = (rect: Rect) => start(rect) + (axis === 'x' ? rect.height : rect.width);
    let from = start(frame);
    let to = end(frame);
    for (const target of targets) {
      if (!lines(target, axis).includes(at)) continue;
      from = Math.min(from, start(target));
      to = Math.max(to, end(target));
    }
    guides.push({ axis, at, from, to });
  };
  if (x.at !== null) span('x', x.at);
  if (y.at !== null) span('y', y.at);
  return guides;
}

/** Object edges and centers win over the grid. The grid aligns the moving bounds' top-left corner. */
export function snapMove(arrangement: CanvasArrangement, ids: readonly string[], delta: Point, options: SnapOptions): SnapResult {
  if (options.disabled) return { delta, guides: [] };
  const moving = movableIds(arrangement, ids);
  const bounds = selectionBounds(arrangement, [...moving]);
  if (!bounds) return { delta, guides: [] };
  const proposed = translateRect(bounds, delta.x, delta.y);
  const targets = targetsFor(arrangement, moving);
  const x = solve(arrangement, targets, 'x', lines(proposed, 'x'), options);
  const y = solve(arrangement, targets, 'y', lines(proposed, 'y'), options);
  const snapped = translateRect(proposed, x.offset, y.offset);
  return { delta: { x: delta.x + x.offset, y: delta.y + y.offset }, guides: guidesFor(targets, snapped, x, y) };
}

export const RESIZE_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
export type ResizeHandle = typeof RESIZE_HANDLES[number];

/** Drag only the active edges. The opposite edge stays put even at minimum size and fractional zoom. */
export function snapResize(arrangement: CanvasArrangement, id: NodeId, frame: Rect, handle: ResizeHandle, delta: Point,
  options: SnapOptions & { readonly proportional: boolean }): { readonly frame: Rect; readonly guides: readonly SnapGuide[] } {
  const sx = handle.includes('w') ? -1 : handle.includes('e') ? 1 : 0;
  const sy = handle.includes('n') ? -1 : handle.includes('s') ? 1 : 0;
  const targets = options.disabled ? [] : targetsFor(arrangement, new Set([id]));
  const edgeX = frame.x + (sx > 0 ? frame.width : 0) + delta.x;
  const edgeY = frame.y + (sy > 0 ? frame.height : 0) + delta.y;
  const x = solve(arrangement, targets, 'x', sx ? [edgeX] : [], options);
  const y = solve(arrangement, targets, 'y', sy ? [edgeY] : [], options);
  let width = Math.max(MIN_NODE_SIZE, frame.width + sx * (delta.x + x.offset));
  let height = Math.max(MIN_NODE_SIZE, frame.height + sy * (delta.y + y.offset));
  if (options.proportional && sx && sy) {
    const scaleX = width / frame.width;
    const scaleY = height / frame.height;
    const scale = Math.max(MIN_NODE_SIZE / frame.width, MIN_NODE_SIZE / frame.height,
      Math.abs(scaleX - 1) >= Math.abs(scaleY - 1) ? scaleX : scaleY);
    width = frame.width * scale;
    height = frame.height * scale;
  }
  const next = { x: frame.x + (sx < 0 ? frame.width - width : 0), y: frame.y + (sy < 0 ? frame.height - height : 0), width, height };
  const snappedX = next.x + (sx > 0 ? width : 0);
  const snappedY = next.y + (sy > 0 ? height : 0);
  return { frame: next, guides: guidesFor(targets, next, x.at === snappedX ? x : none, y.at === snappedY ? y : none) };
}
