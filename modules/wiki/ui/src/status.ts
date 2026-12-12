// The Wiki root shares repository status with the sidebar, footer chip and Home. Per-repository state comes from the
// index status, with the source descriptor as a fallback.

import { useEffect, useRef, useState } from 'react';
import {
  NAMESPACES,
  type IndexStatus,
  type SourceDescriptor,
  type WikiError,
  type WikiNamespace,
} from '../../contract/src/index.ts';
import type { ViewCtx } from './context.ts';
import type { StatusTone } from './feedback.ts';
import { isOutage, namespaceLabel } from './format.ts';
import { useResource, type Resource } from './load.ts';
import { indexStatusResource, sourcesResource } from './resources.ts';

export type RepoState = 'ready' | 'stale' | 'building' | 'unavailable' | 'unknown' | 'loading';

export interface RepoRow {
  readonly namespace: WikiNamespace;
  readonly label: string;
  readonly state: RepoState;
  /** Status word shown next to the shape: Ready, Stale, Indexing, Unavailable. */
  readonly word: string;
  readonly tone: StatusTone;
  readonly pageCount: number | null;
  readonly source: SourceDescriptor | null;
}

export interface OverallStatus {
  readonly word: string;
  readonly tone: StatusTone;
  readonly busy: boolean;
}

export interface WikiStatus {
  readonly sources: Resource<readonly SourceDescriptor[]>;
  readonly index: Resource<IndexStatus>;
  readonly rows: readonly RepoRow[];
  /** Initial reads or startup revalidation are pending before sources can be shown. */
  readonly loading: boolean;
  /** Something about the repositories is known (a value is shown). */
  readonly known: boolean;
  /** The Wiki is not set up or its host does not answer, and nothing has loaded: one calm "Connect" state. */
  readonly notConnected: boolean;
  readonly overall: OverallStatus;
  /** The failure of the first request that has one (a value may still be shown next to it). */
  readonly error: WikiError | null;
  /** Asks both reads again, whatever the cache holds. */
  readonly retry: () => void;
}

const WORDS: Readonly<Record<Exclude<RepoState, 'loading' | 'unknown'>, { readonly word: string; readonly tone: StatusTone }>> = {
  ready: { word: 'Ready', tone: 'ok' },
  stale: { word: 'Stale', tone: 'warning' },
  building: { word: 'Indexing', tone: 'pending' },
  unavailable: { word: 'Unavailable', tone: 'danger' },
};

// Pin resolution can look like an unavailable index. Recheck briefly so a missing repository cannot cause endless reads.
const STARTUP_RETRY_DELAYS_MS = [250, 500, 1000, 2000] as const;

function fromDescriptor(source: SourceDescriptor): RepoState {
  switch (source.freshness.graph.state) {
    case 'current':
      return 'ready';
    case 'stale':
      return 'stale';
    case 'indexing':
      return 'building';
    default:
      return 'unavailable';
  }
}

function row(namespace: WikiNamespace, sources: Resource<readonly SourceDescriptor[]>, index: Resource<IndexStatus>): RepoRow {
  const entry = index.value?.namespaces.find((candidate) => candidate.namespace === namespace) ?? null;
  const descriptor = sources.value?.find((candidate) => candidate.namespace === namespace) ?? entry?.source ?? null;
  const label = namespaceLabel(namespace);
  let state: RepoState;
  if (entry !== null) state = entry.state;
  else if (descriptor !== null) state = fromDescriptor(descriptor);
  else if (sources.status === 'loading' || index.status === 'loading') state = 'loading';
  else if (index.error !== null && isOutage(index.error)) state = 'unavailable';
  else state = 'unknown';
  const pageCount = entry === null || entry.state === 'unavailable' ? null : entry.pageCount;
  if (state === 'loading') return { namespace, label, state, word: 'Checking', tone: 'neutral', pageCount, source: descriptor };
  if (state === 'unknown') return { namespace, label, state, word: 'Unknown', tone: 'neutral', pageCount, source: descriptor };
  return { namespace, label, state, ...WORDS[state], pageCount, source: descriptor };
}

export function canBrowse(item: RepoRow): boolean {
  return item.state === 'ready' || item.state === 'stale' || (item.state === 'building' && item.source?.freshness.graph.indexedCommit != null);
}

/** Index state is local. A successful index says nothing about the last comparison with the remote. */
export function indexDetail(item: RepoRow): string {
  if (item.state === 'loading') return 'Checking this repository…';
  if (item.state === 'unavailable') return 'Check the repository in Wiki settings.';
  if (item.state === 'unknown') return 'Index status is unknown.';
  if (item.state === 'building') return canBrowse(item)
    ? 'Indexing changes. You can browse the previous index.'
    : 'Preparing the first index. Topics and search may be incomplete.';
  if (item.pageCount === 0) return 'No pages were indexed. Check the repository and branch in Wiki settings.';
  const local = item.state === 'stale' ? 'Search and links use an older index.' : '';
  const remote = item.source?.freshness.content.state === 'behind' ? 'The local copy was behind at the last remote check.' : '';
  return [local, remote].filter(Boolean).join(' ');
}

/** A deep link can mount before the host has built its index. Re-read only when a previously observed
 * index becomes usable or changes revision, never on the initial status response or a scope change. */
export function useIndexChange(ctx: ViewCtx, scope: readonly WikiNamespace[], refresh: () => void): void {
  const previous = useRef(new Map<WikiNamespace, string>());
  const rows = ctx.status?.rows ?? [];
  useEffect(() => {
    const next = new Map<WikiNamespace, string>();
    let changed = false;
    for (const row of rows) {
      if (!scope.includes(row.namespace) || row.state === 'loading') continue;
      const revision = canBrowse(row) ? row.source?.freshness.graph.indexedCommit ?? row.source?.commit ?? row.state : row.state;
      const known = previous.current.get(row.namespace);
      if (known !== undefined && known !== revision && canBrowse(row)) changed = true;
      next.set(row.namespace, revision);
    }
    previous.current = next;
    if (changed) refresh();
  }, [rows, scope, refresh]);
}

export function useWikiStatus(ctx: Pick<ViewCtx, 'service' | 'cache'>, statusVersion = 0): WikiStatus {
  const sources = useResource(sourcesResource(ctx.service), ctx.cache);
  const index = useResource(indexStatusResource(ctx.service), ctx.cache);
  const { retry: retrySources } = sources;
  const { retry: retryIndex } = index;
  const checked = useRef(0);
  const refreshing = sources.refreshing || index.refreshing;
  const pending = refreshing || sources.status === 'loading' || index.status === 'loading';
  useEffect(() => {
    // A retry during an older status read would join it and miss the completed index.
    if (pending || checked.current === statusVersion) return;
    checked.current = statusVersion;
    retrySources();
    retryIndex();
  }, [statusVersion, pending, retrySources, retryIndex]);
  const [startupRetries, setStartupRetries] = useState(0);
  const mayBeStarting = index.value?.namespaces.some(({ state }) => state === 'unavailable' || state === 'building') === true
    && sources.error === null && index.error === null;
  const retryDelay = mayBeStarting ? STARTUP_RETRY_DELAYS_MS[startupRetries] : undefined;
  const hasSourcesResponse = sources.status === 'ready';

  useEffect(() => {
    if (retryDelay === undefined || !hasSourcesResponse || refreshing) return;
    const timer = setTimeout(() => {
      setStartupRetries((count) => count + 1);
      retrySources();
      retryIndex();
    }, retryDelay);
    return () => clearTimeout(timer);
  }, [retryDelay, hasSourcesResponse, refreshing, retrySources, retryIndex]);

  const rows = NAMESPACES.map((namespace) => row(namespace, sources, index));
  const known = sources.value !== undefined || index.value !== undefined;

  const hostSilent =
    sources.value === undefined && index.value === undefined && sources.error !== null && index.error !== null && isOutage(sources.error) && isOutage(index.error);
  const notSetUp =
    index.value !== undefined &&
    index.value.namespaces.every((entry) => entry.state === 'unavailable' && entry.source === null) &&
    (sources.value === undefined || sources.value.length === 0);
  const checkingStartup = notSetUp && mayBeStarting && (retryDelay !== undefined || refreshing);
  const loading = checkingStartup || (!known && (sources.status === 'loading' || index.status === 'loading'));
  const notConnected = hostSilent || (notSetUp && !checkingStartup);

  const failing = (sources.error !== null && isOutage(sources.error)) || (index.error !== null && isOutage(index.error));
  let overall: OverallStatus;
  if (loading) overall = { word: 'Checking', tone: 'neutral', busy: true };
  else if (notConnected) overall = { word: 'Not connected', tone: 'neutral', busy: false };
  else if (failing || rows.some((item) => item.state === 'unavailable')) overall = { word: 'Unavailable', tone: 'danger', busy: false };
  else if (rows.some((item) => item.state === 'stale')) overall = { word: 'Stale', tone: 'warning', busy: false };
  else if (rows.some((item) => item.state === 'building')) overall = { word: 'Indexing', tone: 'pending', busy: true };
  else if (rows.every((item) => item.state === 'ready')) overall = { word: 'Ready', tone: 'ok', busy: false };
  else overall = { word: 'Unknown', tone: 'neutral', busy: false };

  return {
    sources,
    index,
    rows,
    loading,
    known,
    notConnected,
    overall,
    error: sources.error ?? index.error,
    retry: () => {
      retrySources();
      retryIndex();
    },
  };
}

export { WikiSetupGate, classifyWikiSetup } from './setup.ts';
export type { WikiSetup, WikiSetupGateProps } from './setup.ts';
