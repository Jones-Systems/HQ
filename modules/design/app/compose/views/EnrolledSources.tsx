import { useMemo, useRef, useState, type ReactNode } from 'react';
import { Button } from '@hq/ui';
import { LOCAL_HOST_ID } from '../../../discovery/src/adapters/local-directory.ts';
import type { CachedCatalogStatus, CatalogEntryWithSource } from '../catalog-read-port.ts';
import type { DesignWorkspace } from '../workspace.ts';
import './EnrolledSources.css';

type SourceEnvironment = Awaited<ReturnType<DesignWorkspace['discoveryEnv']>>;

export const SOURCE_NOTE = 'HQ checks galleries for changes while it’s open. Reload reads the saved Gallery and Jones snapshots. To read a source now, use Settings → Projects & Jones.';

function describe(entries: readonly CatalogEntryWithSource[]) {
  let gallery = 0, jones = 0, local = 0, offline = 0, cached = 0;
  for (const entry of entries) {
    if (entry.sourceKind === 'gallery-index') gallery++;
    else if (entry.sourceKind === 'jones-project') jones++;
    else if (entry.hostId === LOCAL_HOST_ID) local++;
    else continue;
    if (entry.freshness.status === 'offline') offline++;
    else if (entry.freshness.status !== 'fresh') cached++;
  }
  return [gallery && `Gallery ${gallery}`, jones && `Jones ${jones}`, local && `Local ${local}`,
    offline && `${offline} offline`, cached && `${cached} cached`].filter(Boolean).join(' · ');
}

interface SourceProps {
  environment: SourceEnvironment;
  status: CachedCatalogStatus;
  onReload?: () => void;
  onLocalRetry?: () => void;
  children?: ReactNode;
}

/** Both surfaces observe the same projection. Reloading the inventory never scans a folder or contacts a site. */
export function EnrolledSources({ environment, status, onReload, onLocalRetry, children }: SourceProps) {
  const { readPort } = environment;
  const root = useRef<HTMLDivElement>(null);
  const entries = readPort.current();
  const summary = useMemo(() => describe(entries), [entries]);
  const [reading, setReading] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [failed, setFailed] = useState<CachedCatalogStatus>();
  const [folderError, setFolderError] = useState<CachedCatalogStatus>();
  if (!status.enrolled || !('refresh' in environment)) return null;

  const local = environment.service.getState().catalog.sources[LOCAL_HOST_ID];
  const unavailable = status.localUnavailable || (local && ['error', 'timeout', 'offline', 'partial'].includes(local.status));
  const loading = reading || status.enrolled === 'loading';
  const problem = failed === status || status.enrolled === 'unavailable' ? 'Saved sources unavailable.'
    : status.enrolled === 'partial' ? 'Some sources couldn’t be verified.' : null;
  const reload = async () => {
    setReading(true);
    setFailed(undefined);
    try {
      const next = await readPort.reload();
      if (root.current && (next.enrolled === 'ready' || next.enrolled === 'partial')) onReload?.();
    } catch { setFailed(readPort.status()); }
    finally { setReading(false); }
  };
  const retryLocal = async () => {
    setRetrying(true);
    setFolderError(undefined);
    onLocalRetry?.();
    try { await environment.refresh(); }
    catch { setFolderError(readPort.status()); }
    finally { setRetrying(false); }
  };

  return <div ref={root} className="hqe-sources" data-cache={status.cache}>
    {children}
    <span role="status">{[summary, loading ? 'Reading saved sources…' : problem].filter(Boolean).join(' · ') || 'No source projects listed'}</span>
    <Button size="sm" variant="ghost" disabled={loading} onClick={() => void reload()}>
      {problem ? 'Retry saved sources' : 'Reload saved sources'}
    </Button>
    {(unavailable || retrying || folderError === status) && <span className="hqe-retry">
      <span role="status">{retrying ? 'Checking local folder…' : status.localUnavailable ? 'Local folder unavailable.' : 'Local folder refresh incomplete.'}</span>
      <Button size="sm" variant="ghost" disabled={retrying} onClick={() => void retryLocal()}>Retry local folder</Button>
    </span>}
  </div>;
}
