import { useCallback, useRef, useState, type MutableRefObject, type Ref, type RefCallback, type SyntheticEvent } from 'react';

/** Assigns one node to several refs (callback or object). */
export function mergeRefs<T>(...refs: readonly (Ref<T> | undefined)[]): RefCallback<T> {
  return (node) => {
    const detach: (() => void)[] = [];
    for (const ref of refs) {
      if (typeof ref === 'function') {
        const cleanup = ref(node);
        if (node !== null) detach.push(typeof cleanup === 'function' ? cleanup : () => { ref(null); });
      } else if (ref) {
        const objectRef = ref as MutableRefObject<T | null>;
        objectRef.current = node;
        if (node !== null) detach.push(() => { objectRef.current = null; });
      }
    }
    if (node !== null) return () => { for (const cleanup of detach) cleanup(); };
  };
}

/** Runs the caller's handler first, then ours unless the caller prevented the default. */
export function composeHandlers<E extends SyntheticEvent>(theirs: ((event: E) => void) | undefined, ours: (event: E) => void): (event: E) => void {
  return (event) => {
    theirs?.(event);
    if (!event.defaultPrevented) ours(event);
  };
}

/** Controlled when `value` is given, otherwise owned and started at `defaultValue`. */
export function useControllableState<T>(value: T | undefined, defaultValue: T, onChange?: (next: T) => void): readonly [T, (next: T) => void] {
  const [own, setOwn] = useState(defaultValue);
  const controlled = value !== undefined;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const current = controlled ? value : own;
  const currentRef = useRef(current);
  currentRef.current = current;
  const set = useCallback((next: T) => {
    if (Object.is(next, currentRef.current)) return;
    if (!controlled) setOwn(next);
    onChangeRef.current?.(next);
  }, [controlled]);
  return [current, set];
}

/** Elements inside `root` that Tab can reach, in DOM order. */
export const TABBABLE = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
  'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])', '[contenteditable="true"]',
].join(',');
