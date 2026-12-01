import {
  Children, cloneElement, useCallback, useEffect, useId, useRef,
  type KeyboardEvent, type MouseEvent, type ReactElement, type ReactNode, type Ref, type RefObject,
} from 'react';
import { usePresence } from '../motion/Presence';
import { cx } from './cx';
import { useFloatingPosition, type Placement } from './floating';
import { composeHandlers, mergeRefs, useControllableState } from './internal';
import { containsWithPopovers, focusableWithin, recordPopoverAnchor } from './modal';
import { Portal } from './Portal';

interface TriggerProps {
  ref?: Ref<HTMLElement>;
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
}

export interface PopoverApi {
  /** Closes the popover; focus returns to the trigger. */
  readonly close: () => void;
}

export interface PopoverProps {
  /** The element that opens it. It receives `aria-haspopup`, `aria-expanded`, `aria-controls` and a click handler. */
  readonly trigger: ReactElement;
  /** Accessible name of the popover. */
  readonly label: string;
  readonly children: ReactNode | ((api: PopoverApi) => ReactNode);
  readonly open?: boolean;
  readonly defaultOpen?: boolean;
  readonly onOpenChange?: (open: boolean) => void;
  /** Preferred side and alignment; it flips when it does not fit. Default `bottom-start`. */
  readonly placement?: Placement;
  /** Element to focus on open; defaults to the first focusable element, then the popover itself. */
  readonly initialFocusRef?: RefObject<HTMLElement | null>;
  readonly className?: string;
}

/**
 * Non-modal popover in the Portal layer, positioned beside its trigger (flipping and sliding to stay on screen).
 * Focus moves in on open; Escape closes and returns focus to the trigger; an outside press closes without taking
 * focus from what was pressed; Tab off either end closes and returns focus to the trigger. The panel sets
 * `data-hq-overlay="open"` while it is on screen (its exit included) so native views composited above the page stay
 * out of its way, scales in from its trigger, and stays mounted (inert and hidden from assistive technology) until
 * its exit ends.
 */
export function Popover({ trigger, label, children, open: openProp, defaultOpen = false, onOpenChange, placement = 'bottom-start', initialFocusRef, className }: PopoverProps) {
  const id = useId();
  const [open, setOpen] = useControllableState<boolean>(openProp, defaultOpen, onOpenChange);
  const anchor = useRef<HTMLElement | null>(null);
  const panel = useRef<HTMLDivElement | null>(null);
  const skipRefocus = useRef(false);
  const presence = usePresence<HTMLDivElement>(open, { motion: 'popover', exitWhenIdle: true });
  const presenceRef = presence.ref;
  const setPanel = useCallback((node: HTMLDivElement | null) => {
    panel.current = node;
    presenceRef(node);
    if (node) recordPopoverAnchor(node, anchor);
  }, [presenceRef]);
  useFloatingPosition(presence.mounted, anchor, panel, { placement, offset: 6 });

  // Focus in on open; back to the trigger on close, unless the user pressed somewhere else on purpose.
  useEffect(() => {
    if (!open) return;
    const node = panel.current;
    if (node) (initialFocusRef?.current ?? focusableWithin(node)[0] ?? node).focus();
    return () => {
      if (skipRefocus.current) { skipRefocus.current = false; return; }
      const active = document.activeElement;
      if (!active || active === document.body || panel.current?.contains(active)) anchor.current?.focus();
    };
  }, [open, initialFocusRef]);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || containsWithPopovers(panel.current, target) || anchor.current?.contains(target)) return;
      skipRefocus.current = true;
      setOpen(false);
    };
    document.addEventListener('pointerdown', outside, true);
    return () => document.removeEventListener('pointerdown', outside, true);
  }, [open, setOpen]);

  const onPanelKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); return; }
    if (event.key !== 'Tab' || !panel.current) return;
    const items = focusableWithin(panel.current);
    const first = items[0] ?? panel.current;
    const last = items[items.length - 1] ?? panel.current;
    const current = document.activeElement;
    if ((!event.shiftKey && current === last) || (event.shiftKey && (current === first || current === panel.current))) {
      event.preventDefault();
      setOpen(false);
    }
  };

  const child = Children.only(trigger) as ReactElement<TriggerProps>;
  const theirs = child.props;
  const opener = cloneElement(child, {
    ref: mergeRefs(theirs.ref, anchor),
    'aria-haspopup': 'dialog',
    'aria-expanded': open,
    'aria-controls': open ? id : undefined,
    onClick: composeHandlers(theirs.onClick, () => setOpen(!open)),
    onKeyDown: composeHandlers(theirs.onKeyDown, (event) => {
      if (event.key === 'Escape' && open) { event.preventDefault(); setOpen(false); }
    }),
  } as Partial<TriggerProps>);

  const api: PopoverApi = { close: () => setOpen(false) };
  return (
    <>
      {opener}
      {presence.mounted && (
        <Portal>
          <div ref={setPanel} {...presence.props} id={id} role="dialog" aria-label={label} tabIndex={-1}
            className={cx('hq-popover', 'hq-floating', className)} data-hq-overlay="open" data-hq-layer="popover"
            inert={!open || undefined} aria-hidden={!open || undefined} onKeyDown={onPanelKeyDown}>
            {typeof children === 'function' ? children(api) : children}
          </div>
        </Portal>
      )}
    </>
  );
}
