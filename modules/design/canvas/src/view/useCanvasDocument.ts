import { useCallback, useLayoutEffect, useReducer, useRef, useState, type Dispatch } from 'react';
import type { CanvasArrangement, CanvasId, CanvasStoragePort, ProjectId } from '../contract.ts';
import { emptyArrangement } from '../arrangement.ts';
import { encodeArrangement, loadArrangement, saveArrangement } from '../codec.ts';
import { createCanvasState, reduceCanvas, type CanvasAction, type CanvasSession, type CanvasState } from '../controller.ts';

export type SaveStatus =
  | { readonly kind: 'loading' }
  | { readonly kind: 'saved' }
  | { readonly kind: 'pending' }
  | { readonly kind: 'read-only'; readonly message: string }
  | { readonly kind: 'conflict' }
  /** `stage` says whether opening the saved layout or writing the current one failed. Either way nothing was lost. */
  | { readonly kind: 'error'; readonly message: string; readonly stage: 'load' | 'save' };

export interface CanvasDocument {
  readonly state: CanvasState;
  readonly dispatch: Dispatch<CanvasAction>;
  readonly status: SaveStatus;
  /** Try again after an error: reopen the saved layout, or write the current one. Repeating either is safe. */
  readonly retry: () => void;
}

export const AUTOSAVE_DELAY_MS = 400;

interface Draft {
  readonly base: string | null;
  readonly arrangement: CanvasArrangement;
  readonly status: SaveStatus;
}

interface Queue {
  tail: Promise<void>;
  draft?: Draft;
  /** The texts whose save was not confirmed since the last one that was. Any of them may be what is stored. */
  readonly unconfirmed: Set<string>;
}

// A section can unmount and immediately reopen. Its last write must finish before the new editor reads its base.
// The weak key also keeps two workspaces with identical project IDs completely independent.
const queues = new WeakMap<CanvasStoragePort, Map<CanvasId, Queue>>();
function documentQueue(storage: CanvasStoragePort, canvas: CanvasId): Queue {
  let documents = queues.get(storage);
  if (!documents) { documents = new Map(); queues.set(storage, documents); }
  let queue = documents.get(canvas);
  if (!queue) { queue = { tail: Promise.resolve(), unconfirmed: new Set() }; documents.set(canvas, queue); }
  return queue;
}

function enqueue<T>(queue: Queue, operation: () => Promise<T>): Promise<T> {
  const pending = queue.tail.then(operation);
  queue.tail = pending.then(() => {}, () => {});
  return pending;
}

type Editor = {
  schedule: (arrangement: CanvasArrangement, retry?: boolean) => void;
  close: () => void;
};

/** A writer owns its base for its entire lifetime, including writes finishing after navigation. */
function createEditor(storage: CanvasStoragePort, queue: Queue, opened: CanvasArrangement, base: string | null,
  update: (status: SaveStatus) => void): Editor {
  let desired = opened;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let generation = 0;
  let active = true;
  const flush = () => {
    if (timer === null) return;
    clearTimeout(timer);
    timer = null;
    const record = desired;
    const turn = generation;
    void enqueue(queue, async () => {
      let status: SaveStatus;
      try {
        let result = await saveArrangement(storage, record, base);
        // Our own earlier save landed without a reply. It is the base of these changes, not someone else's work.
        if (result.status === 'conflict' && result.currentText !== null && queue.unconfirmed.has(result.currentText)) {
          result = await saveArrangement(storage, record, result.currentText);
        }
        if (result.status === 'conflict') status = { kind: 'conflict' };
        else {
          base = result.baseText;
          queue.unconfirmed.clear();
          status = { kind: 'saved' };
        }
      } catch (error) {
        if (error instanceof Error && error.name === 'CanvasWriteConflictError') status = { kind: 'conflict' };
        else {
          queue.unconfirmed.add(encodeArrangement(record));
          status = { kind: 'error', stage: 'save', message: error instanceof Error ? error.message : 'Could not save the canvas' };
        }
      }
      if (status.kind === 'saved') delete queue.draft;
      else queue.draft = { arrangement: record, base, status };
      if (active && turn === generation) update(status);
    });
  };
  return {
    schedule(record, retry = false) {
      if (!active || (!retry && desired === record)) return;
      desired = record;
      generation += 1;
      update({ kind: 'pending' });
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(flush, AUTOSAVE_DELAY_MS);
      if (retry) flush();
    },
    close() { active = false; flush(); },
  };
}

/** Only committed arrangements are saved. A foreign, invalid or newer document cannot be edited or displayed as this one. */
export function useCanvasDocument(storage: CanvasStoragePort, canvas: CanvasId, project: ProjectId, session?: CanvasSession): CanvasDocument {
  const [state, dispatch] = useReducer(reduceCanvas, undefined, () => createCanvasState(emptyArrangement(canvas, project), { readOnly: true }));
  const [status, setStatus] = useState<SaveStatus>({ kind: 'loading' });
  const [attempt, reopen] = useReducer((count: number) => count + 1, 0);
  const editor = useRef<Editor | null>(null);
  const initialSession = useRef(session);

  useLayoutEffect(() => {
    let current = true;
    const queue = documentQueue(storage, canvas);
    setStatus({ kind: 'loading' });
    dispatch({ type: 'load', arrangement: emptyArrangement(canvas, project), readOnly: true });
    void enqueue(queue, () => loadArrangement(storage, canvas, project)).then((result) => {
      if (!current) return;
      if (result.status === 'read-only') {
        setStatus({ kind: 'read-only', message: result.message });
        return;
      }
      const stored = result.status === 'loaded' ? result.baseText : null;
      const draft = queue.draft?.arrangement.projectId === project ? queue.draft : undefined;
      const recover = draft && encodeArrangement(draft.arrangement) !== stored ? draft : null;
      const arrangement = recover?.arrangement ?? (result.status === 'loaded' ? result.arrangement : emptyArrangement(canvas, project));
      if (!recover) delete queue.draft;
      const base = recover && !(stored !== null && queue.unconfirmed.has(stored)) ? recover.base : stored;
      editor.current = createEditor(storage, queue, arrangement, base, setStatus);
      dispatch({ type: 'load', arrangement });
      if (initialSession.current) dispatch({ type: 'restore-session', session: initialSession.current });
      else dispatch({ type: 'fit', target: 'all' });
      setStatus(recover && base !== stored ? { kind: 'conflict' } : recover?.status ?? { kind: 'saved' });
    }, (error: unknown) => {
      if (current) setStatus({ kind: 'error', stage: 'load', message: error instanceof Error ? error.message : 'Could not load the canvas' });
    });
    return () => {
      current = false;
      editor.current?.close();
      editor.current = null;
    };
  }, [storage, canvas, project, attempt]);

  const committed = state.history.present;
  useLayoutEffect(() => {
    if (!state.readOnly) editor.current?.schedule(committed);
  }, [committed, state.readOnly]);

  // A toast may outlive the render which produced it. Retry can only save the current failed draft.
  const latest = useRef({ status, committed });
  latest.current = { status, committed };
  const retry = useCallback(() => {
    const current = latest.current;
    if (current.status.kind !== 'error') return;
    if (current.status.stage === 'load') reopen();
    else editor.current?.schedule(current.committed, true);
  }, []);
  return { state, dispatch, status, retry };
}
