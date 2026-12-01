/**
 * Links drawn on the board, derived from the project's saved flows. A link is a flow's own transition between two of its
 * screens; the board draws it between the placed versions those screens pin, and only when both are placed. Nothing is
 * created, stored or edited here, so a link can't disagree with the flow it came from.
 */
import type { CanvasLink } from '../../canvas/src/links.ts';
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
