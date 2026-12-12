import type { DomainId } from '@hq/contracts';
import type { NavNode } from '@hq/ui';
import { NAV_ITEMS as social, parseSocialDestination } from '../../../../modules/social/nav/routes';
import { NAV_ITEMS as work, parseWorkDestination } from '../../../../modules/work/nav/routes';
import { resolveDestination, topicsDestination } from '../../../../modules/wiki/ui/src/destinations.ts';
import { namespaceLabel } from '../../../../modules/wiki/ui/src/format.ts';
import { sectionDestinations, type SectionDestination } from './destinations';

export const INSPIRATION = 'group:inspiration';
const tools = 'group:tools';

/**
 * Project the registry into the workspace order. Keep every real section, its destination, and the views
 * the descriptor chose to list. In particular, Flow modes live in Flows and in the palette.
 */
export function designTree(areas: readonly NavNode[]): NavNode[] {
  const entries = new Map<string, NavNode>(areas.flatMap(area => area.children?.length ? area.children : [area]).map(node => [node.id, node]));
  const take = (sections: readonly string[]): NavNode[] => sections.flatMap(section => {
    const node = entries.get(`section:${section}`);
    if (!node) return [];
    entries.delete(node.id);
    return [section === 'annotations' ? { ...node, label: 'Feedback' } : node];
  });
  const primary = take(['projects', 'canvas', 'flows', 'compare', 'annotations']);
  const inspiration = take(['references', 'taste', 'components']);
  const other = [...take(['discovery', 'imports', 'requests', 'connector']), ...entries.values()];
  if (inspiration.length) primary.push({ id: INSPIRATION, label: 'Inspiration', destination: null, children: inspiration });
  if (other.length) primary.push({ id: tools, label: 'Project tools', destination: null, children: other });
  return primary;
}

/** Search can reach a Design section without mounting Design or running one of its commands. */
export function designPlaces(nodes: readonly NavNode[], parents: readonly string[] = []): SectionDestination[] {
  return nodes.flatMap(node => {
    const path = [...parents, node.label];
    const destinations: SectionDestination[] = node.destination === null ? [] : [{
      domain: 'design', destination: node.destination,
      label: node.id.startsWith('view:') ? path.slice(-2).join(' · ') : node.label,
      keywords: [...parents, ...node.id.split(':').slice(1)],
    }];
    return node.children ? [...destinations, ...designPlaces(node.children, path)] : destinations;
  });
}

const wiki: readonly NavNode[] = sectionDestinations('wiki').map(({ destination }) => {
  const resolved = resolveDestination(destination);
  return { id: `wiki:${resolved.view === 'topics' ? resolved.namespace : 'home'}`,
    label: resolved.view === 'topics' ? namespaceLabel(resolved.namespace) : 'Home', destination };
});
export const workspaceTrees: Readonly<Record<Exclude<DomainId, 'design'>, readonly NavNode[]>> = {
  social: social.map(item => ({ id: `social:${item.section}`, label: item.label, destination: item.destination, tag: item.tag })),
  work: work.map(item => ({ id: `work:${item.page}`, label: item.label, destination: item.destination })),
  wiki,
};

/** Match deep links, aliases and the page behind a card. Unknown routes never highlight an unrelated page. */
export function workspaceNode(domain: Exclude<DomainId, 'design'>, destination: string, lastWorkPage = 'board'): string | null {
  if (domain === 'social') {
    const route = parseSocialDestination(destination);
    return route ? `social:${route.section}` : null;
  }
  if (domain === 'work') {
    const route = parseWorkDestination(destination);
    const page = route?.kind === 'item' ? parseWorkDestination(lastWorkPage) : route;
    if (page?.kind !== 'page') return null;
    if (page.page === 'plan') return page.planId === 'weekly' ? 'work:week' : null;
    return `work:${page.page}`;
  }
  const route = resolveDestination(destination);
  if (route.view === 'home') return 'wiki:home';
  if (route.view === 'search') return null;
  const topic = topicsDestination(route.view === 'topics' ? route.namespace : route.key.namespace);
  return wiki.find(node => node.destination === topic)?.id ?? null;
}
