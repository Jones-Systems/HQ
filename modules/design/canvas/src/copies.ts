import {
  MAX_LABEL, MAX_NODES, artboardId, canvasItemId, type ArtboardId, type CanvasArrangement,
  type CanvasItemId, type IdPort, type NodeId, type Point,
} from './contract.ts';
import { containingArtboard } from './arrangement.ts';
import { translateRect, unionRects } from './geometry.ts';
import { PLACEMENT_GAP, offsetFrame } from './placement.ts';

export interface Copies {
  readonly boards: ReadonlyMap<ArtboardId, ArtboardId>;
  readonly items: ReadonlyMap<CanvasItemId, CanvasItemId>;
  readonly delta: Point;
  readonly selection: readonly NodeId[];
}

/** Allocate IDs once in the command handler. Reducer replay never spends another ID. */
export function planCopies(arrangement: CanvasArrangement, selection: readonly NodeId[], ids: IdPort): Copies | null {
  const boards = new Map<ArtboardId, ArtboardId>();
  const items = new Map<CanvasItemId, CanvasItemId>();
  const selected = new Set(selection);
  const copies: NodeId[] = [];
  for (const board of arrangement.artboards) {
    if (!selected.has(board.id)) continue;
    const id = artboardId(ids.next('artboard'));
    boards.set(board.id, id);
    copies.push(id);
  }
  for (const item of arrangement.items) {
    const carried = item.artboardId && boards.has(item.artboardId);
    if (!carried && !selected.has(item.id)) continue;
    const id = canvasItemId(ids.next('item'));
    items.set(item.id, id);
    if (!carried) copies.push(id);
  }
  const bounds = unionRects([
    ...arrangement.artboards.filter((board) => boards.has(board.id)).map((board) => board.frame),
    ...arrangement.items.filter((item) => items.has(item.id)).map((item) => item.frame),
  ]);
  if (!bounds) return null;
  // Find room for the entire block, including children extending beyond the artboard. Skip occupied columns.
  const beside = offsetFrame(arrangement, { ...bounds, x: bounds.x + bounds.width + PLACEMENT_GAP });
  let x = beside.x;
  const obstacles = [...arrangement.items, ...(boards.size ? arrangement.artboards : [])]
    .map((node) => node.frame)
    .filter((frame) => frame.y < beside.y + beside.height + PLACEMENT_GAP && frame.y + frame.height + PLACEMENT_GAP > beside.y)
    .sort((a, b) => a.x - b.x);
  for (const frame of obstacles) {
    if (x + beside.width + PLACEMENT_GAP <= frame.x) break;
    x = Math.max(x, frame.x + frame.width + PLACEMENT_GAP);
  }
  const delta = { x: x - bounds.x, y: beside.y - bounds.y };
  return { boards, items, delta, selection: copies };
}

export function duplicateNodes(arrangement: CanvasArrangement, copies: Copies): CanvasArrangement {
  const { boards, items, delta } = copies;
  const existing = [...arrangement.artboards, ...arrangement.items].map((node) => node.id);
  const all = [...existing, ...boards.values(), ...items.values()];
  if (all.length === existing.length || all.length > MAX_NODES || new Set(all).size !== all.length) return arrangement;
  if (!Number.isFinite(delta.x) || !Number.isFinite(delta.y)) return arrangement;

  const artboards = [...arrangement.artboards];
  for (const board of arrangement.artboards) {
    const id = boards.get(board.id);
    if (!id) continue;
    artboards.push({ id, name: `${board.name.slice(0, MAX_LABEL - 5)} copy`, locked: false, frame: translateRect(board.frame, delta.x, delta.y) });
  }
  const next = { ...arrangement, artboards };
  const placements = [...arrangement.items];
  for (const item of arrangement.items) {
    const id = items.get(item.id);
    if (!id) continue;
    const frame = translateRect(item.frame, delta.x, delta.y);
    const parent = item.artboardId && boards.get(item.artboardId);
    placements.push({ ...item, id, frame, locked: parent ? item.locked : false, hidden: parent ? item.hidden : false,
      artboardId: parent ?? containingArtboard(next, frame) });
  }
  if (placements.length + artboards.length !== all.length) return arrangement;
  const links = [...(arrangement.connections ?? [])];
  for (const link of arrangement.connections ?? []) {
    const from = items.get(link.from);
    const to = items.get(link.to);
    if (from && to) links.push({ from, to, label: link.label });
  }
  if (links.length > MAX_NODES) return arrangement;
  return { ...next, items: placements, ...(links.length ? { connections: links } : {}) };
}
