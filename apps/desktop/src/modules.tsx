import type { ComponentType } from 'react';
import type { DomainId, ModulePort } from '@hq/contracts';
import { toast } from '@hq/ui';
import { SERVICE_DOMAINS } from './services/domains';
import { createWikiDomain, type WikiHostPort, type WikiModulePort } from '@hq/wiki';
import type { WikiServiceTransport } from '@hq/contracts/wiki';
import type { WikiService } from '../../../modules/wiki/contract/src/index.ts';

type Assert<T extends true> = T;
export type WikiCompatibility = [Assert<WikiServiceTransport extends WikiHostPort ? true : false>, Assert<WikiService extends WikiServiceTransport ? true : false>, Assert<ModulePort extends WikiModulePort ? true : false>];
const wiki = createWikiDomain({ getPort: () => window.hqServices?.wiki ?? null, toast, openSettings: () => window.dispatchEvent(new CustomEvent('hq-open-settings', { detail: { source: 'wiki' } })) });

import { createDesignComposition } from '../../../modules/design/app/index.ts';
import { desktopPreview, createJonesConnection, selectDesktopProject } from './interactive-runtime';
import { createSourceAutoRefresh } from './source-auto-refresh';
const jonesTransport = window.hqServices?.jonesCode;
const jonesConnection = createJonesConnection(jonesTransport);
void jonesConnection.refresh();
window.addEventListener('hq-sources-changed', () => { void jonesConnection.refresh(); });
// Re-reads due enrolled sources through the registry's own refresh route; a no-op without the native bridge.
const sourceAutoRefresh = createSourceAutoRefresh({ sources: window.hqServices?.sources, onChanged: () => window.dispatchEvent(new Event('hq-sources-changed')) });
sourceAutoRefresh.start();
// Development only: a hot-reloaded copy of this module arms its own scheduler, so stop this one first.
import.meta.hot?.dispose(() => sourceAutoRefresh.stop());
export const { designDomain, designReferenceReads } = createDesignComposition({
  ...(jonesTransport ? { handoff: {
    call: jonesTransport.call.bind(jonesTransport), copy: (text: string) => navigator.clipboard.writeText(text),
  } } : {}),
  preview: desktopPreview, runsConnection: jonesConnection.connection, onSelectProject: selectDesktopProject,
  sources: {
    async list() {
      const result = await window.hqServices?.sources?.call('list', {});
      if (!result?.ok) throw Error('Project sources unavailable');
      return result.value;
    },
    subscribe(listener) {
      window.addEventListener('hq-sources-changed', listener);
      return () => window.removeEventListener('hq-sources-changed', listener);
    },
  },
}, { projectFirst: true });

export { DOMAIN_LABELS } from './domain-metadata';

/** Each domain's independently owned module entry. Design's is built once at module scope (keep-alive chrome state). */
export const MODULES: Readonly<Record<DomainId, ComponentType<ModulePort>>> = {
  design: designDomain.Component,
  social: SERVICE_DOMAINS.Social,
  work: SERVICE_DOMAINS.Work,
  wiki: Object.assign(wiki.Component, { sourcesChanged: wiki.sourcesChanged }),
};

/** Module-area presentation per domain. 'fill' modules own their internal scrolling; all module mounts are unpadded. */
export const MODULE_PRESENTATION: Readonly<Partial<Record<DomainId, 'fill'>>> = { design: designDomain.presentation, wiki: wiki.presentation };
