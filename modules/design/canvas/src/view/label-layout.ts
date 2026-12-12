import type { Artboard, Placement, Rect } from '../contract.ts';
import { intersects } from '../geometry.ts';
import type { ResolvedBead, ResolvedLink, ResolvedStub } from '../links.ts';

/** Work in CSS pixels relative to the world origin. Panning never changes which labels fit. */
function labelSpace() {
  // Check only nearby marks during a drag. A very large frame need not occupy thousands of cells.
  const cells = new Map<string, Rect[]>();
  const large: Rect[] = [];
  const keys = ({ x, y, width, height }: Rect) => {
    const left = Math.floor(x / 160), top = Math.floor(y / 160);
    const right = Math.floor((x + width) / 160), bottom = Math.floor((y + height) / 160);
    const result: string[] = [];
    if (![left, top, right, bottom].every(Number.isSafeInteger) || (right - left + 1) * (bottom - top + 1) > 64) return result;
    for (let col = left; col <= right; col++) {
      for (let row = top; row <= bottom; row++) result.push(`${col},${row}`);
    }
    return result;
  };
  const reserve = (box: Rect, frame = false) => {
    const slots = keys(box);
    const collision = (other: Rect) => intersects(box, other);
    if (!frame && (large.some(collision) || slots.some((key) => cells.get(key)?.some(collision)))) return false;
    if (!slots.length) large.push(box);
    for (const key of slots) {
      const cell = cells.get(key);
      if (cell) cell.push(box);
      else cells.set(key, [box]);
    }
    return true;
  };
  return reserve;
}

export function cardDetail(frame: Rect, zoom: number) {
  const width = frame.width * zoom, height = frame.height * zoom;
  if (width < 72 || height < 56) return 'tiny';
  // Preserve the whole well at overview scale, even for a wide desktop capture.
  return width < 140 || height < 98 || (zoom < 0.65 && height < 190) ? 'compact' : 'full';
}

/** Priority runs from original pixels to group names, steps, captions, stub actions and finally link text. */
export function layoutLabels(zoom: number, items: readonly Placement[], boards: readonly Artboard[],
  beads: readonly ResolvedBead[], stubs: readonly ResolvedStub[], links: readonly ResolvedLink[]) {
  const reserve = labelSpace();
  const titles = new Map<string, number>();
  const steps = new Set<string>();
  const captions = new Set<string>();
  const pills = new Map<string, { y: number; compact: boolean }>();
  const labels = new Map<string, number>();
  for (const { frame } of items) {
    reserve({ x: frame.x * zoom, y: frame.y * zoom, width: frame.width * zoom, height: frame.height * zoom }, true);
  }
  const groups = new Map(boards.map((board) => [board.id, board.frame]));
  for (const { id, frame, name } of boards) {
    const width = Math.min(frame.width * zoom, 360, Math.max(36, name.length * 9 + 12));
    if (width >= 36 && reserve({ x: frame.x * zoom, y: frame.y * zoom - 23, width, height: 22 })) titles.set(id, width);
  }
  for (const { placement: { frame, id, artboardId } } of beads) {
    const group = artboardId && groups.get(artboardId);
    if (group && (frame.y - group.y) * zoom < 18) continue;
    const width = Math.min(400, frame.width * zoom);
    if (width >= 54 && zoom >= 0.2 && reserve({ x: frame.x * zoom, y: frame.y * zoom - 25, width, height: 23 })) steps.add(id);
  }
  for (const { id, frame, artboardId } of items) {
    if (cardDetail(frame, zoom) !== 'compact') continue;
    const group = artboardId && groups.get(artboardId);
    if (group && (group.y + group.height - frame.y - frame.height) * zoom < 21) continue;
    const box = { x: frame.x * zoom, y: (frame.y + frame.height) * zoom + 2, width: frame.width * zoom, height: 19 };
    if (reserve(box)) captions.add(id);
  }
  for (const stub of stubs) {
    const x = stub.end.x * zoom, y = stub.end.y * zoom;
    if (zoom >= 0.6 && reserve({ x, y: y - 12, width: 224, height: 24 })) {
      pills.set(stub.id, { y: stub.end.y, compact: false });
      continue;
    }
    // Stack marks at a legible pitch, even when their source anchors are only a few pixels apart.
    for (const dy of [0, 24, 48, 72, 96]) {
      if (reserve({ x, y: y + dy - 12, width: 24, height: 24 })) {
        pills.set(stub.id, { y: stub.end.y + dy / zoom, compact: true });
        break;
      }
    }
  }
  for (const { link, room, mid, connection } of links) {
    const available = room * zoom - 14;
    const width = Math.min(216, available);
    const minimum = Math.min(180, 22 + (link.step === undefined ? 0 : 20) + (connection ? 44 : 0) + link.label.length * 7);
    if (zoom < 0.4 || width < Math.max(68, minimum)) continue;
    if (reserve({ x: mid.x * zoom - width / 2, y: mid.y * zoom - 11, width, height: 22 })) labels.set(link.id, width);
  }
  return { titles, steps, captions, pills, labels };
}
