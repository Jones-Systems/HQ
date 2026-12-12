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

/** Check the local editor at its own packet, even if a later freeze consumed a revision instead. */
export function relatedDraft(snapshot: RequestSnapshot, local: RequestDraft, packets: readonly DecisionPacket[], confirmed: DraftVersion): boolean {
  const { draft, history, continuation } = snapshot;
  if (!draft || snapshot.requestId !== local.requestId || !sameSources(draft, local)
    || packets.some((packet, index) => packet.authoringDigest !== snapshot.packets[index]?.authoringDigest)) return false;
  if (!snapshot.packets.length) return !snapshot.readOnly && sameBinding(draft, local);

  // The store checked every freeze, candidate and review on this chain. An
  // editor can still own the original continuation or any intervening revision.
  if (packets.length) {
    const origin = snapshot.continuations[packets.length - 1];
    if (!origin || !linkedToHead(local, origin, snapshot.reviews)) return false;
  } else if (!history[0] || !sameBinding(local, history[0])) return false;
  if (snapshot.readOnly) {
    const consumed = history.at(-1);
    if (!snapshot.freezeConflict || !consumed) return false;
    if (draft.draftId === consumed.draftId) return sameBinding(draft, consumed);
    // Only the freezer of this exact input can discard its unconfirmed
    // continuation in favor of the verified revision of the parent packet.
    return draft.origin === 'revision' && confirmed.draftDocumentRevision !== undefined
      && snapshot.draftDocumentRevision === confirmed.draftDocumentRevision + 1
      && sameDraft(confirmed.draft, consumed) && sameDraft(local, continuation ?? null);
  }
  if (!continuation || !linkedToHead(draft, continuation, snapshot.reviews)) return false;
  // A concurrent save may share the revision input's edited sources, even
  // when they differ from the sources originally frozen into this packet.
  if (snapshot.revisionConflict && packets.length === snapshot.packets.length) return true;
  return draft.origin === 'revision' || sameBinding(draft, local) || sameBinding(draft, continuation);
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
