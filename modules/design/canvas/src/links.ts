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
  /** World units the label may take along the link before it would sit over a frame. */
  readonly room: number;
}

/** Links between the same two frames run side by side this far apart (world units), so their labels do not stack. */
export const LANE_GAP = 44;

const matches = (placement: Placement, end: LinkEnd): boolean => placement.ref.providerId === end.providerId && placement.ref.revision === end.revision;

const middleX = (frame: Rect) => frame.x + frame.width / 2;
const middleY = (frame: Rect) => frame.y + frame.height / 2;

/**
 * Leaves from the side of `a` that faces `b` and arrives at the facing side of `b`, curving gently between them.
 * `lane` moves the whole link sideways, in world units, to make room for another link between the same frames.
 */
export function connect(a: Rect, b: Rect, lane = 0): Pick<ResolvedLink, 'path' | 'start' | 'end' | 'mid' | 'angle' | 'room'> {
  const dx = middleX(b) - middleX(a);
  const dy = middleY(b) - middleY(a);
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const sign = (horizontal ? dx : dy) >= 0 ? 1 : -1;
  const start: Point = horizontal ? { x: sign > 0 ? a.x + a.width : a.x, y: middleY(a) + lane } : { x: middleX(a) + lane, y: sign > 0 ? a.y + a.height : a.y };
  const end: Point = horizontal ? { x: sign > 0 ? b.x : b.x + b.width, y: middleY(b) + lane } : { x: middleX(b) + lane, y: sign > 0 ? b.y : b.y + b.height };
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
    room: Math.max(0, horizontal ? Math.abs(end.x - start.x) - 12 : Math.max(a.width, b.width)),
  };
}

/**
 * The links whose two ends are both placed and visible, drawn between the first matching placement for each end. A link
 * to something that is not on the board is left out here (it still exists in its source), and a placement is never linked to itself.
 */
export function resolveLinks(arrangement: Pick<CanvasArrangement, 'items'>, links: readonly CanvasLink[]): readonly ResolvedLink[] {
  const visible = arrangement.items.filter((item) => !item.hidden);
  const ends: { readonly link: CanvasLink; readonly from: Placement; readonly to: Placement }[] = [];
  for (const link of links) {
    const from = visible.find((item) => matches(item, link.from));
    const to = visible.find((item) => matches(item, link.to));
    if (from === undefined || to === undefined || from.id === to.id) continue;
    ends.push({ link, from, to });
  }
  // Links between the same two frames, in either direction, are spread into lanes, in the order they were given.
  const pairKey = (item: { readonly from: Placement; readonly to: Placement }) => [item.from.id, item.to.id].sort().join('\u0000');
  const sharing = new Map<string, number>();
  for (const item of ends) sharing.set(pairKey(item), (sharing.get(pairKey(item)) ?? 0) + 1);
  const seen = new Map<string, number>();
  return ends.map((item) => {
    const key = pairKey(item);
    const count = sharing.get(key) ?? 1;
    const index = seen.get(key) ?? 0;
    seen.set(key, index + 1);
    // Lanes are offsets on the board's own axes, so a link there and a link back keep to their own side.
    return { ...item, ...connect(item.from.frame, item.to.frame, (index - (count - 1) / 2) * LANE_GAP) };
  });
}

/** The links a placement is an end of, split by direction. */
export function linksAt(resolved: readonly ResolvedLink[], id: string): { readonly out: readonly ResolvedLink[]; readonly in: readonly ResolvedLink[] } {
  return { out: resolved.filter((item) => item.from.id === id), in: resolved.filter((item) => item.to.id === id) };
}
