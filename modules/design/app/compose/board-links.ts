/**
 * Links drawn on the board, derived from the project's saved flows. A link is a flow's own transition between two of its
 * screens; the board draws it between the placed versions those screens pin, and only when both are placed. Nothing is
 * created, stored or edited here, so a link can't disagree with the flow it came from.
 */
import type { NavigationBead } from '../../canvas/src/connect.ts';
import type { CanvasFlowChip, CanvasLink, CanvasStub } from '../../canvas/src/links.ts';
import type { FlowDocument } from '../../flows/src/contract.ts';
import { deriveEdges, indexFlow, screenDepths } from '../../flows/src/edges.ts';
import { screenSequence } from '../../flows/src/presentation.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from './project-versions.ts';

/** The flow map discovers screens breadth first, following resolved links in their declared order. */
function navigation(flow: FlowDocument) {
  const index = indexFlow(flow);
  const edges = deriveEdges(flow, index);
  const order = [...screenDepths(flow, index, edges).keys()];
  // With no recorded hotspots the player's Next action simply advances in saved order, without wrapping.
  if (!edges.length && order.length) {
    const sequence = screenSequence(flow);
    const start = sequence.findIndex((screen) => screen.id === flow.start);
    for (const screen of sequence.slice(start + 1)) order.push(screen.id);
  }
  return { index, edges, steps: new Map(order.map((id, at) => [id, at + 1])) };
}

export function deriveBoardLinks(flows: readonly FlowDocument[], open?: (flow: FlowDocument) => void): readonly CanvasLink[] {
  const links: CanvasLink[] = [];
  for (const flow of flows) {
    const { index, edges, steps } = navigation(flow);
    for (const edge of edges) {
      if (edge.resolution.status !== 'ok' || !edge.fromExists) continue;
      const from = index.screensById.get(edge.from);
      const to = index.screensById.get(edge.resolution.to);
      if (from === undefined || to === undefined || from.id === to.id) continue;
      const fromStep = steps.get(from.id), toStep = steps.get(to.id);
      const loop = fromStep !== undefined && toStep !== undefined && toStep <= fromStep;
      const step = !loop && fromStep !== undefined ? toStep : undefined;
      links.push({
        id: `${flow.id}:${edge.id}`,
        from: { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: from.versionId },
        to: { providerId: PROJECT_VERSIONS_PROVIDER_ID, revision: to.versionId },
        label: edge.label, kind: loop ? 'loop' : 'forward', group: flow.title, flow: flow.id,
        ...(step === undefined ? {} : { step }),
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

/** Preserve every membership, including steps outside the walk from Start. Never number those as a continuation. */
export function deriveBoardBeads(flows: readonly FlowDocument[]): readonly NavigationBead[] {
  return flows.flatMap((flow) => {
    const { steps } = navigation(flow);
    return screenSequence(flow).map((screen): NavigationBead => ({
      end: ref(screen.versionId), group: flow.title, flow: flow.id, screen: screen.id,
      step: steps.get(screen.id) ?? 0, total: steps.size,
      visit: screen.id === flow.start ? 'start' : steps.has(screen.id) ? 'reached' : 'unvisited',
    }));
  });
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
      const base = { id: `${flow.id}:${edge.id}`, from: ref(from.versionId), detail: edge.label, group: flow.title, flow: flow.id, hotspot: edge.hotspotId, ...(open ? { open: () => open(flow) } : {}) };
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

/** Each saved flow as a toolbar chip: its screens' versions in saved order, and how many of its links are broken. */
export function deriveBoardFlows(flows: readonly FlowDocument[], open?: (flow: FlowDocument) => void): readonly CanvasFlowChip[] {
  return flows.map((flow) => ({
    id: flow.id, title: flow.title,
    screens: flow.screens.map((screen) => ref(screen.versionId)),
    issues: deriveEdges(flow, indexFlow(flow)).filter((edge) => edge.fromExists && edge.resolution.status === 'broken').length,
    ...(open ? { open: () => open(flow) } : {}),
  }));
}
