import { Suspense, useDeferredValue, useSyncExternalStore, type ReactNode } from 'react';

// A static render has no follow-up commit. Let its Suspense boundary await
// the actual section, even when the renderer also has access to a DOM.
const subscribe = () => () => {};
const interactive = () => false;
const prerendering = () => true;

/**
 * Commit a neutral loading view on entry, then reveal the new content as
 * soon as its code and reads are ready. Key this boundary to the destination
 * so switching projects cannot leave the previous content interactive.
 */
export function Opening({ children, fallback, visited = false }: {
  children: ReactNode; fallback: ReactNode; visited?: boolean;
}) {
  const isStatic = useSyncExternalStore(subscribe, interactive, prerendering);
  const showContent = useDeferredValue(true, isStatic || visited);
  return <Suspense fallback={fallback}>{showContent ? children : fallback}</Suspense>;
}
