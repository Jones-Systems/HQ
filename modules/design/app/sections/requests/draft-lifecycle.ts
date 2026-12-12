import type { ToastApi } from '@hq/ui';
import type { RequestSession } from '../../../requests/src/session.ts';

const SLOW_SAVE_MS = 4_000;

// The workspace caches RequestSession instances across project changes. A
// second visit must share the first visit's pending guard, even on a slow save.
const guards = new WeakMap<RequestSession, { attach(): () => void }>();

export function protectRequestDraft(session: RequestSession, toast: ToastApi, host: Window): () => void {
  const previous = guards.get(session);
  if (previous) return previous.attach();

  let views = 0;
  let listening = false;
  let closing = false;
  let flushing = false;
  let timeout: number | undefined;
  let notice: string | undefined;
  const notify = (tone: 'info' | 'unknown', title: string, description: string) => {
    notice = toast[tone](title, { ...(notice ? { id: notice } : {}), description });
  };
  const stopTimer = () => {
    if (timeout !== undefined) host.clearTimeout(timeout);
    timeout = undefined;
  };
  const warn = () => notify('unknown', 'Request edits still need attention',
    'Keep HQ open. Return to Requests in the original project and check the draft before closing.');

  function flush() {
    if (session.state.unknown || session.state.save === 'error') {
      warn();
      return;
    }
    if (timeout === undefined) {
      // A slow operation still owns its place in the queue. Never release the
      // guard or start a replacement write just because the wait expired.
      timeout = host.setTimeout(warn, SLOW_SAVE_MS);
    }
    if (flushing || session.state.save !== 'unsaved') return;
    flushing = true;
    void session.flushPending().then(() => {
      flushing = false;
      if (session.state.save === 'unsaved' && !session.state.unknown && (closing || !views)) flush();
    }, () => { flushing = false; warn(); });
  }

  function beforeUnload(event: BeforeUnloadEvent) {
    if (session.state.save === 'saved') return;
    event.preventDefault();
    if (typeof event.returnValue === 'string') event.returnValue = 'Unsaved request edits';
    if (!closing && !session.state.unknown && session.state.save !== 'error') {
      notify('info', 'Saving request edits', 'Wait for confirmation, then close HQ again.');
    }
    closing = true;
    flush();
  }

  function changed() {
    const dirty = session.state.save !== 'saved';
    if (dirty !== listening) {
      if (dirty) host.addEventListener('beforeunload', beforeUnload);
      else host.removeEventListener('beforeunload', beforeUnload);
      listening = dirty;
    }
    if (!dirty) {
      stopTimer();
      if (closing) notify('info', 'This request has no unsaved edits', 'Close HQ again when all drafts are ready.');
      else if (notice) toast.dismiss(notice);
      closing = false;
      notice = undefined;
      if (!views) {
        unsubscribe();
        guards.delete(session);
      }
    } else if ((closing || !views) && (session.state.unknown || session.state.save === 'error')) {
      stopTimer();
      warn();
    }
  }

  const unsubscribe = session.subscribe(changed);
  const guard = {
    attach() {
      views++;
      changed();
      return () => {
        if (--views) return;
        if (session.state.save === 'saved') changed();
        else flush();
      };
    },
  };
  guards.set(session, guard);
  return guard.attach();
}
