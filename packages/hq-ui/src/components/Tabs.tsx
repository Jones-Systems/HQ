import { useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { animateElement } from '../motion/motion';
import { cx } from './cx';

export interface TabItem {
  readonly id: string;
  readonly label: ReactNode;
  readonly panel: ReactNode;
}

export interface TabsProps {
  /** Accessible name of the tab list. */
  readonly label: string;
  readonly tabs: readonly TabItem[];
  /** Controlled selection. Omit it to let the component own the selection, starting at `defaultSelectedId`. */
  readonly selectedId?: string;
  readonly defaultSelectedId?: string;
  readonly onSelectedChange?: (id: string) => void;
  /** `automatic`: selection follows focus. `manual`: arrows move focus; Enter or Space selects. */
  readonly activation?: 'automatic' | 'manual';
  readonly className?: string;
}

interface Place { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

/**
 * WAI-ARIA tabs: one tab stop, ArrowLeft/ArrowRight wrap, Home/End jump; the selected panel is reachable with Tab.
 * When the browser can measure the tabs, the selected fill is one indicator element that glides to the new tab
 * (`transform` only, so it never reflows; nothing moves under reduced motion). Until then, and in environments
 * without layout, the selected tab draws its own fill exactly as before.
 */
export function Tabs({ label, tabs, selectedId, defaultSelectedId, onSelectedChange, activation = 'automatic', className }: TabsProps) {
  const id = useId();
  const [ownSelection, setOwnSelection] = useState(defaultSelectedId ?? tabs[0]?.id);
  const selected = selectedId ?? ownSelection;
  const [focusedId, setFocusedId] = useState<string | undefined>(undefined);
  const tabRefs = useRef(new Map<string, HTMLButtonElement>());
  const listRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  const placed = useRef<Place | null>(null);
  const order = JSON.stringify(tabs.map((tab) => tab.id));

  // Place the indicator under the selected tab; glide there when the selection or the set of tabs changed (a resize only re-places it).
  useLayoutEffect(() => {
    const list = listRef.current;
    const indicator = indicatorRef.current;
    if (!list || !indicator) return;
    const place = (animate: boolean) => {
      const tab = selected === undefined ? undefined : tabRefs.current.get(selected);
      if (!tab || tab.offsetWidth === 0) { delete list.dataset.hqIndicator; placed.current = null; return; }
      const next: Place = { x: tab.offsetLeft, y: tab.offsetTop, w: tab.offsetWidth, h: tab.offsetHeight };
      const before = placed.current;
      indicator.style.setProperty('--hq-tab-x', `${next.x}px`);
      indicator.style.setProperty('--hq-tab-y', `${next.y}px`);
      indicator.style.setProperty('--hq-tab-w', `${next.w}px`);
      indicator.style.setProperty('--hq-tab-h', `${next.h}px`);
      list.dataset.hqIndicator = 'true';
      placed.current = next;
      if (animate && before && (before.x !== next.x || before.w !== next.w)) {
        animateElement(indicator, [
          { transform: `translate(${before.x}px, ${next.y}px) scaleX(${before.w / next.w})` },
          { transform: `translate(${next.x}px, ${next.y}px) scaleX(1)` },
        ], { duration: 'base', easing: 'standard' });
      }
    };
    place(true);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => place(false)) : null;
    observer?.observe(list);
    for (const tab of tabRefs.current.values()) observer?.observe(tab);
    return () => observer?.disconnect();
  }, [selected, order]);

  const select = (tabId: string) => {
    if (selectedId === undefined) setOwnSelection(tabId);
    onSelectedChange?.(tabId);
  };
  const stop = focusedId ?? selected;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = tabs.findIndex((tab) => tab.id === (focusedId ?? selected));
    const last = tabs.length - 1;
    const next = event.key === 'ArrowRight' ? (index >= last ? 0 : index + 1)
      : event.key === 'ArrowLeft' ? (index <= 0 ? last : index - 1)
        : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1;
    if (next === -1) return;
    event.preventDefault();
    const target = tabs[next]!;
    setFocusedId(target.id);
    tabRefs.current.get(target.id)?.focus();
    if (activation === 'automatic') select(target.id);
  };

  return (
    <div className={cx('hq-tabs', className)}>
      <div ref={listRef} role="tablist" aria-label={label} className="hq-tablist" onKeyDown={onKeyDown}>
        <span ref={indicatorRef} className="hq-tab-indicator" aria-hidden="true" />
        {tabs.map((tab) => (
          <button
            key={tab.id}
            ref={(node) => { if (node) tabRefs.current.set(tab.id, node); else tabRefs.current.delete(tab.id); }}
            type="button"
            role="tab"
            id={`${id}-tab-${tab.id}`}
            aria-selected={tab.id === selected}
            aria-controls={`${id}-panel-${tab.id}`}
            tabIndex={tab.id === stop ? 0 : -1}
            className="hq-tab"
            onClick={() => { setFocusedId(tab.id); select(tab.id); }}
            onBlur={(event) => {
              // Leaving the tab list returns the single tab stop to the selected tab.
              if (!event.currentTarget.parentElement?.contains(event.relatedTarget as Node | null)) setFocusedId(undefined);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          role="tabpanel"
          id={`${id}-panel-${tab.id}`}
          aria-labelledby={`${id}-tab-${tab.id}`}
          hidden={tab.id !== selected}
          tabIndex={0}
          className="hq-tabpanel"
        >
          {tab.panel}
        </div>
      ))}
    </div>
  );
}
