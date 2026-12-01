import type { JsonValue, WorkspaceDocuments } from './backing.ts';
import { DEVICE_STORAGE_LABEL, FLOWS_KEY_ROOT, sectionKey } from './section-documents.ts';

export interface FlowDocumentPort {
  readonly label: string;
  getDocument(namespace: 'workspace', key: string): Promise<{ readonly value: unknown; readonly revision: number } | undefined>;
  putDocument(namespace: 'workspace', key: string, value: unknown, expectedRevision?: number | null): Promise<void>;
  listKeys(namespace: 'workspace', prefix: string): Promise<readonly string[]>;
}

export function createFlowsStorage(workspace: WorkspaceDocuments): FlowDocumentPort {
  const scoped = sectionKey(workspace, FLOWS_KEY_ROOT);
  const port: FlowDocumentPort = {
    label: DEVICE_STORAGE_LABEL,
    async getDocument(namespace, key) {
      const stored = await workspace.getDocument(scoped(namespace, key));
      return stored ? { value: stored.value, revision: stored.revision } : undefined;
    },
    async putDocument(namespace, key, value, expectedRevision) {
      await workspace.putDocument(scoped(namespace, key), value as JsonValue,
        expectedRevision === undefined ? undefined : { expectedRevision });
    },
    async listKeys(namespace, prefix) {
      return (await workspace.listDocuments(scoped(namespace, prefix, true))).map((key) => key.slice(FLOWS_KEY_ROOT.length));
    },
  };
  return Object.freeze(port);
}
