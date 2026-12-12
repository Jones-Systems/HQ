// The Wiki domain descriptor: the module-owned entry the HQ shell mounts (T2 owns the mounting and the rail).
// Pure of side effects and of `node:*`, so it loads under the Node test runner; the stylesheet import lives in index.ts.

import { createElement as h, type ComponentType, type ReactElement } from 'react';
import { WikiSetupGate, createWikiView, type WikiToastPort, type WikiViewProps, type WikiWorkLookup } from '../../ui/src/index.ts';
import { createWikiClient } from './client.ts';
import type { WikiHostPort, WikiModulePort } from './port.ts';

export interface WikiDomain {
  readonly id: 'wiki';
  readonly label: 'Wiki';
  /** The view brings its own padding and fills the workspace below the context bar. */
  readonly presentation: 'fill';
  readonly Component: ComponentType<WikiModulePort & Pick<WikiViewProps, 'presentNavigation'>>;
}

export interface WikiDomainOptions {
  /**
   * Supplies the preload bridge (the seven read-only methods) or `null` when it is absent. Read on every call, so a
   * bridge that appears after load is used. The module never names, discovers or reaches for a global itself.
   */
  readonly getPort: () => WikiHostPort | null;
  /** Optional shell toast port; failures remain visible inline without it. */
  readonly toast?: WikiToastPort | null;
  /**
   * Asks the shell to open Settings at Data sources › Local Wiki, offered on the not-set-up card and the silent-host
   * notice. Optional: without it those screens name the place and offer no button.
   */
  readonly openSettings?: (() => void) | null;
}

/** A user-entered Work title search only. Keep reference objects in the assembly and preserve a return
 * trail already owned by the shell. Never infer a relation from page text or store one in the Wiki. */
function workLookup(props: WikiModulePort): WikiWorkLookup | null {
  const { references, context } = props;
  if (references === undefined || props.returnContext !== undefined) return null;
  return async (query, destination) => {
    const found = await references.find(query, { projectId: context.id, domains: ['work'], kinds: ['item'], limit: 8 });
    return found.filter((item) => item.domain === 'work' && item.kind === 'item' && item.returnDestination.domain === 'work')
      .slice(0, 8).map((item) => ({
        id: item.entityId, title: item.title,
        open: () => references.open(item, { label: 'Wiki page', to: { domain: 'wiki', destination } }),
      }));
  };
}

/**
 * Builds the Wiki domain. The view component is created once, so its identity (and therefore the view's in-session
 * history and loaded pages) survives every remount-free re-render; the shell persists the destination it is asked to.
 * Navigation here only changes what is displayed; it can never start work. Before the view, a status check shows one
 * set-up card when no repository is configured, or one inline notice when the host does not answer.
 */
export function createWikiDomain(options: WikiDomainOptions): WikiDomain {
  const service = createWikiClient(options.getPort);
  const View = createWikiView(service, { toast: options.toast ?? null, openSettings: options.openSettings ?? null });
  const openSettings = options.openSettings ?? null;

  function WikiModule(props: WikiModulePort & Pick<WikiViewProps, 'presentNavigation'>): ReactElement {
    return h(
      'div',
      { className: 'wiki-domain', 'data-domain': 'wiki' },
      h(
        WikiSetupGate,
        { service, appearance: props.appearance, openSettings },
        h(View, { destination: props.destination, appearance: props.appearance, navigate: props.navigate,
          presentNavigation: props.presentNavigation, findWork: workLookup(props) }),
      ),
    );
  }

  return Object.freeze({ id: 'wiki', label: 'Wiki', presentation: 'fill', Component: WikiModule });
}
