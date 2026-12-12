import { useEffect, useRef } from 'react';
import type { DataSource } from '../services/data-source-status';
import { useDataSources } from './DataSources';

/** A completed check publishes to the shell. Leaving the category stops a batch before its next request. */
export function useSourceCheck() {
  const { check } = useDataSources();
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  return async (source: DataSource) => mounted.current ? check(source) : undefined;
}
