import { useEffect, useRef, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
  'textarea:not([disabled])', 'iframe', '[tabindex]:not([tabindex="-1"])', '[contenteditable="true"]',
].join(',');

export function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter((el) => el.tabIndex >= 0 && !el.closest('[inert], [hidden]'));
}

/**
 * Focus management shared by Dialog and Sheet. Focus moves in while `open`, focus that escapes is pulled back, and
 * it returns to the element that had it before opening as soon as `open` turns false (not when an exit animation
 * ends). Call it during render and pass the result's `recordOpener` first: a child's autoFocus moves focus before
 * effects run, so the opener must be read before commit.
 */
export function useModalFocus(open: boolean, panelRef: RefObject<HTMLElement | null>, initialFocusRef?: RefObject<HTMLElement | null>): void {
  const openerRef = useRef<HTMLElement | null>(null);
  if (open && !panelRef.current) openerRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;

  useEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const opener = openerRef.current;
    (initialFocusRef?.current ?? focusableWithin(panel)[0] ?? panel).focus();
    const keepFocus = (event: FocusEvent) => {
      // A popover opened from inside the panel lives in the Portal layer: focus that moves into it is not an escape.
      if (event.target instanceof Element && event.target.closest('[data-hq-layer="popover"]')) return;
      if (event.target instanceof Node && !panel.contains(event.target)) (focusableWithin(panel)[0] ?? panel).focus();
    };
    document.addEventListener('focusin', keepFocus);
    return () => {
      document.removeEventListener('focusin', keepFocus);
      if (opener?.isConnected) opener.focus();
    };
  }, [open, initialFocusRef, panelRef]);
}

/**
 * Escape closes (unless a nested widget already handled it and marked it defaultPrevented) and Tab cycles inside
 * the panel. Returns true when the key was consumed.
 */
export function handleModalKeyDown(event: ReactKeyboardEvent<HTMLElement>, panel: HTMLElement | null, close: () => void): boolean {
  if (event.key === 'Escape') {
    if (event.defaultPrevented) return true;
    event.stopPropagation();
    close();
    return true;
  }
  if (event.key !== 'Tab' || !panel) return false;
  const items = focusableWithin(panel);
  if (items.length === 0) { event.preventDefault(); return true; }
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const current = document.activeElement;
  if (event.shiftKey && (current === first || current === panel)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && current === last) { event.preventDefault(); first.focus(); }
  return true;
}
