import type { ReferenceEnvelope } from '@hq/contracts';
import { createDesignReferenceProvider, type DesignReferenceReads } from '../references-provider/index.ts';
import type { WorkspaceRecords } from '../storage/index.ts';

/** The palette reads versions through Projects. Only the shell-scoped links need the reference reader. */
export type LinkReads = (records: WorkspaceRecords, options: { includeVersions: false }) => DesignReferenceReads;

export async function findDesignLinks(records: WorkspaceRecords, links: LinkReads, projectId: string,
  query: string, limit: number, current: () => boolean): Promise<readonly ReferenceEnvelope[]> {
  // A single request may have a long packet history. Stop at the budget without handing the
  // authoritative reader a truncated ledger that could be mistaken for a complete one.
  let remaining = 40;
  function check() {
    if (!current() || --remaining < 0) throw new Error('Incomplete Design search');
  }
  const denied = async (): Promise<never> => { throw new Error('Search reads metadata only'); };
  const bounded: WorkspaceRecords = {
    kind: records.kind, namespace: records.namespace,
    putDocument: denied, appendEvent: denied, putBlob: denied, getBlob: denied, hasBlob: denied,
    getDocument(key) { check(); return records.getDocument(key); },
    readEvents(stream) { check(); return records.readEvents(stream); },
    async listDocuments(prefix) {
      check();
      const keys = await records.listDocuments(prefix);
      if (keys.length > 256) throw new Error('Incomplete Design listing');
      return keys;
    },
  };
  const provider = createDesignReferenceProvider(links(bounded, { includeVersions: false }), () => new Date().toISOString());
  return provider.find(query, { projectId, kinds: ['request', 'reference'], limit });
}
