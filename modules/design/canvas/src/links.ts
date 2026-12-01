/**
 * Links drawn between placed items: where one screen leads to another. They are derived from a source the canvas does
 * not own (a saved flow), never stored in the arrangement, and a link is drawn only when both ends are placed on the
 * board. Nothing here changes the arrangement; a link has no position of its own and follows its two frames.
 */
import type { CanvasArrangement, Placement, Point, Rect } from './contract.ts';

/** One end of a link: the exact revision a placement pins. A link never binds to "the latest". */
export interface LinkEnd {
  readonly providerId: string;
  readonly revision: string;
}

export interface CanvasLink {
  readonly id: string;
  readonly from: LinkEnd;
  readonly to: LinkEnd;
  /** What the link is called where it is drawn and in the inspector. */
  readonly label: string;
  /** `forward` moves on to a later step; `loop` returns to the same or an earlier one and is drawn dashed. */
  readonly kind: 'forward' | 'loop';
  /** Where the link comes from, for example the saved flow's title. */
  readonly group?: string;
  /** Position along the primary path, shown as a number on forward links. */
  readonly step?: number;
  /** Opens the link's own editor elsewhere (for example the flow). Absent when there is none. */
  readonly open?: () => void;
}

export interface ResolvedLink {
  readonly link: CanvasLink;
  readonly from: Placement;
  readonly to: Placement;
  /** SVG path in world units, from the edge of one frame to the edge of the other. */
  readonly path: string;
  readonly start: Point;
  readonly end: Point;
  /** Where the label sits. */
  readonly mid: Point;
  /** Direction of travel at `end`, in degrees, for the arrowhead. */
  readonly angle: number;
}

const matches = (placement: Placement, end: LinkEnd): boolean => placement.ref.providerId === end.providerId && placement.ref.revision === end.revision;

const middleX = (frame: Rect) => frame.x + frame.width / 2;
const middleY = (frame: Rect) => frame.y + frame.height / 2;

/** Leaves from the side of `a` that faces `b` and arrives at the facing side of `b`, curving gently between them. */
export function connect(a: Rect, b: Rect): Pick<ResolvedLink, 'path' | 'start' | 'end' | 'mid' | 'angle'> {
  const dx = middleX(b) - middleX(a);
  const dy = middleY(b) - middleY(a);
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const sign = (horizontal ? dx : dy) >= 0 ? 1 : -1;
  const start: Point = horizontal ? { x: sign > 0 ? a.x + a.width : a.x, y: middleY(a) } : { x: middleX(a), y: sign > 0 ? a.y + a.height : a.y };
  const end: Point = horizontal ? { x: sign > 0 ? b.x : b.x + b.width, y: middleY(b) } : { x: middleX(b), y: sign > 0 ? b.y : b.y + b.height };
  const reach = Math.max(40, Math.abs(horizontal ? end.x - start.x : end.y - start.y) / 2);
  const c1: Point = horizontal ? { x: start.x + sign * reach, y: start.y } : { x: start.x, y: start.y + sign * reach };
  const c2: Point = horizontal ? { x: end.x - sign * reach, y: end.y } : { x: end.x, y: end.y - sign * reach };
  const round = (value: number) => Math.round(value * 100) / 100;
  const path = `M ${round(start.x)} ${round(start.y)} C ${round(c1.x)} ${round(c1.y)} ${round(c2.x)} ${round(c2.y)} ${round(end.x)} ${round(end.y)}`;
  return {
    path, start, end,
    // The curve's midpoint (t = 0.5).
    mid: { x: (start.x + 3 * c1.x + 3 * c2.x + end.x) / 8, y: (start.y + 3 * c1.y + 3 * c2.y + end.y) / 8 },
    angle: (Math.atan2(end.y - c2.y, end.x - c2.x) * 180) / Math.PI,
  };
}

/**
 * The links whose two ends are both placed and visible, drawn between the first matching placement for each end. A link
 * to something that is not on the board is left out here (it still exists in its source), and a placement is never linked to itself.
 */
export function resolveLinks(arrangement: Pick<CanvasArrangement, 'items'>, links: readonly CanvasLink[]): readonly ResolvedLink[] {
  const visible = arrangement.items.filter((item) => !item.hidden);
  const out: ResolvedLink[] = [];
  for (const link of links) {
    const from = visible.find((item) => matches(item, link.from));
    const to = visible.find((item) => matches(item, link.to));
    if (from === undefined || to === undefined || from.id === to.id) continue;
    out.push({ link, from, to, ...connect(from.frame, to.frame) });
  }
  return out;
}

/** The links a placement is an end of, split by direction. */
export function linksAt(resolved: readonly ResolvedLink[], id: string): { readonly out: readonly ResolvedLink[]; readonly in: readonly ResolvedLink[] } {
  return { out: resolved.filter((item) => item.from.id === id), in: resolved.filter((item) => item.to.id === id) };
}
