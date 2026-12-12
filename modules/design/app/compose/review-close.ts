import type { ToastApi } from '@hq/ui';
import type { AnnotationController } from '../../annotations/src/controller.ts';
import type { ReviewDraftStore } from './interactive-drafts.ts';

type State = 'ready' | 'pending' | 'blocked';
type Writer = AnnotationController | ReviewDraftStore;
interface Edit {
  writer: Writer;
  kind: 'Screen comments' | 'Live review';
  state(): State;
  content(): object;
  flush(): void;
  localText(): string;
}
interface Watch extends Edit {
  views: number;
  stop(): void;
}
export interface UnsavedReview {
  readonly text: string;
  allowNextClose(): boolean;
}

export function screenComments(controller: AnnotationController): Edit {
  return {
    writer: controller,
    kind: 'Screen comments',
    content: () => controller.snapshot.editor.document,
    state() {
      const { save, readOnly } = controller.snapshot;
      if (readOnly || save === 'idle' || save === 'saved') return 'ready';
      return save === 'dirty' || save === 'saving' ? 'pending' : 'blocked';
    },
    flush() {
      // The same writer owns edits made during an in-flight save. Never replay an unknown write.
      if (controller.snapshot.save === 'dirty') void controller.save().catch(() => undefined);
    },
    localText() {
      const { versionId, annotations } = controller.snapshot.editor.document;
      return [`Screen ${versionId}`, ...annotations.map(mark => `${mark.letter} · ${mark.note || mark.kind}`)].join('\n');
    },
  };
}

export function liveReview(store: ReviewDraftStore): Edit {
  return {
    writer: store,
    kind: 'Live review',
    content: store.snapshot,
    state() {
      const { status, committing, entries, nextNote } = store.snapshot();
      if (status === 'memory') return 'ready';
      if (committing || status === 'saving') return 'pending';
      if (status === 'ready' || status === 'saved') return 'ready';
      // A first read with nothing to protect must never trap the window.
      if (status === 'loading' || status === 'unsupported' || status === 'unavailable') {
        if (!entries.length && !nextNote) return 'ready';
        if (status === 'loading') return 'pending';
      }
      return 'blocked';
    },
    flush() { if (store.snapshot().status === 'saving') void store.flush(); },
    localText() {
      const { entries, nextNote } = store.snapshot();
      return [...entries.map(entry => `${entry.kind} · ${entry.version ?? 'Proposal'}\n${entry.text}`), nextNote].filter(Boolean).join('\n\n');
    },
  };
}

/** One owner per desktop window. A writer can appear in several views and outlive all of them. */
export function protectReviews(toast: ToastApi, review: (failure: UnsavedReview | null) => void) {
  const writers = new Map<Writer, Watch>();
  let attempted: string | null = null;
  let notice: string | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let allowed: (() => boolean) | undefined;
  const unfinished = () => [...writers.values()].filter(edit => edit.state() !== 'ready');
  const notify = (tone: 'info' | 'unknown', title: string, description: string) => {
    notice = toast[tone](title, { ...(notice ? { id: notice } : {}), description });
  };

  function settle() {
    if (!attempted) return;
    const remaining = unfinished();
    if (remaining.some(edit => edit.state() === 'pending')) return;
    clearTimeout(timer);
    const label = attempted;
    attempted = null;
    if (!remaining.length) {
      notify('info', label + ' saved', 'Close HQ again when all drafts are ready.');
      notice = undefined;
      return;
    }
    if (notice) toast.dismiss(notice);
    notice = undefined;
    const reviewed = new Map(remaining.map(edit => [edit.writer, edit.content()]));
    const unchanged = () => {
      const edits = unfinished();
      return edits.length === reviewed.size && edits.every(edit =>
        edit.state() === 'blocked' && reviewed.get(edit.writer) === edit.content());
    };
    review({
      text: remaining.map(edit => edit.kind + '\n' + edit.localText()).join('\n\n'),
      allowNextClose() {
        // Only this exact set of stopped writers. Never permit a pending write to be abandoned.
        if (!unchanged()) return false;
        allowed = unchanged;
        return true;
      },
    });
  }

  function beforeUnload(event: BeforeUnloadEvent) {
    const pending = unfinished();
    const permission = allowed;
    allowed = undefined;
    if (!pending.length || permission?.()) return;
    event.preventDefault();
    if (typeof event.returnValue === 'string') event.returnValue = 'Unsaved review edits';
    attempted = pending.length === 1 ? pending[0]!.kind : 'Review edits';
    clearTimeout(timer);
    if (pending.some(edit => edit.state() === 'pending')) {
      notify('info', 'Saving review edits', 'Wait for confirmation, then close HQ again.');
      timer = setTimeout(() => notify('unknown', 'Still saving review edits', 'Keep HQ open until the save finishes.'), 4_000);
      for (const edit of pending) if (edit.state() === 'pending') edit.flush();
    }
    settle();
  }

  function protect(edit: Edit) {
    let current = writers.get(edit.writer);
    if (current) current.views++;
    else {
      const watcher: Watch = { ...edit, views: 1, stop() {} };
      writers.set(edit.writer, watcher);
      watcher.stop = edit.writer.subscribe(() => {
        if (!watcher.views && watcher.state() === 'ready') release(watcher);
        settle();
      });
      current = watcher;
    }
    const active = current;
    return () => {
      if (--active.views) return;
      if (active.state() === 'ready') release(active);
      else active.flush();
    };
  }

  function release(edit: Watch) {
    edit.stop();
    writers.delete(edit.writer);
  }

  return {
    protect,
    attach(host: Window) {
      host.addEventListener('beforeunload', beforeUnload);
      return () => {
        host.removeEventListener('beforeunload', beforeUnload);
        clearTimeout(timer);
        for (const edit of writers.values()) release(edit);
      };
    },
  };
}
