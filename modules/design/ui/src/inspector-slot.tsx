/**
 * One inspector. The chrome owns the inspector panel; a section that has something to inspect (the canvas's selection)
 * draws it into the chrome's slot instead of opening a second panel beside its own surface. Outside the chrome (a
 * harness, a test) there is no slot, and the section keeps drawing its own panel.
 */
import { createContext, useContext, useEffect } from 'react';

export interface InspectorSlot {
  /** Where the section's inspector content goes. `null` while the chrome's inspector is hidden: the section then draws none. */
  readonly element: HTMLElement | null;
  /** Says the slot has section content, so the chrome folds its own facts away. The returned function releases it. */
  readonly claim: () => () => void;
}

/** `undefined` means no chrome is hosting the section. */
export const InspectorSlotContext = createContext<InspectorSlot | undefined>(undefined);

export const useInspectorSlot = (): InspectorSlot | undefined => useContext(InspectorSlotContext);

/** Holds the slot for as long as the caller is drawing into it. */
export function useClaimInspector(slot: InspectorSlot | undefined, drawing: boolean): void {
  const element = slot?.element ?? null;
  const claim = slot?.claim;
  useEffect(() => (drawing && element !== null && claim ? claim() : undefined), [drawing, element, claim]);
}
