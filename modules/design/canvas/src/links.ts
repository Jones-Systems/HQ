/**
 * Saved flows point to exact revisions. Board-only links point to placements, so two copies of the same
 * screen can lead to different places. Both kinds follow the frames and hide when either end is missing.
 */
import type { BoardConnection, CanvasArrangement, Placement, Point, Rect } from './contract.ts';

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
  /** The saved flow's id, so focusing a flow can tell its links from the rest. */
  readonly flow?: string;
  /** Position along the primary path, shown as a number on forward links. */
  readonly step?: number;
  /** Opens the link's own editor elsewhere (for example the flow). Absent when there is none. */
  readonly open?: () => void;
}

export interface ResolvedLink {
  readonly link: CanvasLink;
  readonly connection?: BoardConnection;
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

const endKey = (end: LinkEnd): string => JSON.stringify([end.providerId, end.revision]);

function byEnd(items: readonly Placement[]) {
  const map = new Map<string, Placement[]>();
  for (const item of items) {
    if (item.hidden) continue;
    const key = endKey(item.ref);
    const entries = map.get(key);
    if (entries) entries.push(item);
    else map.set(key, [item]);
  }
  return (end: LinkEnd): readonly Placement[] => map.get(endKey(end)) ?? [];
}

export const connectionId = (connection: Pick<BoardConnection, 'from' | 'to'>): string => `@board/${connection.from}/${connection.to}`;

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
export function resolveLinks(arrangement: Pick<CanvasArrangement, 'items' | 'connections'>, links: readonly CanvasLink[]): readonly ResolvedLink[] {
  if (!links.length && !arrangement.connections?.length) return [];
  const visible = byEnd(arrangement.items);
  const ends: Pick<ResolvedLink, 'link' | 'from' | 'to' | 'connection'>[] = [];
  for (const link of links) {
    const from = visible(link.from)[0];
    const to = visible(link.to)[0];
    if (from === undefined || to === undefined || from.id === to.id) continue;
    ends.push({ link, from, to });
  }
  if (arrangement.connections?.length) {
    const placed = new Map(arrangement.items.map((item) => [item.id, item]));
    for (const connection of arrangement.connections) {
      const from = placed.get(connection.from);
      const to = placed.get(connection.to);
      if (!from || !to || from.hidden || to.hidden) continue;
      const link: CanvasLink = { id: connectionId(connection), label: connection.label, from: from.ref, to: to.ref, kind: 'forward', group: 'Board only' };
      ends.push({ link, from, to, connection });
    }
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

// ---------- Beads and stubs: what a flow says about a card, drawn on the card and never stored ----------

/** A saved flow's step number for the version a placement pins. */
export interface CanvasBead {
  readonly end: LinkEnd;
  /** The flow's title. */
  readonly group: string;
  /** Position in the flow's saved screen order, counted from 1. */
  readonly step: number;
  readonly total: number;
}

/** A link that does not lead to another placed card: back, out of the flow, or to a screen that does not exist. */
export interface CanvasStub {
  readonly id: string;
  readonly from: LinkEnd;
  readonly kind: 'back' | 'exit' | 'broken';
  /** The pill's words, for example "↶ Back" or "Leaves the flow · shop.example". */
  readonly label: string;
  /** The hotspot's own label, for the tooltip. */
  readonly detail?: string;
  readonly group?: string;
  /** The saved flow's id and the hotspot this stub stands for, so a broken one can be given a new target. */
  readonly flow?: string;
  readonly hotspot?: string;
  /** What pressing the pill does, for its tooltip; "Open the flow" when not given. */
  readonly action?: string;
  readonly open?: () => void;
}

/** `unplaced` is a forward link whose target is a screen that is not on this board. */
export type StubKind = CanvasStub['kind'] | 'unplaced';

export interface ResolvedBead {
  readonly placement: Placement;
  /** Every flow the card is in, in flow order. */
  readonly beads: readonly CanvasBead[];
  /** The ones drawn: at most `MAX_BEADS`. */
  readonly shown: readonly CanvasBead[];
  /** How many more there are, shown as "+N". */
  readonly more: number;
}

export interface ResolvedStub {
  readonly id: string;
  readonly kind: StubKind;
  readonly label: string;
  readonly detail?: string;
  readonly group?: string;
  readonly flow?: string;
  readonly hotspot?: string;
  /** What pressing the pill does, for its tooltip; "Open the flow" when not given. */
  readonly action?: string;
  readonly open?: () => void;
  readonly at: Placement;
  readonly start: Point;
  readonly end: Point;
}

export const MAX_BEADS = 3;
/** A stub is this long from the card's edge, in world units. */
export const STUB_LENGTH = 40;
/** Stubs on one card are stacked down its right edge, this far apart, starting this far from the top. */
export const STUB_SPACING = 30;
export const STUB_INSET = 22;

/** The beads of each visible placement that pins a version a flow has a step for. Cards no flow mentions are left out. */
export function resolveBeads(arrangement: Pick<CanvasArrangement, 'items'>, beads: readonly CanvasBead[]): readonly ResolvedBead[] {
  if (!beads.length) return [];
  const groups = new Map<string, CanvasBead[]>();
  for (const bead of beads) {
    const key = endKey(bead.end);
    const group = groups.get(key);
    if (group) group.push(bead);
    else groups.set(key, [bead]);
  }
  const out: ResolvedBead[] = [];
  for (const placement of arrangement.items) {
    if (placement.hidden) continue;
    const mine = groups.get(endKey(placement.ref)) ?? [];
    if (mine.length === 0) continue;
    out.push({ placement, beads: mine, shown: mine.slice(0, MAX_BEADS), more: Math.max(0, mine.length - MAX_BEADS) });
  }
  return out;
}

/**
 * Stubs on the visible placement each one leaves from, stacked down the card's right edge in the order given. Forward
 * links whose target is not placed become `unplaced` stubs, so a card never ends in silence. A link with no placed
 * source draws nothing.
 */
export function resolveStubs(arrangement: Pick<CanvasArrangement, 'items'>, stubs: readonly CanvasStub[], links: readonly CanvasLink[]): readonly ResolvedStub[] {
  if (!stubs.length && !links.length) return [];
  const visible = byEnd(arrangement.items);
  const wanted: Omit<ResolvedStub, 'start' | 'end'>[] = [];
  for (const stub of stubs) {
    const at = visible(stub.from)[0];
    if (at === undefined) continue;
    wanted.push({ id: stub.id, kind: stub.kind, label: stub.label, at, ...(stub.detail ? { detail: stub.detail } : {}), ...(stub.group ? { group: stub.group } : {}), ...(stub.flow ? { flow: stub.flow } : {}), ...(stub.hotspot ? { hotspot: stub.hotspot } : {}), ...(stub.action ? { action: stub.action } : {}), ...(stub.open ? { open: stub.open } : {}) });
  }
  for (const link of links) {
    const at = visible(link.from)[0];
    if (at === undefined || visible(link.to).length > 0) continue;
    wanted.push({ id: `${link.id}:unplaced`, kind: 'unplaced', label: `${link.label} · not on board`, detail: link.label, at, ...(link.group ? { group: link.group } : {}), ...(link.open ? { open: link.open } : {}) });
  }
  const used = new Map<string, number>();
  return wanted.map((stub) => {
    const index = used.get(stub.at.id) ?? 0;
    used.set(stub.at.id, index + 1);
    const { frame } = stub.at;
    const y = Math.min(frame.y + frame.height - 12, frame.y + STUB_INSET + index * STUB_SPACING);
    return { ...stub, start: { x: frame.x + frame.width, y }, end: { x: frame.x + frame.width + STUB_LENGTH, y } };
  });
}

// ---------- Flow chips and focus: which cards belong to a saved flow, for the toolbar and for dimming the rest ----------

/** One saved flow, as the board's toolbar shows it. Derived from the flow and never stored. */
export interface CanvasFlowChip {
  readonly id: string;
  readonly title: string;
  /** The version each of the flow's screens pins, in the flow's saved order. */
  readonly screens: readonly LinkEnd[];
  /** How many of its links are broken, so the chip can say so with a number and a mark. */
  readonly issues: number;
  /** Opens the flow in Flows; absent when there is nowhere to open it. */
  readonly open?: () => void;
}

export interface FlowChipState {
  readonly chip: CanvasFlowChip;
  /** Screens of the flow that have a visible card on this board. */
  readonly placed: number;
  readonly total: number;
  /** The ids of the cards that are in the flow. */
  readonly cards: readonly string[];
}

/** For each flow, how many of its screens are on the board and which cards they are. */
export function flowChipStates(arrangement: Pick<CanvasArrangement, 'items'>, chips: readonly CanvasFlowChip[]): readonly FlowChipState[] {
  if (!chips.length) return [];
  const visible = byEnd(arrangement.items);
  return chips.map((chip) => {
    const cards = new Set<string>();
    let placed = 0;
    for (const end of chip.screens) {
      const found = visible(end);
      if (found.length > 0) placed += 1;
      for (const item of found) cards.add(item.id);
    }
    return { chip, placed, total: chip.screens.length, cards: [...cards] };
  });
}
