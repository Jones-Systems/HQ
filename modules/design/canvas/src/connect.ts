/**
 * Pure helpers for linking two cards from the board: which cards are valid targets and in what order the keyboard steps
 * through them, which card is under the pointer, and where the rubber band leaves the source. Nothing here writes
 * anything; what a link does is decided by whoever hands the board a `ConnectPort`.
 */
import type { NodeId, Placement, Point, Rect } from './contract.ts';
import type { CanvasBead } from './links.ts';

/** Older hosts supply numbered beads only. Unvisited screens have no visible step number. */
export interface NavigationBead extends CanvasBead {
  readonly flow?: string;
  readonly screen?: string;
  readonly visit?: 'start' | 'reached' | 'unvisited';
}

/** The places a link could be pointed at: the flow's own screens, back, or out of the flow. */
export interface RetargetChoices {
  /** The link's own label, for the question "Where should 'Promo' go?". */
  readonly label: string;
  readonly flowTitle: string;
  readonly revision?: number;
  readonly screens: readonly { readonly id: string; readonly title: string; readonly detail: string; readonly current: boolean }[];
}

export type RetargetChoice =
  | { readonly kind: 'screen'; readonly screenId: string }
  | { readonly kind: 'back' }
  | { readonly kind: 'external'; readonly url: string };

export interface ConnectPort {
  /** Whether this card can start or end a link: a screen with a capture. References and components can't. */
  readonly canConnect: (placement: Placement) => boolean;
  /** Writes the link. Resolves with what happened; a refusal or a choice is a result, not an error. */
  readonly link: (from: Placement, to: Placement, flowId?: string, rect?: Rect) => Promise<ConnectResult>;
  /** When provided, the board always previews the exact source version before asking the host to write. */
  readonly prepare?: (from: Placement, to: Placement, flowId?: string, linkId?: string) => Promise<ConnectPreparation>;
  /** Pointing an existing link somewhere else (fixing a broken one). Absent when the host can't. */
  readonly retarget?: {
    readonly options: (flowId: string, hotspotId: string) => Promise<RetargetChoices | null>;
    readonly apply: (flowId: string, hotspotId: string, choice: RetargetChoice, revision?: number) => Promise<ConnectResult>;
  };
}

export type ConnectResult =
  | { readonly status: 'linked'; readonly flowTitle: string; readonly summary: string; readonly spoken: string; /** The toast's words, when they are not "Linked A → B in Flow". */ readonly message?: string; readonly undo: () => Promise<import('./action-log.ts').ActionResult>; readonly redo: () => Promise<import('./action-log.ts').ActionResult> }
  | { readonly status: 'choose-flow'; readonly flows: readonly { readonly id: string; readonly title: string }[] }
  | { readonly status: 'not-in-a-flow'; readonly message: string }
  | { readonly status: 'refused' | 'changed' | 'failed' | 'uncertain'; readonly message: string };

export type ConnectOutcome = Exclude<ConnectResult, { status: 'choose-flow' | 'not-in-a-flow' }>;
export type ConnectPreparation = Exclude<ConnectResult, { status: 'linked' }> | { readonly status: 'place-hotspot'; readonly draft: HotspotDraft };

/** Source CSS pixels. The host owns the flow snapshot, drawing rules and revision-checked write. */
export interface HotspotDraft {
  readonly sourceVersion: string;
  readonly sourceTitle: string;
  readonly targetTitle: string;
  readonly flowTitle: string;
  readonly label: string;
  readonly editing: boolean;
  readonly viewport: { readonly w: number; readonly h: number };
  readonly initial: Rect;
  readonly areas: readonly { readonly rect: Rect; readonly label: string }[];
  /** Points are fractions of the fitted source image, independent of board zoom and display scale. */
  readonly draw: (from: Point, to: Point) => Rect | null;
  readonly problem: (rect: Rect) => string | null;
  readonly save: (rect: Rect) => Promise<ConnectOutcome>;
}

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
