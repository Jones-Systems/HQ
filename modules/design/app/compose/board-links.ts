/**
 * Links drawn on the board, derived from the project's saved flows. A link is a flow's own transition between two of its
 * screens; the board draws it between the placed versions those screens pin, and only when both are placed. Nothing is
 * created, stored or edited here, so a link can't disagree with the flow it came from.
 */
import type { CanvasBead, CanvasLink, CanvasStub } from '../../canvas/src/links.ts';
import type { FlowDocument } from '../../flows/src/contract.ts';
import { deriveEdges, indexFlow, screenDepths } from '../../flows/src/edges.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from './project-versions.ts';

export function deriveBoardLinks(flows: readonly FlowDocument[], open?: (flow: FlowDocument) => void): readonly CanvasLink[] {
  const links: CanvasLink[] = [];
  for (const flow of flows) {
    const index = indexFlow(flow);
    const edges = deriveEdges(flow, index);
    const depths = screenDepths(flow, index, edges);
    let step = 0;
    for (const edge of edges) {
      if (edge.resolution.status !== 'ok' || !edge.fromExists) continue;
      const from = index.screensById.get(edge.from);
      const to = index.screensById.get(edge.resolution.to);
      if (from === undefined || to === undefined || from.id === to.id) continue;
      const fromDepth = depths.get(from.id);
      const toDepth = depths.get(to.id);
      // Going back to the same or an earlier step is a loop; anything else moves the flow on.
      const loop = fromDepth !== undefined && toDepth !== undefined && toDepth <= fromDepth;
      links.push({
        id: `${flow.id}:${edge.id}`,
        from: { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: from.versionId },
        to: { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: to.versionId },
        label: edge.label, kind: loop ? 'loop' : 'forward', group: flow.title,
        ...(loop ? {} : { step: (step += 1) }),
        ...(open ? { open: () => open(flow) } : {}),
      });
    }
  }
  return links;
}

const ref = (versionId: string) => ({ providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: versionId });

/** Where an exit leaves to: the host if the address parses, otherwise the address as written. */
function exitTarget(url: string): string {
  try { return new URL(url).host || url; } catch { return url; }
}

/**
 * One bead per screen per flow: the screen's place in the flow's saved order, which is the order the player steps
 * through and Outline numbers. A placement shows a bead for every flow that has a step for the version it pins.
 */
export function deriveBoardBeads(flows: readonly FlowDocument[]): readonly CanvasBead[] {
  return flows.flatMap((flow) => flow.screens.map((screen, at) => ({ end: ref(screen.versionId), group: flow.title, step: at + 1, total: flow.screens.length })));
}

/**
 * The links that do not join two placed cards: back, out of the flow, and to a screen that does not exist. Each is
 * drawn as a short stub on the card it leaves, with a pill that says which and not by colour alone.
 */
export function deriveBoardStubs(flows: readonly FlowDocument[], open?: (flow: FlowDocument) => void): readonly CanvasStub[] {
  const stubs: CanvasStub[] = [];
  for (const flow of flows) {
    const index = indexFlow(flow);
    for (const edge of deriveEdges(flow, index)) {
      const from = edge.fromExists ? index.screensById.get(edge.from) : undefined;
      if (from === undefined) continue;
      const base = { id: `${flow.id}:${edge.id}`, from: ref(from.versionId), detail: edge.label, group: flow.title, ...(open ? { open: () => open(flow) } : {}) };
      switch (edge.resolution.status) {
        case 'back': stubs.push({ ...base, kind: 'back', label: '↶ Back' }); break;
        case 'exit': stubs.push({ ...base, kind: 'exit', label: `Leaves the flow · ${exitTarget(edge.resolution.url)}` }); break;
        case 'broken': stubs.push({ ...base, kind: 'broken', label: 'No screen' }); break;
        case 'ok': break;
      }
    }
  }
  return stubs;
}
