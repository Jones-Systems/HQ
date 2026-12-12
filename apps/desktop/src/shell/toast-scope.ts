import { useEffect, useRef } from 'react';
import { toastStore, type ToastRecord, type ToastStore } from '@hq/ui';
import type { DomainId } from '@hq/contracts';

/**
 * Toasts belong to the place that raised them. One viewport serves the whole shell, so without this a Work result
 * would still be on screen, with its timer running, after the user has moved to Social. Each toast is tagged with the
 * domain that was showing when it first appeared (or was last updated), and leaving that domain clears the ones that
 * only make sense there.
 *
 * Kept on purpose: toasts raised while Settings was open (Settings is not a domain and outlives the switch), toasts
 * that hold an unconfirmed result or work in progress (`unknown`, `loading`), toasts with an action the user may still
 * need (Undo, Retry, Check), and the shell's own ones. A toast the tracker never saw is never cleared.
 */
const SHELL_OWNED = ['hq-appearance', 'hq-onboarding-hidden'] as const;

export function staysAcrossDomains(record: Pick<ToastRecord, 'id' | 'tone' | 'action'>): boolean {
  return SHELL_OWNED.includes(record.id as (typeof SHELL_OWNED)[number]) || record.tone === 'unknown' || record.tone === 'loading' || record.action !== undefined;
}

export type ToastScope = DomainId | 'settings';

export interface ToastScopeTracker {
  /** The scope toasts that appear from now on belong to. */
  setScope(scope: ToastScope): void;
  /** Dismiss the toasts of every other domain that do not stay. Returns how many it cleared. */
  leave(domain: DomainId): number;
  stop(): void;
}

export function trackToastScope(initial: ToastScope, store: ToastStore = toastStore): ToastScopeTracker {
  let scope = initial;
  const tags = new Map<string, { readonly scope: ToastScope | 'before'; readonly revision: number }>();
  /** Toasts already showing when tracking starts have no known origin: they are left to their own timers. */
  for (const record of store.getSnapshot()) tags.set(record.id, { scope: 'before', revision: record.revision });
  const tag = () => {
    const live = new Set<string>();
    for (const record of store.getSnapshot()) {
      live.add(record.id);
      const seen = tags.get(record.id);
      if (!seen || seen.revision !== record.revision) tags.set(record.id, { scope, revision: record.revision });
    }
    for (const id of [...tags.keys()]) if (!live.has(id)) tags.delete(id);
  };
  const unsubscribe = store.subscribe(tag);
  return {
    setScope(next) { scope = next; },
    leave(domain) {
      tag();
      let cleared = 0;
      for (const record of store.getSnapshot()) {
        const owner = tags.get(record.id)?.scope;
        if (owner === undefined || owner === 'before' || owner === 'settings' || owner === domain || staysAcrossDomains(record)) continue;
        store.dismiss(record.id, 'programmatic');
        cleared += 1;
      }
      return cleared;
    },
    stop: unsubscribe,
  };
}

/** Tags toasts with the showing domain and clears the previous domain's transient ones when the domain changes. */
export function useToastScope(domain: DomainId, settingsOpen: boolean, store: ToastStore = toastStore): void {
  const scope: ToastScope = settingsOpen ? 'settings' : domain;
  const tracker = useRef<ToastScopeTracker | null>(null);
  const scopeRef = useRef(scope);
  scopeRef.current = scope;
  // Set during render, so a toast a module raises while it mounts already belongs to the new domain.
  tracker.current?.setScope(scope);
  useEffect(() => {
    const created = trackToastScope(scopeRef.current, store);
    tracker.current = created;
    return () => { created.stop(); tracker.current = null; };
  }, [store]);
  const shownDomain = useRef(domain);
  useEffect(() => {
    if (shownDomain.current === domain) return;
    shownDomain.current = domain;
    tracker.current?.leave(domain);
  }, [domain]);
}
