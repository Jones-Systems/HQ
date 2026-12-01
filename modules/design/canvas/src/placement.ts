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
import type { Artboard, CanvasArrangement, Camera, NodeId, Rect, Size } from './contract.ts';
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
  const selected = arrangement.artboards.find((board) => selection.includes(board.id));
  if (selected !== undefined) return selected;
  const holder = arrangement.items.filter((item) => selection.includes(item.id))
    .map((item) => arrangement.artboards.find((board) => board.id === item.artboardId) ?? arrangement.artboards.find((board) => within(item.frame, board.frame)))
    .find((board) => board !== undefined);
  if (holder !== undefined) return holder;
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

/** First position, scanning left to right then top to bottom, where `size` fits inside `region` clear of `taken` by the gap. */
function scan(region: Rect, size: Size, taken: readonly Rect[]): Rect | null {
  const lastX = region.x + region.width - size.width;
  const lastY = region.y + region.height - size.height;
  for (let y = region.y; y <= lastY; y += SCAN_STEP) {
    for (let x = region.x; x <= lastX; x += SCAN_STEP) {
      const candidate = { x, y, width: size.width, height: size.height };
      const padded = grow(candidate, PLACEMENT_GAP);
      if (!taken.some((other) => intersects(padded, other))) return candidate;
    }
  }
  return null;
}

/** Stacks `sizes` down a column starting at (x, top), moving each down past anything it would touch. */
function column(x: number, top: number, sizes: readonly Size[], taken: readonly Rect[]): Rect[] {
  const placed: Rect[] = [];
  let y = top;
  for (const size of sizes) {
    let candidate: Rect = { x, y, width: size.width, height: size.height };
    for (let tries = 0; tries < 2000 && [...taken, ...placed].some((other) => intersects(grow(candidate, PLACEMENT_GAP), other)); tries += 1) {
      candidate = { ...candidate, y: candidate.y + SCAN_STEP };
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
