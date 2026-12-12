import type { RequestDraft, RequestId } from './contract.ts';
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
  return sameSources(a, b) && a.draftId === b.draftId && a.createdAt === b.createdAt
    && canonicalize(a.continuesFrom) === canonicalize(b.continuesFrom)
    && canonicalize(a.review) === canonicalize(b.review);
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
