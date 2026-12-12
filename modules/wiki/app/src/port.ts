// The renderer-side shapes of the Wiki assembly. Everything here is module-local and structural: the
// canonical `ModulePort` lives in `@hq/contracts` (T2's), and `WikiHostPort` is the preload bridge of
// iface.wiki-host-ipc.001. Neither is imported, so a node test can load the module without the workspace.

import type { WikiService, WikiServiceMethodName } from '../../contract/src/index.ts';

/**
 * What the preload bridge hands the renderer: exactly the seven `WikiService` methods. Results cross a trust
 * boundary, so they are `unknown` until the client has checked them against the contract validators.
 * `refresh` and home migration are host-only and are deliberately not part of this shape.
 */
export type WikiHostPort = {
  readonly [K in WikiServiceMethodName]: (...args: Parameters<WikiService[K]>) => Promise<unknown>;
};

/** Only the shell can resolve a reference and decide whether to navigate. */
type Domain = 'design' | 'social' | 'work' | 'wiki';
interface Reference {
  readonly version: 1;
  readonly domain: Domain;
  readonly projectId: string;
  readonly kind: string;
  readonly entityId: string;
  readonly title: string;
  readonly returnDestination: { readonly domain: Domain; readonly destination: string };
}

interface WikiReferenceNavigation {
  find(query: string, scope: { projectId: string; domains: readonly ['work']; kinds: readonly ['item']; limit: number }): Promise<readonly Reference[]>;
  open(reference: Reference, returnTo: { label: string; to: { domain: 'wiki'; destination: string } }): void;
}

/** Structural subset of `ModulePort` in `@hq/contracts`; T2 proves assignability when it mounts Wiki. */
export interface WikiModulePort {
  readonly references?: WikiReferenceNavigation;
  readonly returnContext?: { readonly label: string };
  readonly context: { readonly id: string; readonly name: string };
  readonly destination: string;
  readonly appearance: 'light' | 'dark';
  readonly desktop: {
    readonly platform: 'desktop' | 'browser';
    readonly versions: { readonly electron: string | null };
  };
  readonly navigate: (destination: string) => void;
}
