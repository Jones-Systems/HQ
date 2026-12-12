import type { AnchorTarget, AnnotationRef, InkTarget, Point, Rect, RegionTarget, SourceFrame } from './contract.ts';
import { targetBounds } from './geometry.ts';

export type MarkTarget = RegionTarget | InkTarget;
export type Handle = 'move' | 'nw' | 'ne' | 'sw' | 'se' | 'tail' | 'head';

/** Scroll locates the viewport inside the document. It does not change the captured bytes. */
export function sameCapture(a: SourceFrame, b: SourceFrame): boolean {
  return a.versionId === b.versionId && a.captureDigest === b.captureDigest && a.route === b.route && a.state === b.state
    && a.viewport.w === b.viewport.w && a.viewport.h === b.viewport.h && a.viewport.dpr === b.viewport.dpr;
}

export function isMark(target: AnchorTarget): target is MarkTarget {
  return target.kind === 'region' || target.kind === 'ink';
}

/** A point comment is a zero-extent box in the v1 anchor and request contracts. */
export function isPin(mark: AnnotationRef): boolean {
  const { target } = mark.anchor;
  return mark.kind === 'box' && target.kind === 'region' && target.rect.width === 0 && target.rect.height === 0;
}

export function markName(mark: AnnotationRef): string {
  switch (mark.kind) {
    case 'pick': return 'Element';
    case 'cite': return 'Quote';
    case 'box': return isPin(mark) ? 'Comment' : 'Region';
    case 'ink': return 'Ink';
    case 'label': return 'Label';
    case 'arrow': return 'Arrow';
  }
}

export const clamp = (n: number, low: number, high: number) => Math.max(low, Math.min(n, high));

export function within(point: Point, bounds: Rect): Point {
  return {
    x: clamp(point.x, bounds.x, bounds.x + bounds.width),
    y: clamp(point.y, bounds.y, bounds.y + bounds.height),
  };
}

/** Keep the shape intact when a drag crosses the edge. Only the touched arrow end can change direction. */
export function changeMark(target: MarkTarget, handle: Handle, delta: Point, bounds: Rect): MarkTarget {
  const box = targetBounds(target);
  if (!box || (delta.x === 0 && delta.y === 0)) return target;
  if (handle === 'move') {
    const dx = clamp(delta.x, Math.min(0, bounds.x - box.x), Math.max(0, bounds.x + bounds.width - box.x - box.width));
    const dy = clamp(delta.y, Math.min(0, bounds.y - box.y), Math.max(0, bounds.y + bounds.height - box.y - box.height));
    if (dx === 0 && dy === 0) return target;
    const move = (p: Point) => ({ x: p.x + dx, y: p.y + dy });
    return target.kind === 'region' ? { kind: 'region', rect: { ...target.rect, ...move(box) } }
      : { kind: 'ink', points: target.points.map(move) };
  }
  if (handle === 'head' || handle === 'tail') {
    if (target.kind !== 'ink' || target.points.length !== 2) return target;
    const index = handle === 'tail' ? 0 : 1;
    const end = target.points[index]!;
    const other = target.points[1 - index]!;
    const next = within({ x: end.x + delta.x, y: end.y + delta.y }, bounds);
    if ((next.x === other.x && next.y === other.y) || (next.x === end.x && next.y === end.y)) return target;
    return { kind: 'ink', points: index === 0 ? [next, other] : [other, next] };
  }
  const west = handle === 'nw' || handle === 'sw';
  const north = handle === 'nw' || handle === 'ne';
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  const x = west && delta.x ? clamp(box.x + delta.x, bounds.x, right - 1) : box.x;
  const y = north && delta.y ? clamp(box.y + delta.y, bounds.y, bottom - 1) : box.y;
  const width = !delta.x ? box.width : west ? right - x : Math.min(bounds.x + bounds.width - x, Math.max(1, box.width + delta.x));
  const height = !delta.y ? box.height : north ? bottom - y : Math.min(bounds.y + bounds.height - y, Math.max(1, box.height + delta.y));
  if (target.kind === 'region') return { kind: 'region', rect: { x, y, width, height } };
  return { kind: 'ink', points: target.points.map((p) => ({
    x: !delta.x || !box.width ? p.x : x + (p.x - box.x) * width / box.width,
    y: !delta.y || !box.height ? p.y : y + (p.y - box.y) * height / box.height,
  })) };
}

export function handlesFor(mark: AnnotationRef): readonly { handle: Handle; point: Point }[] {
  const { target } = mark.anchor;
  if (!isMark(target) || mark.kind === 'label' || isPin(mark)) return [];
  if (mark.kind === 'arrow' && target.kind === 'ink') {
    return [{ handle: 'tail', point: target.points[0]! }, { handle: 'head', point: target.points[1]! }];
  }
  const box = targetBounds(target);
  if (!box) return [];
  const { x, y, width, height } = box;
  return [
    { handle: 'nw', point: { x, y } }, { handle: 'ne', point: { x: x + width, y } },
    { handle: 'sw', point: { x, y: y + height } }, { handle: 'se', point: { x: x + width, y: y + height } },
  ];
}
