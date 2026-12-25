import { useCallback, useEffect, useRef, useState } from 'react';
import type { SourceStatus } from '@hq/contracts/catalog';
import type { JonesStatus } from '@hq/contracts/jones-code';
import { readStatus } from './read-status';

type ReadState = 'missing' | 'loading' | 'current' | 'failed';
type ReadResult<T> = { ok: true; value: T } | { ok: false };

function useStatusRead<T>(read: () => Promise<ReadResult<T>> | undefined) {
  const [value, setValue] = useState<T>();
  const [state, setState] = useState<ReadState>('loading');
  const generation = useRef(0);
  const accept = useCallback((next: T) => {
    ++generation.current;
    setValue(next);
    setState('current');
  }, []);
  const refresh = useCallback(async () => {
    const current = ++generation.current;
    const result = await readStatus(async () => (await read()) ?? null);
    if (current !== generation.current) return;
    if (result?.ok) accept(result.value);
    else if (result === null) { setValue(undefined); setState('missing'); }
    else setState('failed');
    return result;
  }, [read, accept]);
  useEffect(() => {
    void refresh();
    window.addEventListener('hq-sources-changed', refresh);
    return () => { ++generation.current; window.removeEventListener('hq-sources-changed', refresh); };
  }, [refresh]);
  return { value, state, refresh, accept };
}

const readSources = () => window.hqServices?.sources?.call('status', {});
const readJones = () => window.hqServices?.jonesCode?.call('jonesCode.status', {});

/** Each bridge keeps its last read independently. A failure never turns a saved source into an empty list. */
export function useProjectStatus() {
  const catalog = useStatusRead<readonly SourceStatus[]>(readSources);
  const connection = useStatusRead<JonesStatus>(readJones);
  // An unchanged gallery still has a newer "Last checked" date to show.
  useEffect(() => {
    window.addEventListener('hq-sources-confirmed', catalog.refresh);
    return () => window.removeEventListener('hq-sources-confirmed', catalog.refresh);
  }, [catalog.refresh]);
  const refresh = useCallback(async () => {
    const [sources, jones] = await Promise.all([catalog.refresh(), connection.refresh()]);
    return { sources, jones };
  }, [catalog.refresh, connection.refresh]);
  return {
    catalog, connection, refresh,
    sources: catalog.value, jones: connection.value,
    loading: catalog.state === 'loading' || connection.state === 'loading',
  };
}
export type ProjectStatus = ReturnType<typeof useProjectStatus>;
