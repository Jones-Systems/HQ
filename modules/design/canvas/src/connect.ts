/**
 * Pure helpers for linking two cards from the board: which cards are valid targets and in what order the keyboard steps
 * through them, which card is under the pointer, and where the rubber band leaves the source. Nothing here writes
 * anything; what a link does is decided by whoever hands the board a `ConnectPort`.
 */
import type { NodeId, Placement, Point, Rect } from './contract.ts';

/** What the host gives the board so a drag or a key press can write a link. The board stores nothing itself. */
export interface ConnectPort {
  /** Whether this card can start or end a link: a screen with a capture. References and components can't. */
  readonly canConnect: (placement: Placement) => boolean;
  /** Writes the link. Resolves with what happened; a refusal or a choice is a result, not an error. */
  readonly link: (from: Placement, to: Placement, flowId?: string) => Promise<ConnectResult>;
}

export type ConnectResult =
  | { readonly status: 'linked'; readonly flowTitle: string; readonly summary: string; readonly spoken: string; readonly undo: () => Promise<import('./action-log.ts').ActionResult>; readonly redo: () => Promise<import('./action-log.ts').ActionResult> }
  | { readonly status: 'choose-flow'; readonly flows: readonly { readonly id: string; readonly title: string }[] }
  | { readonly status: 'not-in-a-flow'; readonly message: string }
  | { readonly status: 'refused' | 'changed' | 'failed'; readonly message: string };

const centre = (frame: Rect): Point => ({ x: frame.x + frame.width / 2, y: frame.y + frame.height / 2 });

/** The ids of `candidates` other than `from`, nearest centre first, ties by reading order then id so the order is stable. */
export function orderTargets(from: Placement, candidates: readonly Placement[]): readonly NodeId[] {
  const origin = centre(from.frame);
  return candidates
    .filter((item) => item.id !== from.id)
    .map((item) => ({ id: item.id as NodeId, frame: item.frame, distance: Math.hypot(centre(item.frame).x - origin.x, centre(item.frame).y - origin.y) }))
    .sort((a, b) => a.distance - b.distance || a.frame.y - b.frame.y || a.frame.x - b.frame.x || a.id.localeCompare(b.id))
    .map((item) => item.id);
}

/** The next target in `order` after `current` (the first when there is none yet), wrapping round at either end. */
export function stepTarget(order: readonly NodeId[], current: NodeId | null, direction: 1 | -1): NodeId | null {
  if (order.length === 0) return null;
  const at = current === null ? -1 : order.indexOf(current);
  if (at === -1) return direction === 1 ? order[0]! : order[order.length - 1]!;
  return order[(at + direction + order.length) % order.length]!;
}

/** The topmost of `items` (later is above) whose frame holds `point`, or null. Hidden items are not hit. */
export function itemAt(items: readonly Placement[], point: Point): Placement | null {
  for (let at = items.length - 1; at >= 0; at -= 1) {
    const item = items[at]!;
    if (item.hidden) continue;
    const { x, y, width, height } = item.frame;
    if (point.x >= x && point.x <= x + width && point.y >= y && point.y <= y + height) return item;
  }
  return null;
}

/** The point on the edge of `frame` that faces `toward`, at the middle of that side. */
export function edgeAnchor(frame: Rect, toward: Point): Point {
  const middle = centre(frame);
  const dx = toward.x - middle.x, dy = toward.y - middle.y;
  if (Math.abs(dx) * frame.height >= Math.abs(dy) * frame.width) return { x: dx >= 0 ? frame.x + frame.width : frame.x, y: middle.y };
  return { x: middle.x, y: dy >= 0 ? frame.y + frame.height : frame.y };
}

/** What the surface needs to draw and drive a link in progress. Built by the workspace; the surface only forwards events. */
export interface ConnectView {
  /** The connect tool is on: dragging from a connectable card starts a link instead of moving it. */
  readonly armed: boolean;
  /** The card a link is being made from, while one is. */
  readonly from: NodeId | null;
  /** The card the link would land on right now. */
  readonly target: NodeId | null;
  /** Where the pointer is, in world units, during a pointer drag. */
  readonly pointer: Point | null;
  /** Every card that is a valid target, so each shows a halo. */
  readonly valid: readonly NodeId[];
  /** True when the key was used. Runs before the surface's own keys. */
  readonly onKey: (event: { readonly key: string; readonly shiftKey: boolean; readonly altKey: boolean; readonly ctrlKey: boolean; readonly metaKey: boolean }) => boolean;
  /** True when pressing this card starts a link, so the surface must not select or drag it. */
  readonly onPointerStart: (id: NodeId, altKey: boolean) => boolean;
  readonly onPointerMove: (world: Point) => void;
  readonly onPointerEnd: (world: Point) => void;
  readonly onCancel: () => void;
}
