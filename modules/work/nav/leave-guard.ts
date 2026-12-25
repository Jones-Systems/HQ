import type { ToastApi } from '@hq/ui';
import type { WorkSession } from './session';

const NOTICE_MS = 20_000;
const guarded = new WeakSet<WorkSession>();

/**
 * Changes go to this device as they are made, but that takes a moment and can fail. Quitting, closing or reloading HQ
 * before then would lose them, so the first attempt is held and explained. Another attempt while that notice is up
 * leaves, so a device that cannot store them does not keep HQ open. The guard outlives the page: what was typed in Work
 * can still be on its way when the person has moved on to another domain.
 */
export function holdUntilStored(session: WorkSession, toast: ToastApi, host: Window = window): void {
  if (guarded.has(session)) return;
  guarded.add(session);
  const { store, drafts } = session;
  const atRisk = () => {
    const { durability, drafts: kept } = drafts.getState();
    return store.atRisk() ?? (kept.length && (durability === 'saving' || durability === 'failed') ? durability : null);
  };
  let notice: string | undefined;
  /** What that notice says. If storing them has failed since, the next attempt is held as well. */
  let told: 'saving' | 'failed' | null = null;
  host.addEventListener('beforeunload', (event) => {
    const risk = atRisk();
    if (!risk || (notice && !(told === 'saving' && risk === 'failed'))) return;
    event.preventDefault();
    told = risk;
    notice = toast.show({
      ...(notice ? { id: notice } : {}), tone: 'warning', duration: NOTICE_MS,
      title: risk === 'saving' ? 'Your last Work changes are still being stored on this device' : 'Your last Work changes could not be stored on this device',
      description: risk === 'saving' ? 'This takes a moment. Closing HQ again before this notice goes leaves without them.'
        : 'Keep HQ open until the Planner has them, or close it again to leave without them.',
      onDismiss: () => { notice = undefined; },
    });
    void store.settled().then(() => { if (notice && !atRisk()) toast.dismiss(notice); });
  });
}
