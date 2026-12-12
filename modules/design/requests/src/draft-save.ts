import type { DecisionPacket, RequestDraft, RequestId } from './contract.ts';
import { linkedToHead, sameDraftIdentity } from './draft.ts';
import { canonicalize } from './jcs.ts';
import { ReadOnlyRequestError, StaleDraftError, type RequestSnapshot, type RequestStore } from './store.ts';
import { ValidationError } from './validate.ts';

export function sameDraft(a: RequestDraft | null, b: RequestDraft | null): boolean {
  return a !== null && b !== null && canonicalize(a) === canonicalize(b);
}

export type DraftVersion = Pick<RequestSnapshot, 'draft' | 'draftDocumentRevision'>;

export function sameVersion(a: DraftVersion, b: DraftVersion): boolean {
  return a.draftDocumentRevision === b.draftDocumentRevision && sameDraft(a.draft, b.draft);
}

export function nextVersion(base: DraftVersion, draft: RequestDraft): DraftVersion {
  return base.draftDocumentRevision === undefined ? { draft } : { draft, draftDocumentRevision: base.draftDocumentRevision + 1 };
}

export function sameSources(a: RequestDraft, b: RequestDraft): boolean {
  return a.requestId === b.requestId && canonicalize(a.sources) === canonicalize(b.sources);
}

export function sameBinding(a: RequestDraft, b: RequestDraft): boolean {
  return sameSources(a, b) && sameDraftIdentity(a, b);
}

/** This qualifies a document for review only. It cannot confirm a lost write. */
export function advancedVersion(current: DraftVersion, base: DraftVersion, attempted: DraftVersion | null): boolean {
  if (base.draftDocumentRevision !== undefined) {
    return current.draftDocumentRevision !== undefined && current.draftDocumentRevision > base.draftDocumentRevision;
  }
  if (current.draftDocumentRevision !== undefined || !current.draft) return false;
  // Byte-only stores have no document CAS. Require a later edit or a verified
  // replacement before offering to discard an uncertain save on those ports.
  return !attempted?.draft || current.draft.draftId !== attempted.draft.draftId
    || current.draft.revision > attempted.draft.revision;
}

/** A different draft ID needs a verified freeze or revision linking it to this exact draft. */
export function relatedDraft(snapshot: RequestSnapshot, local: RequestDraft, packets: readonly DecisionPacket[]): boolean {
  const { draft, history, continuation } = snapshot;
  if (!draft || snapshot.requestId !== local.requestId || !sameSources(draft, local)
    || packets.some((packet, index) => packet.authoringDigest !== snapshot.packets[index]?.authoringDigest)) return false;
  if (snapshot.readOnly) {
    // Both the saved edit and packet survived. Adopting this snapshot must leave it read-only.
    const consumed = history.at(-1);
    return !!(snapshot.freezeConflict && consumed && continuation && sameBinding(draft, consumed)
      && (sameBinding(local, consumed) || sameBinding(local, continuation)));
  }
  if (!snapshot.packets.length) return sameBinding(draft, local);
  if (!continuation || !linkedToHead(draft, continuation, snapshot.reviews)) return false;
  const consumed = history.some(item => sameBinding(item, local));
  if (draft.origin === 'continuation') {
    return sameBinding(draft, local) || (consumed && sameBinding(draft, continuation));
  }
  const revision = [...snapshot.reviews].reverse().find(event => event.decision === 'revise');
  return !!revision && revision.eventId === draft.review?.reviewEventId
    && snapshot.candidates.some(item => item.candidateId === revision.candidateId && canonicalize(item.packet) === canonicalize(revision.packet))
    && (consumed || linkedToHead(local, continuation, snapshot.reviews));
}

export function saveFailure(error: unknown): 'conflict' | 'refused' | 'unknown' {
  if (error instanceof StaleDraftError) return 'conflict';
  if (error instanceof ReadOnlyRequestError || error instanceof ValidationError) return 'refused';
  if (typeof error === 'object' && error !== null) {
    if ('outcome' in error && error.outcome === 'unknown-effect') return 'unknown';
    const reason = 'kind' in error ? error.kind : 'code' in error ? error.code : undefined;
    if (reason === 'conflict') return 'conflict';
    if (reason === 'read-only' || reason === 'invalid' || reason === 'unavailable'
      || reason === 'invalid-argument' || reason === 'too-large' || reason === 'closed') return 'refused';
  }
  return 'unknown';
}

// Serialize lifecycle operations within a store, including on legacy ports.
// The workspace revision protects the draft across independent stores.
const queues = new WeakMap<RequestStore, Map<RequestId, Promise<void>>>();

export function enqueueRequest<T>(store: RequestStore, id: RequestId, task: () => Promise<T>): Promise<T> {
  const requests = queues.get(store) ?? new Map<RequestId, Promise<void>>();
  queues.set(store, requests);
  const run = (requests.get(id) ?? Promise.resolve()).then(task);
  const done = () => {
    if (requests.get(id) === tail) requests.delete(id);
  };
  const tail = run.then(done, done);
  requests.set(id, tail);
  return run;
}
