import type { HotspotId, ScreenId } from './contract.ts';
import type { FlowMap, MapEdge, MapNode } from './map.ts';

export type BoardZoom = 'auto' | 'fit' | number;

export function boardScale(zoom: BoardZoom, size: { width: number; height: number }, map: { width: number; height: number }): number {
  if (typeof zoom === 'number') return zoom;
  if (!size.width || !size.height) return 1;
  const fit = Math.min(1, size.width / map.width, size.height / map.height);
  // Keep names readable by default. Only an explicit overview may shrink a large graph further.
  return zoom === 'fit' ? fit : Math.max(0.94, fit);
}

/** Preserve the map's start-relative depths and saved order within each column. Only Board needs capture-sized cards. */
export function layoutBoard(map: FlowMap, compact: boolean) {
  // A walkthrough without hotspots has a saved order but no implied connections.
  const positions = map.edges.length ? map.nodes : map.nodes.map((node, column) => ({ ...node, column, row: 0 }));
  const counts: number[] = [];
  for (const node of positions) counts[node.column] = node.row + 1;
  const rows = Math.max(1, ...counts);
  // On short boards place the name beside the image so both sides of a fork are visible.
  const horizontal = compact && rows > 1;
  const width = horizontal ? 160 : compact ? 92 : 154;
  const height = horizontal ? 78 : compact ? 154 : 232;
  const gap = compact ? 32 : 68;
  const margin = compact ? 12 : 20;
  const pitch = height + (horizontal ? 16 : 32);
  const nodes = positions.map((node, index) => ({
    ...node, number: index + 1,
    x: margin + node.column * (width + gap),
    y: margin + (node.row + (rows - counts[node.column]!) / 2) * pitch,
  }));
  const byId = new Map(nodes.map(node => [node.screenId, node]));
  const bottom = margin + (rows - 1) * pitch + height;
  const outgoing = new Map<ScreenId, MapEdge[]>();
  const connections = map.edges.flatMap(edge => {
    const links = outgoing.get(edge.from) ?? [];
    links.push(edge);
    outgoing.set(edge.from, links);
    const source = byId.get(edge.from);
    const target = edge.resolution.status === 'ok' && byId.get(edge.resolution.to);
    if (!source || !target) return [];
    return [{ edge, source, target, index: links.length - 1 }];
  });
  // Order ports by the opposite endpoint to avoid crossing branches. Letters keep Player order.
  function offsets(side: 'source' | 'target') {
    const groups = new Map<ScreenId, typeof connections>();
    for (const connection of connections) {
      const key = connection[side].screenId;
      const group = groups.get(key) ?? [];
      group.push(connection);
      groups.set(key, group);
    }
    const result = new Map<HotspotId, number>();
    const other = side === 'source' ? 'target' : 'source';
    for (const group of groups.values()) {
      group.sort((a, b) => a[other].y - b[other].y);
      const step = horizontal && group.length <= 3 ? 18 : Math.min(22, height * 0.36 / group.length);
      group.forEach(({ edge }, n) => result.set(edge.id, (n - (group.length - 1) / 2) * step));
    }
    return result;
  }
  const from = offsets('source');
  const to = offsets('target');
  let returns = 0;
  let right = margin + Math.max(1, counts.length) * (width + gap) - gap;
  const paths = connections.map(({ edge, source, target, index }) => {
    const out = from.get(edge.id)!;
    const into = to.get(edge.id)!;
    const x = source.x + width;
    const y = source.y + height * 0.45 + out;
    const end = target.y + height * 0.45 + into;
    if (target.column > source.column) {
      // Breadth-first depth puts every forward target exactly one column away.
      const mid = x + gap / 2;
      const badge = outgoing.get(edge.from)!.length <= 3 ? { x: x + 10, y, index } : null;
      return { edge, kind: 'forward', badge, d: `M${x} ${y} h10 C${mid} ${y} ${mid} ${end} ${target.x - 3} ${end}` };
    }
    if (source.column === target.column) {
      const side = x + gap * 0.65;
      right = Math.max(right, side);
      const self = source === target;
      const a = self ? y - 13 : y;
      const b = self ? y + 13 : end;
      return { edge, kind: self ? 'loop' : 'jump', badge: null,
        d: `M${x} ${a} C${side} ${a} ${side} ${a} ${side} ${(a + b) / 2} S${side} ${b} ${x + 3} ${b}` };
    }
    // Returns travel below the cards. Use the gutters when there are other cards below an endpoint.
    const rail = bottom + (compact ? 22 : 32) + returns++ * 22;
    const last = (node: MapNode) => node.row === counts[node.column]! - 1;
    const sx = last(source) ? source.x + width * 0.55 + out : source.x - 9;
    const tx = last(target) ? target.x + width * 0.45 + into : target.x + width + 9;
    const leave = last(source) ? `M${sx} ${source.y + height}` : `M${source.x} ${y + height * 0.22} h-9`;
    const enter = last(target) ? `V${target.y + height + 3}` : `V${end + height * 0.22} h-6`;
    const badge = sx - tx > 48 ? { x: (sx + tx) / 2, y: rail, index } : null;
    return { edge, kind: 'return', badge, d: `${leave} V${rail - 6} q0 6 -6 6 H${tx + 6} q-6 0 -6 -6 ${enter}` };
  });
  return {
    nodes, paths, byId, outgoing, horizontal, cardWidth: width, cardHeight: height, width: right + margin,
    height: bottom + margin + (returns ? (compact ? 22 : 32) + (returns - 1) * 22 : 0),
  };
}

export function boardNeighbor(nodes: readonly MapNode[], node: MapNode, key: string): ScreenId | undefined {
  if (key === 'Home') return nodes.find(item => item.isStart)?.screenId ?? nodes[0]?.screenId;
  if (key === 'End') return nodes.at(-1)?.screenId;
  if (key === 'ArrowUp' || key === 'ArrowDown') {
    const row = node.row + (key === 'ArrowUp' ? -1 : 1);
    return nodes.find(item => item.column === node.column && item.row === row)?.screenId;
  }
  if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
  const column = node.column + (key === 'ArrowLeft' ? -1 : 1);
  return nodes.filter(item => item.column === column)
    .sort((a, b) => Math.abs(a.y - node.y) - Math.abs(b.y - node.y))[0]?.screenId;
}
