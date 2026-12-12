import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from 'react';

const FOCUSABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
  'textarea:not([disabled])', 'iframe', '[tabindex]:not([tabindex="-1"])', '[contenteditable="true"]',
].join(',');

type PanelRef = RefObject<HTMLElement | null>;
export const ModalParent = createContext<PanelRef | null>(null);

interface ModalLayer { panel: HTMLElement; parent: PanelRef | null }
const layers = new WeakMap<Document, ModalLayer[]>();

function ownsFocus(panel: HTMLElement) {
  return layers.get(panel.ownerDocument)?.at(-1)?.panel === panel;
}

/** A child may live in a portal next to its parent, or mount in the same commit before the parent's effect. */
function registerModal(panel: HTMLElement, panelRef: PanelRef, parent: PanelRef | null) {
  const doc = panel.ownerDocument;
  const stack = layers.get(doc) ?? [];
  layers.set(doc, stack);
  const layer = { panel, parent };
  const child = stack.findIndex(entry => entry.parent === panelRef || panel.contains(entry.panel));
  stack.splice(child < 0 ? stack.length : child, 0, layer);
  function sync() {
    const active = stack.at(-1)?.panel;
    // Never put an inline child inside an inert ancestor. Portal siblings can be suspended completely.
    for (const entry of stack) entry.panel.toggleAttribute('inert', !!active && !entry.panel.contains(active));
  }
  sync();
  return () => {
    stack.splice(stack.indexOf(layer), 1);
    panel.removeAttribute('inert');
    sync();
    if (!stack.length) layers.delete(doc);
  };
}

const popoverAnchors = new WeakMap<HTMLElement, RefObject<HTMLElement | null>>();

export function recordPopoverAnchor(panel: HTMLElement, anchor: RefObject<HTMLElement | null>): void {
  popoverAnchors.set(panel, anchor);
}

/** Follows the actual trigger chain for portals, including nested popovers. */
export function containsWithPopovers(root: HTMLElement | null, target: Node): boolean {
  if (!root) return false;
  let current: Node | null = target;
  while (current !== null) {
    if (root.contains(current)) return true;
    const panel: HTMLElement | null = current instanceof Element ? current.closest<HTMLElement>('[data-hq-layer="popover"]') : null;
    if (!panel || panel.inert || panel.getAttribute('aria-hidden') === 'true') return false;
    current = popoverAnchors.get(panel)?.current ?? null;
  }
  return false;
}

export function focusableWithin(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE))
    .filter((el) => el.tabIndex >= 0 && !el.closest('[inert], [hidden]'));
}

/**
 * Focus management shared by Dialog and Sheet. Focus moves in while `open`, focus that escapes is pulled back, and
 * it returns to the element that had it before opening as soon as `open` turns false (not when an exit animation
 * ends). Capture the opener before a child's autoFocus runs in the commit. The returned generation identifies
 * the opening even if the previous panel is still animating out.
 */
export function useModalFocus(open: boolean, panelRef: RefObject<HTMLElement | null>, initialFocusRef?: RefObject<HTMLElement | null>): number {
  const parent = useContext(ModalParent);
  const initial = useRef(initialFocusRef);
  initial.current = initialFocusRef;
  const [previous, setOpening] = useState({ open: false, generation: 0, opener: null as HTMLElement | null });
  let opening = previous;
  if (open !== previous.open) {
    const active = open && typeof document !== 'undefined' ? document.activeElement : null;
    opening = { open, generation: previous.generation + Number(open), opener: active instanceof HTMLElement ? active : null };
    setOpening(opening);
  }
  const { opener, generation } = opening;

  useLayoutEffect(() => {
    if (!open) return;
    const panel = panelRef.current;
    if (!panel) return;
    const release = registerModal(panel, panelRef, parent);
    const doc = panel.ownerDocument;
    if (ownsFocus(panel)) (initial.current?.current ?? focusableWithin(panel)[0] ?? panel).focus();
    const keepFocus = (event: FocusEvent) => {
      if (ownsFocus(panel) && event.target instanceof Node && !containsWithPopovers(panel, event.target)) {
        (focusableWithin(panel)[0] ?? panel).focus();
      }
    };
    doc.addEventListener('focusin', keepFocus);
    return () => {
      doc.removeEventListener('focusin', keepFocus);
      release();
    };
  }, [open, panelRef, parent]);

  // React can restore the previous selection during deletion. Wait for the DOM
  // commit before returning focus, and respect a new destination's own focus.
  useEffect(() => {
    if (!open || !opener) return;
    const panel = panelRef.current;
    return () => {
      const active = document.activeElement;
      if (opener.isConnected && (!active || active === document.body || containsWithPopovers(panel, active))) {
        opener.focus({ preventScroll: true });
      }
    };
  }, [open, opener, panelRef]);
  return generation;
}

/**
 * Escape closes (unless a nested widget already handled it and marked it defaultPrevented) and Tab cycles inside
 * the panel. Returns true when the key was consumed.
 */
export function handleModalKeyDown(event: ReactKeyboardEvent<HTMLElement>, panel: HTMLElement | null, close: () => void): boolean {
  if (!panel || !ownsFocus(panel)) return false;
  if (event.key === 'Escape') {
    if (event.defaultPrevented) return true;
    event.stopPropagation();
    close();
    return true;
  }
  if (event.key !== 'Tab' || event.defaultPrevented) return false;
  const items = focusableWithin(panel);
  if (items.length === 0) { event.preventDefault(); return true; }
  const first = items[0]!;
  const last = items[items.length - 1]!;
  const current = document.activeElement;
  if (event.shiftKey && (current === first || current === panel)) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && current === last) { event.preventDefault(); first.focus(); }
  return true;
}
