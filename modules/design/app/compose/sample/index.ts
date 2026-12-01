/**
 * The sample workspace: the production composition over an in-memory store, seeded with "Larkspur Tea Co.".
 *
 * It is built only when the owner opens it (or when their workspace has no projects at all) and is dropped when they
 * leave it. It takes no preview, source or Runs ports, so it cannot launch, send or dispatch anything, and its
 * records never reach a durable store.
 */
import { createSampleDiscovery } from '../bridged-discovery.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { SAMPLE_TAG } from '../labels.ts';
import { createDesignWorkspace, type DesignWorkspace } from '../workspace.ts';
import { createMemoryTransport, type MemoryTransport } from './memory-transport.ts';
import { SAMPLE_PROJECT, seedSampleWorkspace, type SeedReport } from './seed.ts';

export { SAMPLE_PROJECT } from './seed.ts';

/** The sample always runs the durable-style composition (over memory), never the unbridged fake. */
export type BridgedDesignWorkspace = Extract<DesignWorkspace, { readonly bridged: true }>;

export interface SampleWorkspace {
  readonly workspace: BridgedDesignWorkspace;
  /** The in-memory store behind it; tests use it to prove what was (not) written elsewhere. */
  readonly memory: MemoryTransport;
  readonly report: SeedReport;
}

export async function createSampleWorkspace(): Promise<SampleWorkspace> {
  const memory = createMemoryTransport();
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const report = await seedSampleWorkspace(documents);
  const workspace = createDesignWorkspace(documents, { previewBookmark: { read: () => null, write() {} } },
    { storageTag: SAMPLE_TAG, createDiscovery: createSampleDiscovery });
  if (!workspace.bridged) throw new Error('The sample workspace must run the bridged composition');
  workspace.activeProject.set(SAMPLE_PROJECT);
  return { workspace, memory, report };
}
