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
// Both loops use the registry's own routes and do nothing without the native bridge. See docs/engineering-specs/gallery-sources.md.
const announce = (name: 'hq-sources-changed' | 'hq-sources-confirmed') => () => { window.dispatchEvent(new Event(name)); };
const sourceAutoRefresh = createSourceAutoRefresh({
  sources: window.hqServices?.sources, kinds: ['local', 'jones'], onChanged: announce('hq-sources-changed'),
});
const galleryChecks = createSourceAutoRefresh({
  sources: window.hqServices?.sources, kinds: ['gallery'], route: 'check', paused: () => document.hidden,
  onChanged: announce('hq-sources-changed'), onConfirmed: announce('hq-sources-confirmed'),
});
sourceAutoRefresh.start();
galleryChecks.start();
document.addEventListener('visibilitychange', galleryChecks.wake);
for (const event of ['focus', 'online']) window.addEventListener(event, galleryChecks.wake);
// Development only: a hot-reloaded copy of this module arms its own schedulers, so stop these first.
import.meta.hot?.dispose(() => { sourceAutoRefresh.stop(); galleryChecks.stop(); });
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
    subscribeConfirmed(listener) {
      window.addEventListener('hq-sources-confirmed', listener);
      return () => window.removeEventListener('hq-sources-confirmed', listener);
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
