import type { FlowDocument } from '../../flows/src/contract.ts';
import { jcsDigest } from '../../flows/src/jcs.ts';
import { isFlowRevisionConflict, type FlowRepository } from '../../flows/src/repository.ts';
import { DesignBridgeError } from './bridge-documents.ts';

type FlowWriteOutcome =
  | { readonly status: 'saved' | 'conflict' | 'uncertain' }
  | { readonly status: 'failed'; readonly reason: string };

export async function writeFlowRevision(
  store: Pick<FlowRepository, 'load' | 'save'>,
  flow: FlowDocument,
  revision: number | null,
  intendedDigest: string,
): Promise<FlowWriteOutcome> {
  try {
    await store.save(flow, revision);
    return { status: 'saved' };
  } catch (error) {
    if (isFlowRevisionConflict(error)) return { status: 'conflict' };
    if (error instanceof DesignBridgeError && (error.kind === 'read-only' || error.kind === 'invalid' || error.reason === 'disabled')) {
      return { status: 'failed', reason: error.message };
    }
    // The write may have landed. Read once and accept only the intended document at the next revision.
    try {
      const stored = await store.load(flow.id);
      if (stored.status === 'ok' && stored.revision === (revision ?? 0) + 1 && await jcsDigest(stored.flow) === intendedDigest) {
        return { status: 'saved' };
      }
    } catch { /* An unavailable read leaves the write uncertain. */ }
    return { status: 'uncertain' };
  }
}
