import { Suspense, useDeferredValue, type ReactNode } from 'react';

/**
 * Commit a neutral loading view on entry, then reveal the new content as
 * soon as its code and reads are ready. Key this boundary to the destination
 * so switching projects cannot leave the previous content interactive.
 */
export function Opening({ children, fallback }: { children: ReactNode; fallback: ReactNode }) {
  const showContent = useDeferredValue(true, false);
  return <Suspense fallback={fallback}>{showContent ? children : fallback}</Suspense>;
}
