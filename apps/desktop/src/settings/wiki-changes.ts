import type { WikiAdminNamespace, WikiAdminStatus } from '@hq/contracts/wiki-admin';
import type { WikiSourceChange } from '@hq/wiki';
import { WIKI_NAMESPACES } from './status';

const CONNECTIONS_CHANGED = 'hq-connections-changed';

/** The desktop subscribes once, including while another domain is mounted. */
export function subscribeWikiChanges(listener: (change: WikiSourceChange) => void) {
  const receive = (event: Event) => {
    if (!(event instanceof CustomEvent)) return;
    const wiki = event.detail?.wiki;
    if (Array.isArray(wiki?.changed) && Array.isArray(wiki.configured)) listener(wiki);
  };
  window.addEventListener(CONNECTIONS_CHANGED, receive);
  return () => window.removeEventListener(CONNECTIONS_CHANGED, receive);
}

export function notifyWikiChanges(previous: WikiAdminStatus | undefined, next: WikiAdminStatus,
  { edited, observed }: { edited?: WikiAdminNamespace | undefined; observed?: boolean } = {}) {
  // A save can replace the source even if the config digest and both status labels are identical.
  // A recheck can adopt an external config without identifying which profiles changed.
  const configuredIn = (status: WikiAdminStatus) =>
    status.sources.filter(source => source.state !== 'not-configured').map(source => source.namespace);
  const before = previous ? configuredIn(previous) : [];
  const configured = configuredIn(next);
  const changed = edited ? [edited] : previous?.revision !== next.revision ? WIKI_NAMESPACES
    : WIKI_NAMESPACES.filter(namespace => before.includes(namespace) !== configured.includes(namespace));
  if (previous && !changed.length && previous.sources.length === next.sources.length && next.sources.every(source =>
    previous.sources.find(item => item.namespace === source.namespace)?.state === source.state)) return;
  const wiki: WikiSourceChange = { changed, configured };
  window.dispatchEvent(new CustomEvent(CONNECTIONS_CHANGED, { detail: { wiki, wikiObserved: observed } }));
}
