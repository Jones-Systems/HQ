/**
 * Where a new item goes: the next free slot, never on top of something. Pure over an arrangement, a camera and the sizes
 * to place, so it is tested without a DOM and writes nothing.
 *
 * Order of preference, first that applies:
 * 1. inside the target artboard (the selected one, the one holding the selection, or the one most in view), scanning rows
 *    top to bottom and positions left to right, taking the first spot clear of every item by `PLACEMENT_GAP`;
 * 2. when that artboard is full, in a column `OVERFLOW_OFFSET` beside its right edge, top-aligned;
 * 3. with no target artboard, the first free spot in the visible area;
 * 4. when nothing in view is free, a column beside all the content.
 */
import { canvasItemId, type Artboard, type CanvasArrangement, type Camera, type CanvasItemDescriptor, type CanvasItemRef,
  type IdPort, type NodeId, type Point, type Rect, type Size } from './contract.ts';
import type { NewPlacement } from './arrangement.ts';
import { intersects, unionRects, visibleWorld } from './geometry.ts';

/** Clear space kept around a placed frame, in world units. */
export const PLACEMENT_GAP = 40;
/** Distance inside an artboard's edge where scanning starts. */
export const BOARD_INSET = 40;
/** Distance from the artboard (or the content) to a column of overflow placements. */
export const OVERFLOW_OFFSET = 80;
/** Scanning moves in these steps, so placements land on the grid. */
export const SCAN_STEP = 8;
/** An artboard counts as "the one in view" only when at least this share of it is visible. */
export const MIN_VISIBLE_SHARE = 0.3;

export type PlacementWhere = 'inside' | 'beside' | 'viewport' | 'beside-content';

export interface SlotPlan {
  /** One frame per requested size, in order. */
  readonly frames: readonly Rect[];
  readonly where: PlacementWhere;
  /** The artboard the items are inside, or beside when it was full. */
  readonly artboard: Pick<Artboard, 'id' | 'name'> | null;
}

const grow = (frame: Rect, by: number): Rect => ({ x: frame.x - by, y: frame.y - by, width: frame.width + by * 2, height: frame.height + by * 2 });
const area = (rect: Rect) => Math.max(0, rect.width) * Math.max(0, rect.height);
const overlap = (a: Rect, b: Rect): Rect | null => {
  const left = Math.max(a.x, b.x), top = Math.max(a.y, b.y);
  const right = Math.min(a.x + a.width, b.x + b.width), bottom = Math.min(a.y + a.height, b.y + b.height);
  return right > left && bottom > top ? { x: left, y: top, width: right - left, height: bottom - top } : null;
};
const within = (inner: Rect, outer: Rect) => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

/** Which artboard new items should go to, or null for none. */
export function targetArtboard(arrangement: CanvasArrangement, selection: readonly NodeId[], camera: Camera, viewport: Size): Artboard | null {
  const ids = new Set(selection);
  const selected = arrangement.artboards.find((board) => ids.has(board.id));
  if (selected !== undefined) return selected;
  for (const item of arrangement.items) {
    if (!ids.has(item.id)) continue;
    const holder = arrangement.artboards.find((board) => board.id === item.artboardId) ?? arrangement.artboards.find((board) => within(item.frame, board.frame));
    if (holder) return holder;
  }
  const seen = visibleWorld(camera, viewport);
  let best: Artboard | null = null;
  let bestArea = 0;
  for (const board of arrangement.artboards) {
    const shared = overlap(board.frame, seen);
    const visible = shared === null ? 0 : area(shared);
    if (visible > bestArea && visible >= area(board.frame) * MIN_VISIBLE_SHARE) { best = board; bestArea = visible; }
  }
  return best;
}

const nextSlot = (start: number, edge: number) => start + Math.max(1, Math.ceil((edge - start) / SCAN_STEP)) * SCAN_STEP;

/** Jump over occupied intervals, keeping the original left-to-right, top-to-bottom grid order. */
function scan(region: Rect, size: Size, taken: readonly Rect[]): Rect | null {
  const lastX = region.x + region.width - size.width;
  const lastY = region.y + region.height - size.height;
  if (lastX < region.x) return null;
  for (let y = region.y; y <= lastY;) {
    let nextY = Infinity;
    for (let x = region.x; x <= lastX;) {
      const candidate = { x, y, width: size.width, height: size.height };
      const padded = grow(candidate, PLACEMENT_GAP);
      const blocker = taken.find((other) => intersects(padded, other));
      if (!blocker) return candidate;
      nextY = Math.min(nextY, nextSlot(y, blocker.y + blocker.height + PLACEMENT_GAP));
      const nextX = nextSlot(x, blocker.x + blocker.width + PLACEMENT_GAP);
      if (nextX <= x) return null;
      x = nextX;
    }
    if (nextY <= y || !Number.isFinite(nextY)) return null;
    y = nextY;
  }
  return null;
}

/** Stacks `sizes` down a column starting at (x, top), moving each down past anything it would touch. */
function column(x: number, top: number, sizes: readonly Size[], taken: readonly Rect[]): Rect[] {
  const placed: Rect[] = [];
  const obstacles = [...taken].sort((a, b) => a.y - b.y);
  let y = top;
  for (const size of sizes) {
    let candidate: Rect = { x, y, width: size.width, height: size.height };
    for (const other of obstacles) {
      if (intersects(grow(candidate, PLACEMENT_GAP), other)) candidate = { ...candidate, y: nextSlot(candidate.y, other.y + other.height + PLACEMENT_GAP) };
    }
    placed.push(candidate);
    y = candidate.y + candidate.height + PLACEMENT_GAP;
  }
  return placed;
}

/**
 * Frames for `sizes` (one per new item, in order), none overlapping an existing item (hidden ones count, so showing one
 * later never collides) or each other. Sizes are used as given; scaling a large capture down is the caller's decision.
 */
export function planPlacement(arrangement: CanvasArrangement, selection: readonly NodeId[], camera: Camera, viewport: Size, sizes: readonly Size[]): SlotPlan {
  const items = arrangement.items.map((item) => item.frame);
  const board = targetArtboard(arrangement, selection, camera, viewport);
  const named = board === null ? null : { id: board.id, name: board.name };

  if (board !== null) {
    const region: Rect = { x: board.frame.x + BOARD_INSET, y: board.frame.y + BOARD_INSET, width: board.frame.width - BOARD_INSET * 2, height: board.frame.height - BOARD_INSET * 2 };
    const taken = [...items];
    const frames: Rect[] = [];
    for (const size of sizes) {
      const slot = scan(region, size, taken);
      if (slot === null) break;
      frames.push(slot);
      taken.push(slot);
    }
    if (frames.length === sizes.length) return { frames, where: 'inside', artboard: named };
    const x = board.frame.x + board.frame.width + OVERFLOW_OFFSET;
    return { frames: column(x, board.frame.y, sizes, items), where: 'beside', artboard: named };
  }

  const seen = visibleWorld(camera, viewport);
  const taken = [...items];
  const frames: Rect[] = [];
  for (const size of sizes) {
    const slot = scan(seen, size, taken);
    if (slot === null) break;
    frames.push(slot);
    taken.push(slot);
  }
  if (frames.length === sizes.length) return { frames, where: 'viewport', artboard: null };
  const bounds = unionRects([...items, ...arrangement.artboards.map((item) => item.frame)]);
  const x = bounds === null ? seen.x : bounds.x + bounds.width + OVERFLOW_OFFSET;
  const top = bounds === null ? seen.y : bounds.y;
  return { frames: column(x, top, sizes, items), where: 'beside-content', artboard: null };
}

/** A newly added item is scaled down to fit this box, keeping its shape, so a full-page capture does not fill the view. */
export const NEW_ITEM_BOX: Size = { width: 480, height: 360 };

/** Frame for a new item: its own size, or smaller to fit `NEW_ITEM_BOX`, centred on `center` and on whole units. */
export function placementFrame(size: Size, center: Point): Rect {
  const scale = Math.min(1, NEW_ITEM_BOX.width / Math.max(size.width, 1), NEW_ITEM_BOX.height / Math.max(size.height, 1));
  const width = Math.max(1, Math.round(size.width * scale));
  const height = Math.max(1, Math.round(size.height * scale));
  return { x: Math.round(center.x - width / 2), y: Math.round(center.y - height / 2), width, height };
}

/** How far each further item added or duplicated at the same spot is moved, so they read as separate frames, not one. */
export const PLACEMENT_STEP = 32;

/**
 * `frame`, moved down and right by `PLACEMENT_STEP` for each visible item already at that spot. A second item
 * added in the same view lands beside the first instead of exactly over it.
 */
export function offsetFrame(arrangement: CanvasArrangement, frame: Rect, step = PLACEMENT_STEP): Rect {
  const near = (candidate: Rect) => arrangement.items.some((item) => !item.hidden
    && Math.abs(item.frame.x - candidate.x) < step / 2 && Math.abs(item.frame.y - candidate.y) < step / 2);
  let next = frame;
  for (let tries = 0; tries < 200 && near(next); tries += 1) next = { ...next, x: next.x + step, y: next.y + step };
  return next;
}

export const refKey = (ref: CanvasItemRef): string => JSON.stringify([ref.providerId, ref.entityId, ref.revision]);

/** The project catalog lists versions in append order. Resolve the newest pin per view before excluding pins already on the board. */
export function versionChoices(arrangement: CanvasArrangement, descriptors: readonly CanvasItemDescriptor[]) {
  const placed = new Set(arrangement.items.map((item) => refKey(item.ref)));
  const latest = new Map<string, CanvasItemDescriptor>();
  const versions = new Map<string, CanvasItemDescriptor>();
  for (const entry of descriptors) {
    if (entry.kind !== 'view-version') continue;
    latest.set(JSON.stringify([entry.ref.providerId, entry.ref.entityId]), entry);
    versions.set(refKey(entry.ref), entry);
  }
  const missing = (entry: CanvasItemDescriptor) => !placed.has(refKey(entry.ref));
  return { latest: [...latest.values()].filter(missing), all: [...versions.values()].filter(missing) };
}

/** Find one free rectangle for a compact grid. Each cell uses the capture's own aspect ratio. */
export function planVersionGrid(arrangement: CanvasArrangement, selection: readonly NodeId[], camera: Camera, viewport: Size,
  descriptors: readonly CanvasItemDescriptor[], ids: IdPort): readonly NewPlacement[] {
  if (!descriptors.length) return [];
  const sizes = descriptors.map((entry) => placementFrame(entry.intrinsicSize, { x: 0, y: 0 }));
  const cell = sizes.reduce((max, size) => ({ width: Math.max(max.width, size.width), height: Math.max(max.height, size.height) }), { width: 1, height: 1 });
  const gap = PLACEMENT_GAP * 2;
  const aspect = (viewport.width / viewport.height) * ((cell.height + gap) / (cell.width + gap));
  const columns = Math.min(sizes.length, Math.max(1, Math.round(Math.sqrt(sizes.length * aspect))));
  const rows = Math.ceil(sizes.length / columns);
  const width = columns * (cell.width + gap) - gap;
  const height = rows * (cell.height + gap) - gap;
  const [slot] = planPlacement(arrangement, selection, camera, viewport, [{ width, height }]).frames;
  if (!slot) return [];
  return descriptors.map(({ ref }, index) => {
    const size = sizes[index]!;
    const x = slot.x + (index % columns) * (cell.width + gap) + Math.round((cell.width - size.width) / 2);
    const y = slot.y + Math.floor(index / columns) * (cell.height + gap);
    return { id: canvasItemId(ids.next('item')), ref, frame: { x, y, width: size.width, height: size.height } };
  });
}
