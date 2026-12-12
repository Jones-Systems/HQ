import type { RequestDraft, RequestId } from './contract.ts';
import { canonicalize } from './jcs.ts';
import { ReadOnlyRequestError, StaleDraftError, type RequestStore } from './store.ts';
import { ValidationError } from './validate.ts';

export function sameDraft(a: RequestDraft | null, b: RequestDraft | null): boolean {
  return a !== null && b !== null && canonicalize(a) === canonicalize(b);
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
    if ('code' in error && error.code === 'conflict') return 'conflict';
    if ('kind' in error) {
      if (error.kind === 'conflict') return 'conflict';
      if (error.kind === 'read-only' || error.kind === 'invalid' || error.kind === 'unavailable') return 'refused';
    }
  }
  return 'unknown';
}

// A second editor can open the same request. Keep its base check and save in
// order with other sessions on this store. The storage port has no atomic CAS.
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
