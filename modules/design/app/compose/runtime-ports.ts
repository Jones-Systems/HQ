import { isJonesLocalAddress } from '../../discovery/src/adapters/jones-projects.ts';
import type { PreviewBookmarkStore } from './preview-navigation.ts';
import type { ProjectContext } from '@hq/contracts';
import type { SourceCatalogItem, ScreenLibraryTransport } from '@hq/contracts/catalog';
import type { PreviewTransport } from '@hq/contracts/preview';
import type { RunsConnection } from '../sections/runs/env.ts';
import type { WorkspaceRecords } from '../storage/index.ts';

export interface InteractiveCatalogItem extends SourceCatalogItem {
  /** Set only from an explicit local link or a verified saved source-to-project pairing. */
  readonly project?: ProjectContext;
}

/** Main supplies enrolled catalogs; listing cannot enroll, launch, clone or dispatch. */
export interface InteractiveCatalogPort {
  list(): Promise<readonly InteractiveCatalogItem[]>;
  subscribe?(listener: () => void): () => void;
  /** The sources were checked and nothing changed. Readers may list again to renew their dates. */
  subscribeConfirmed?(listener: () => void): () => void;
  validate?(item: InteractiveCatalogItem): Promise<void>;
}

export interface DesignRuntimePorts {
  readonly handoff?: import('../sections/requests/handoff.ts').HandoffPort;
  readonly screenLibrary?: ScreenLibraryTransport;
  readonly previewBookmark?: PreviewBookmarkStore;
  readonly documents?: WorkspaceRecords | null;
  readonly preview?: PreviewTransport;
  readonly sources?: InteractiveCatalogPort;
  readonly runsConnection?: RunsConnection;
  readonly onSelectProject?: (project: { readonly id: string; readonly label: string; readonly navigation?: 'preserve-design' }) => void;
}

export function interactiveTarget(item: InteractiveCatalogItem): { readonly url: string; readonly kind: 'website' | 'web-prototype' } | null {
  const { metadata } = item.entry;
  const kind = metadata.experienceKind;
  if ((kind !== 'website' && kind !== 'web-prototype') || metadata.launchStatus !== 'available' || typeof metadata.launchUrl !== 'string'
    || ['missing-at-source', 'conflict', 'offline', 'unavailable'].includes(item.freshness)) return null;
  try {
    const url = new URL(metadata.launchUrl);
    if (metadata.sourceKind === 'jones-project' && isJonesLocalAddress(url)) return null;
    if (url.href.length > 2048 || url.username || url.password) return null;
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) return null;
    return { url: url.href, kind };
  } catch { return null; }
}

/** An explicit local link binds to an existing project. Otherwise the source's opaque identity stays stable. */
export function catalogProject(item: InteractiveCatalogItem) {
  return item.project ?? { id: String(item.entry.sourceProjectId), name: item.entry.displayName };
}
