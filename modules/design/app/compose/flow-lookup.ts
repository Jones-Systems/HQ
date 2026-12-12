import type { FlowDocument, FlowId } from '../../flows/src/contract.ts';
import type { FlowLoad, FlowRepository } from '../../flows/src/repository.ts';
import { loadInteractiveFlow } from './interactive-authoring.ts';
import { catalogProject, interactiveTarget, type InteractiveCatalogItem } from './runtime-ports.ts';

export type OtherProjectFlow = Pick<FlowDocument, 'id' | 'projectId' | 'title'> & {
  readonly item: InteractiveCatalogItem;
};

const READERS = 4;

export async function otherProjectFlows(
  repository: Pick<FlowRepository, 'listIds' | 'load'>,
  items: readonly InteractiveCatalogItem[],
  currentProject: string,
  signal: AbortSignal,
): Promise<readonly OtherProjectFlow[]> {
  if (!items.length || signal.aborted) return [];
  const ids = await repository.listIds('interactive-');
  if (!ids.length || signal.aborted) return [];
  const stored = new Set<string>(ids);
  const hasPairs = ids.some(id => id.startsWith('interactive-project-'));

  // Let the authoring loader decide between original and paired IDs. A missing key costs
  // no document read, and sources sharing an original key share its result for this lookup.
  const reads = new Map<FlowId, Promise<FlowLoad>>();
  const indexed = {
    async load(id: FlowId): Promise<FlowLoad> {
      signal.throwIfAborted();
      if (!stored.has(id)) return { status: 'missing' };
      let read = reads.get(id);
      if (!read) {
        read = repository.load(id);
        reads.set(id, read);
      }
      return read;
    },
  };
  const matches: OtherProjectFlow[] = [];
  let next = 0;
  async function readChoices() {
    while (!signal.aborted && next < items.length) {
      const index = next++;
      const item = items[index]!;
      const project = catalogProject(item).id;
      const source = item.entry.sourceProjectId;
      if (project === currentProject || (!stored.has(`interactive-${source}`) && (!hasPairs || project === source))) continue;
      if (!interactiveTarget(item)) continue;
      try {
        const { loaded } = await loadInteractiveFlow(indexed, item);
        if (loaded.status !== 'ok' || loaded.flow.projectId !== project || !loaded.flow.screens.length) continue;
        const { id, projectId, title } = loaded.flow;
        matches[index] = { item, id, projectId, title };
      } catch { /* An unreadable walkthrough does not hide the others. */ }
    }
  }
  await Promise.all(Array.from({ length: Math.min(READERS, items.length) }, readChoices));
  if (signal.aborted) return [];
  const seen = new Set<FlowId>();
  return matches.filter(({ id }) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });
}
