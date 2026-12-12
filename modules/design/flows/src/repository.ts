import { flowId, type FlowDocument, type FlowId, type FlowStoragePort, type ProjectId } from './contract.ts';
import { parseFlow } from './model.ts';

export const FLOW_KEY_PREFIX = 'design/flows/';
export const flowKey = (id: FlowId): string => `${FLOW_KEY_PREFIX}${encodeURIComponent(id)}`;

export type FlowLoad =
  | { readonly status: 'ok'; readonly flow: FlowDocument; readonly revision: number }
  | { readonly status: 'missing' }
  | { readonly status: 'unsupported'; readonly errors: readonly string[] }
  | { readonly status: 'invalid'; readonly errors: readonly string[] };

export function isFlowRevisionConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'conflict';
}

export interface FlowRepository {
  save(flow: FlowDocument, expectedRevision?: number | null): Promise<void>;
  load(id: FlowId): Promise<FlowLoad>;
  listIds(prefix?: string): Promise<readonly FlowId[]>;
  listForProject(projectId: ProjectId): Promise<readonly FlowDocument[]>;
}

/**
 * Flows live in the editable `workspace` namespace. Loading never repairs or rewrites a
 * stored document; future schemas and invalid records are reported and left untouched.
 */
export function createFlowRepository(storage: FlowStoragePort): FlowRepository {
  const listIds = async (prefix = ''): Promise<readonly FlowId[]> => {
    const ids: FlowId[] = [];
    for (const key of await storage.listKeys('workspace', FLOW_KEY_PREFIX + encodeURIComponent(prefix))) {
      // Only admit keys that load() can address exactly. A malformed key must not hide other flows.
      try {
        const id = flowId(decodeURIComponent(key.slice(FLOW_KEY_PREFIX.length)));
        if (flowKey(id) === key) ids.push(id);
      } catch { continue; }
    }
    return ids;
  };
  const load = async (id: FlowId): Promise<FlowLoad> => {
    const stored = await storage.getDocument('workspace', flowKey(id));
    if (stored === undefined || stored === null) return { status: 'missing' };
    const parsed = parseFlow(stored.value);
    if (parsed.ok) return parsed.flow.id === id ? { status: 'ok', flow: parsed.flow, revision: stored.revision } : { status: 'invalid', errors: [`stored id ${parsed.flow.id} does not match key ${id}`] };
    return parsed.unsupportedSchema ? { status: 'unsupported', errors: parsed.errors } : { status: 'invalid', errors: parsed.errors };
  };
  return {
    async save(flow, expectedRevision) {
      const parsed = parseFlow(structuredClone(flow));
      if (!parsed.ok) throw new TypeError(`Refusing to save invalid flow: ${parsed.errors.join('; ')}`);
      await storage.putDocument('workspace', flowKey(parsed.flow.id), structuredClone(parsed.flow), expectedRevision);
    },
    load,
    listIds,
    async listForProject(projectId) {
      const flows: FlowDocument[] = [];
      for (const id of await listIds()) {
        const result = await load(id);
        if (result.status === 'ok' && result.flow.projectId === projectId) flows.push(result.flow);
      }
      return flows;
    },
  };
}
