// "On this page": the h2/h3 outline of a parsed page. Activating an item scrolls to its heading (smoothly, or at once
// under reduced motion) and the section being read is highlighted as the reader scrolls.

import { createElement as h, useCallback, useEffect, useMemo, useState, type ReactElement, type RefObject } from 'react';
import type { OutlineItem } from './reader-model.ts';

/** The OS preference or the shell's override (`<html data-hq-motion="reduce">`). */
export function reducedMotion(): boolean {
  try {
    if (document.documentElement.getAttribute('data-hq-motion') === 'reduce') return true;
    return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

const headingIn = (scope: HTMLElement, id: string): HTMLElement | null => scope.querySelector<HTMLElement>(`[id="${id}"]`);

/**
 * The id of the last heading at or above the reading line (the top third of the scroller), or null above the first.
 * Read the current positions by binary search so a large jump can skip any number of headings.
 */
function useActiveHeading(ids: readonly string[], scope: RefObject<HTMLElement | null>): readonly [string | null, (id: string) => void] {
  const [active, setActive] = useState<string | null>(null);
  useEffect(() => {
    const root = scope.current;
    const scroller = root?.closest<HTMLElement>('.wiki-scroll');
    if (!root || !scroller || ids.length === 0) return undefined;
    const included = new Set(ids);
    const headings = Array.from(root.querySelectorAll<HTMLElement>('.wiki-parsed .wiki-heading[id]'))
      .filter((element) => included.has(element.id));
    const update = (): void => {
      if (scroller.clientHeight === 0) return;
      const line = scroller.getBoundingClientRect().top + scroller.clientHeight / 3;
      let start = 0;
      let end = headings.length;
      while (start < end) {
        const middle = Math.floor((start + end) / 2);
        if (headings[middle]!.getBoundingClientRect().top <= line) start = middle + 1;
        else end = middle;
      }
      const bottom = scroller.scrollTop > 0 && scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 1;
      setActive(headings[bottom ? headings.length - 1 : start - 1]?.id ?? null);
    };
    update();
    scroller.addEventListener('scroll', update, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(scroller);
    observer?.observe(root);
    return () => {
      scroller.removeEventListener('scroll', update);
      observer?.disconnect();
    };
  }, [ids, scope]);
  return [active, setActive];
}

export function Outline(props: { readonly items: readonly OutlineItem[]; readonly scope: RefObject<HTMLElement | null> }): ReactElement | null {
  const { items, scope } = props;
  const ids = useMemo(() => items.map((item) => item.id), [items]);
  const [active, setActive] = useActiveHeading(ids, scope);
  const go = useCallback(
    (id: string) => {
      const root = scope.current;
      const target = root === null ? null : headingIn(root, id);
      if (target === null) return;
      target.scrollIntoView?.({ behavior: reducedMotion() ? 'auto' : 'smooth', block: 'start' });
      // Keyboard users land on the heading; the scroll above already moved the page.
      target.focus({ preventScroll: true });
      setActive(id);
    },
    [scope, setActive],
  );
  if (items.length === 0) return null;
  return h(
    'nav',
    { className: 'wiki-outline', 'aria-label': 'On this page' },
    h('h3', { className: 'wiki-rail-title' }, 'On this page'),
    h(
      'ol',
      { className: 'wiki-outline-list', onKeyDown: (event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return;
        const links = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('.wiki-outline-link'));
        const index = links.findIndex((link) => link === event.target);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? links.length - 1
          : event.key === 'ArrowDown' ? index + 1 : event.key === 'ArrowUp' ? index - 1 : null;
        if (index < 0 || next === null) return;
        event.preventDefault();
        links[next]?.focus();
      } },
      items.map((item) =>
        h(
          'li',
          { key: item.id, className: 'wiki-outline-item', 'data-level': item.level },
          h(
            'button',
            {
              type: 'button',
              className: 'wiki-outline-link',
              'data-target': item.id,
              'aria-current': active === item.id ? 'location' : undefined,
              onClick: () => go(item.id),
            },
            item.text,
          ),
        ),
      ),
    ),
  );
}
