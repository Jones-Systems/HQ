import { createContext } from 'react';
import type { ProjectContext } from '@hq/contracts';
import type { DomainNavSource } from '@hq/ui';
import type { DesignLocation } from '../contract.ts';
import { formatDestination, isValidSub, parseDestination } from './navigation.ts';
import { subRoutesLookup, type RouteRegistry } from './nav-source.ts';
import { sectionPayloadsFor } from './section-payload.ts';
import type { SessionStore } from './session.ts';

/** A shell may supply the one place for the effective location and inspector control. */
export const DesignHeaderContext = createContext<HTMLElement | null>(null);

/** Only explicit choices update the session. Restoring a route or following a reference never does. */
export function rememberChoice(sessions: SessionStore, registry: RouteRegistry, projectId: string, target: DesignLocation): DesignLocation {
  const section = target.section === null ? undefined : registry.get(target.section);
  const sub = section?.nav === target.nav && isValidSub(target.sub, section.subRoutes) ? target.sub : null;
  if (section?.nav === target.nav) {
    sessions.setLastSection(projectId, target.nav, section.id);
    if (sub !== null) sectionPayloadsFor(sessions).setView(projectId, section.id, sub);
  }
  return sub === null ? { nav: target.nav, section: target.section } : { nav: target.nav, section: target.section, sub };
}

export interface DesignNavigationSnapshot {
  readonly source: DomainNavSource;
  readonly activeProject: ProjectContext | null;
  /** A sample route is owned by this composition alone. Null follows the durable shell destination. */
  readonly sampleDestination: string | null;
}

export interface DesignNavigation {
  readonly subscribe: (notify: () => void) => () => void;
  readonly getSnapshot: () => DesignNavigationSnapshot;
  /** A string updates the durable route. Undefined means the sample handled it. Null rejects the choice. */
  choose(projectId: string, destination: string): string | undefined | null;
}

/** Bind a tree choice to the same registry and session as the mounted chrome, even on a domain switch. */
export function rememberDestination(sessions: SessionStore, registry: RouteRegistry, projectId: string, destination: string): boolean {
  const target = parseDestination(destination, subRoutesLookup(registry));
  if (formatDestination(target) !== destination || (target.section !== null && registry.get(target.section)?.nav !== target.nav)) return false;
  rememberChoice(sessions, registry, projectId, target);
  return true;
}
