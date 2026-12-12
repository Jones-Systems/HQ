import { useSyncExternalStore } from 'react';
import type { DisclosureNavProps } from '@hq/ui';
import type { SocialNavigation } from '../../../../modules/social/nav/SocialDomain';
import { NAV_ITEMS as socialItems } from '../../../../modules/social/nav/routes';
import type { WikiNavigation } from '../../../../modules/wiki/ui/src/view.ts';
import type { WorkNavigation } from '../../../../modules/work/nav/WorkDomain';
import { NAV_ITEMS as workItems } from '../../../../modules/work/nav/routes';

export type SectionNavigation = WorkNavigation | SocialNavigation | WikiNavigation;

/**
 * Only the rail subscribes to the mounted module. Updating counts does not render the
 * module again, and expanding another domain never connects to its services.
 */
export function createSectionHost() {
  let current: SectionNavigation | null = null;
  const listeners = new Set<() => void>();
  const update = (value: SectionNavigation | null) => {
    current = value;
    for (const listener of listeners) listener();
  };
  return {
    present(value: SectionNavigation) {
      update(value);
      return () => { if (current === value) update(null); };
    },
    getSnapshot: () => current,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

const noSubscription = () => () => {};
const noSections = () => null;
export function useSectionNavigation(host?: ReturnType<typeof createSectionHost>) {
  return useSyncExternalStore(host?.subscribe ?? noSubscription, host?.getSnapshot ?? noSections, noSections);
}

/** A changing quantity describes the destination without renaming it or changing keyboard focus. */
export function sectionPresentation(live: SectionNavigation | null, inDrawer: boolean): DisclosureNavProps['presentation'] {
  if (live?.domain === 'work') return node => {
    const item = workItems.find(entry => entry.destination === node.destination);
    if (!item) return;
    const value = live.counts[item.page];
    const count = value && value.count > 0 ? value : undefined;
    const shortcut = inDrawer ? undefined : item.key;
    return {
      title: shortcut ? `${item.label} (${shortcut})` : item.label,
      shortcut,
      description: count?.words,
      data: item.page === 'board' ? { 'data-wk-capture-target': 'nav' } : undefined,
      trailing: count || shortcut ? <>
        {count && <span data-count={item.page}>{count.count}</span>}
        {shortcut && <kbd>{shortcut}</kbd>}
      </> : null,
    };
  };
  if (live?.domain === 'social') return node => {
    const item = socialItems.find(entry => entry.destination === node.destination);
    if (!item) return;
    if (item.group === 'later') return { description: 'Later', trailing: 'Later' };
    const value = live.counts[item.section];
    if (!value) return;
    const { count, dirty, active } = value;
    const noun = item.section === 'library' ? 'draft' : 'run';
    const status = dirty ? 'Unsaved changes' : active ? 'A run is in progress' : undefined;
    return {
      description: [count === undefined ? null : `${count} ${noun}${count === 1 ? '' : 's'}`, status].filter(Boolean).join(' · '),
      trailing: <>
        {status && <span className="shell-section-status" title={status}>{dirty ? 'Unsaved' : 'Live'}</span>}
        {count !== undefined && <span data-count={item.section}>{count}</span>}
      </>,
    };
  };
}
