import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * A retry action that shows it is working. While the read is in flight `checking` is true and further activations
 * are ignored, so one tap of Try again is one read and the control says "Checking…" instead of looking dead.
 */
export function useRetry(run: () => Promise<unknown>): { readonly checking: boolean; readonly retry: () => void } {
  const [checking, setChecking] = useState(false);
  const busy = useRef(false);
  const mounted = useRef(true);
  const latest = useRef(run);
  latest.current = run;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const retry = useCallback(() => {
    if (busy.current) return;
    busy.current = true;
    setChecking(true);
    let started: Promise<unknown>;
    try { started = Promise.resolve(latest.current()); } catch (error) { started = Promise.reject(error); }
    void started
      .catch(() => undefined)
      .finally(() => { busy.current = false; if (mounted.current) setChecking(false); });
  }, []);
  return { checking, retry };
}
