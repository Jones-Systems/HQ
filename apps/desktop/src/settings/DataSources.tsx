import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { readStatus } from './read-status';
import { notifyWikiChanges } from './wiki-changes';
import type { WikiAdminStatus } from '@hq/contracts/wiki-admin';
import type { ServiceConfigTransport, ServiceDomain } from '@hq/contracts/services';
import { validateIndexStatus } from '../../../../modules/wiki/contract/src/index';
import { probePlanner } from '../../../../modules/work/live/health';
import { CHECKING, plannerHealthStatus, NOT_CHECKED, UNAVAILABLE, WIKI_NOT_CHECKED, serviceStatus, type DataSource, type SourceStatus } from '../services/data-source-status';
import { describe, observedStatus, useObservedSnapshot, useStatusNow, type Observation, type ObservedStatusStore, type SourceWording } from '../services/observed-status';
const initial: Record<DataSource, SourceStatus> = { social: CHECKING, work: CHECKING, wiki: WIKI_NOT_CHECKED };
const SOURCES = ['social', 'work', 'wiki'] as const;
/** While the Wiki reports an index being built, its status is read again this often, so a finished build is noticed. */
export const WIKI_REREAD_MS = 8_000;
/**
 * Bound on those re-reads, about five minutes. After it the polling stops and "Indexing" can stay on screen; it starts again
 * only when the index state leaves and re-enters Indexing. A recheck or a Wiki visit still reads once, but does not restart it.
 */
const WIKI_REREAD_LIMIT = 40;
/** The Wiki domain asks for a fresh read of its index state when it opens. */
export const WIKI_VISIT_EVENT = 'hq-wiki-status-stale';

/** The Wiki's per-namespace index states from the native host, or `undefined` when its status call failed. */
async function readWikiStates(recheck = false): Promise<{
  states: readonly string[]; admin?: WikiAdminStatus;
} | undefined> {
  try {
    const services = window.hqServices;
    if (services?.wikiAdmin) {
      const response = await services.wikiAdmin.call(recheck ? 'recheck' : 'status', {});
      return response.ok ? { states: response.value.sources.map(source => source.state), admin: response.value } : undefined;
    }
    const response = await services?.wiki?.indexStatus();
    const result = response?.ok ? validateIndexStatus(response.value) : undefined;
    return result?.ok ? { states: result.value.namespaces.map(source => source.state) } : undefined;
  } catch { return undefined; }
}
/** `statuses` are already described: configuration here, observations from the shared observed-status store. */
type Sources = { statuses: Record<DataSource, SourceWording>;
  /** A different address is saved and waits for the next start; everything else here is about the address in use. */
  restart: Readonly<Partial<Record<ServiceDomain, boolean>>>; busy: boolean; check: (source: DataSource) => Promise<SourceWording | undefined>; reload: (changed?: ServiceDomain) => void };
const Context = createContext<Sources | null>(null);
export function DataSourcesProvider({ children, config = window.hqServices?.config, store = observedStatus }: { children: ReactNode; config?: ServiceConfigTransport; store?: ObservedStatusStore }) {
  // Configuration (or a check in progress) per source. What traffic and checks observed lives in `store`.
  const [configured, setConfigured] = useState(initial);
  const [restart, setRestart] = useState<Sources['restart']>({});
  const [busy, setBusy] = useState(false);
  const activeCheck = useRef<DataSource | null>(null);
  const generation = useRef({ social: 0, work: 0, wiki: 0 });
  const alive = useRef(true);
  const observed = useObservedSnapshot(store);
  // A saved address has no identity in the renderer. Do not carry a previous address's observation across a save.
  const [previousAddress, setPreviousAddress] = useState<Partial<Record<ServiceDomain, Observation | null>>>({});
  const now = useStatusNow(store);
  const statuses = useMemo(() => Object.fromEntries(SOURCES.map(source => {
    const previous = source !== 'wiki' && previousAddress[source] === observed[source];
    return [source, describe(source, { config: configured[source], observed: previous ? null : observed[source], now })];
  })) as Record<DataSource, SourceWording>, [configured, observed, previousAddress, now]);
  const reload = (changed?: ServiceDomain) => {
    if (changed) {
      const before = store.getSnapshot()[changed];
      setPreviousAddress(previous => ({ ...previous, [changed]: before }));
      setConfigured(previous => ({ ...previous, [changed]: CHECKING }));
    }
    window.dispatchEvent(new Event('hq-connections-changed'));
  };
  const lastWiki = useRef<WikiAdminStatus | undefined>(undefined);
  const loadWiki = useCallback(async () => {
    const current = ++generation.current.wiki;
    const wiki = await readStatus(readWikiStates);
    if (alive.current && current === generation.current.wiki) {
      if (wiki?.admin) lastWiki.current = wiki.admin;
      store.recordWiki(wiki?.states);
    }
  }, [store]);
  useEffect(() => {
    alive.current = true;
    const loadService = async (source: ServiceDomain) => {
      const current = ++generation.current[source];
      const saved = await readStatus(async () => config?.status(source));
      if (alive.current && current === generation.current[source]) {
        setConfigured(previous => ({ ...previous, [source]: serviceStatus(saved) }));
        setRestart(previous => ({ ...previous, [source]: saved?.restart === true }));
      }
    };
    const load = (event?: Event) => {
      if (event instanceof CustomEvent && event.detail?.wikiObserved) return;
      for (const source of ['social', 'work'] as const) void loadService(source);
      void loadWiki();
    };
    load();
    window.addEventListener('hq-connections-changed', load);
    return () => {
      alive.current = false;
      for (const source of SOURCES) ++generation.current[source];
      window.removeEventListener('hq-connections-changed', load);
    };
  }, [config, loadWiki]);
  // The Wiki builds its index in the background and nothing tells the shell when it finishes, so while it says "Indexing"
  // the shell reads it again. Opening the Wiki asks for the same fresh read.
  const indexing = observed.wiki?.states?.includes('indexing') ?? false;
  useEffect(() => {
    let reading = false;
    const visit = () => {
      if (reading || activeCheck.current === 'wiki') return;
      reading = true;
      void loadWiki().finally(() => { reading = false; });
    };
    window.addEventListener(WIKI_VISIT_EVENT, visit);
    let attempts = 0;
    const timer = indexing ? window.setInterval(() => { if (++attempts > WIKI_REREAD_LIMIT) { window.clearInterval(timer); return; } visit(); }, WIKI_REREAD_MS) : undefined;
    return () => { window.removeEventListener(WIKI_VISIT_EVENT, visit); if (timer !== undefined) window.clearInterval(timer); };
  }, [indexing, loadWiki]);
  const check = async (source: DataSource): Promise<SourceWording | undefined> => {
    if (activeCheck.current !== null || !alive.current) return;
    activeCheck.current = source;
    setBusy(true);
    const current = ++generation.current[source];
    const valid = () => alive.current && current === generation.current[source] && activeCheck.current === source;
    try {
      if (source === 'wiki') {
        const wiki = await readStatus(() => readWikiStates(true));
        if (!valid()) return;
        store.recordWiki(wiki?.states);
        if (wiki?.admin) {
          // A native recheck can adopt a different repository even if it is also ready.
          const previous = lastWiki.current;
          lastWiki.current = wiki.admin;
          notifyWikiChanges(previous, wiki.admin, { observed: true });
        }
        return describe(source, { config: WIKI_NOT_CHECKED, observed: store.getSnapshot().wiki });
      }

      setConfigured(previous => ({ ...previous, [source]: CHECKING }));
      let saved: SourceStatus = UNAVAILABLE;
      const answer = await readStatus(async () => {
        saved = serviceStatus(await config?.status(source));
        if (saved.text !== NOT_CHECKED.text || !valid()) return;
        const services = window.hqServices;
        if (!services?.[source]?.call) {
          saved = { text: 'Unavailable · no service bridge', tone: 'bad', indicator: 'unavailable' };
          return;
        }
        if (source === 'work') {
          const health = await probePlanner(services.work);
          return { reachable: health.status !== 'unavailable' || health.httpStatus !== undefined, status: plannerHealthStatus(health) };
        }
        const result = await services.social.call('workspace', {});
        return { reachable: !!result?.ok && result.status >= 200 && result.status < 300, status: undefined };
      });
      if (!valid()) return;
      const configStatus = saved;
      setConfigured(previous => ({ ...previous, [source]: configStatus }));
      if (configStatus.text === NOT_CHECKED.text) {
        store.record(source, answer?.reachable ? 'reachable' : 'unreachable', answer?.status);
        setPreviousAddress(previous => ({ ...previous, [source]: undefined }));
      }
      return describe(source, { config: configStatus, observed: store.getSnapshot()[source], now: store.now() });
    } finally {
      activeCheck.current = null;
      if (alive.current) setBusy(false);
    }
  };
  return <Context.Provider value={{ statuses, restart, busy, check, reload }}>{children}</Context.Provider>;
}
/** The workspace's data sources, or `null` when none is mounted (a domain shown on its own). */
export function useOptionalDataSources(): Sources | null { return useContext(Context); }
export function useDataSources(): Sources {
  const value = useContext(Context);
  if (!value) throw new Error('Data sources need their workspace provider');
  return value;
}
