/// <reference lib="es2024.string" />
// The composed Taste dependency uses String.isWellFormed; include its declarations for shell consumers.
/**
 * Production entry for Design (HQD-INT-COMPOSE). Default exports preserve this mounting interface;
 * desktop capability wiring uses createDesignComposition:
 *
 *   import { designDomain, designPresentation, designDeactivate } from '../../../modules/design/app/index.ts';
 *   // slot:        design: designDomain.Component
 *   // presentation: { design: designPresentation }   // 'fill'
 *   // deactivate:   { design: designDeactivate }     // call when leaving Design; idempotent, never submits
 *
 * Each composition keeps chrome state across mounts. Desktop supplies enrolled source catalogs,
 * host-owned preview surfaces and an optional qualified Runs connection. Missing capabilities stay
 * unavailable. The unbridged workspace keeps its explicit in-memory example labels. The fictional sample opens only by explicit choice.
 * Chrome storage uses guarded localStorage; navigation and deactivation never dispatch work.
 */
import { createElement, useLayoutEffect, useState, useSyncExternalStore, type ComponentType } from 'react';
import type { ModulePort } from '@hq/contracts';
import type { DesignDomain } from '../ui/contract.ts';
import { createProductionDesignDomain, designRegistry } from '../ui/index.ts';
import { rememberDestination, type DesignNavigation, type DesignNavigationSnapshot } from '../ui/src/host-navigation.ts';
import { createDeactivate, guardedLocalStorage } from './compose/session.ts';
import './compose/chrome-reset.css';
import { createBridgeWorkspaceDocuments } from './compose/bridge-documents.ts';
import { createProjectResume } from './compose/project-resume.ts';
import { createDesignQuickOpen } from './compose/quick-open.ts';
import { createDesignReferenceReads } from './compose/reference-reads.ts';
import { createDesignWorkspace } from './compose/workspace.ts';
import { cancelRequestNavigation } from './compose/request-navigation.ts';
import { cancelPlacement } from './compose/screen-actions.ts';
import { createDesignSession, DesignSessionProvider } from './compose/design-session.tsx';
import { useDesignWorkspace } from './compose/workspace-context.tsx';
import type { DesignRuntimePorts } from './compose/runtime-ports.ts';

/** Desktop creates one composition with its enrolled capabilities; construction performs no launch or dispatch. */
export function createDesignComposition(ports: DesignRuntimePorts = {}, { projectFirst = false } = {}) {
  const transport = globalThis.window?.hqServices?.design;
  const documents = ports.documents !== undefined ? ports.documents
    : typeof transport === 'object' && transport !== null && typeof transport.call === 'function'
      ? createBridgeWorkspaceDocuments(transport) : null;
  const screenLibrary = ports.screenLibrary ?? (ports.documents === undefined ? globalThis.window?.hqServices?.studio : undefined);
  const storage = guardedLocalStorage();
  const resume = projectFirst && documents && storage ? createProjectResume(storage) : null;
  const workspace = createDesignWorkspace(documents, screenLibrary ? { ...ports, screenLibrary } : ports, resume ? { resume } : {});
  const referenceReads = createDesignReferenceReads(documents);
  const domain = createProductionDesignDomain({ storage, startInspectorClosed: projectFirst });
  const session = createDesignSession();
  const designQuickOpen = createDesignQuickOpen(documents, workspace, session, createDesignReferenceReads);
  let sample: typeof domain | null = null;
  const listeners = new Set<() => void>();
  let snapshot: DesignNavigationSnapshot = { source: domain.navSource, sampleDestination: null, activeProject: null };
  const publish = (sampleDestination: string | null, activeProject = sample ? snapshot.activeProject : workspace.activeProject.current()) => {
    snapshot = { source: (sample ?? domain).navSource, sampleDestination, activeProject };
    for (const notify of listeners) notify();
  };
  // Both stores belong to this composition. A sample never reuses the owner's sessions, or survives Leave sample.
  session.subscribe(() => {
    sample = session.mode() === 'sample' ? createProductionDesignDomain({ storage: null, startInspectorClosed: projectFirst }) : null;
    publish(sample && projectFirst ? 'projects/projects' : null, sample ? null : workspace.activeProject.current());
  });
  workspace.activeProject.subscribe(() => { if (!sample) publish(null); });
  const designNavigation: DesignNavigation = {
    subscribe(notify) { listeners.add(notify); return () => { listeners.delete(notify); }; },
    getSnapshot: () => snapshot,
    choose(projectId, destination) {
      if (!rememberDestination((sample ?? domain).core.sessions, designRegistry, projectId, destination)) return null;
      if (!sample) return destination;
      publish(destination);
    },
  };
  let mountedScope: string | undefined;
  let restoredScope: string | undefined;
  function SessionChrome(props: ModulePort) {
    const route = useSyncExternalStore(designNavigation.subscribe, designNavigation.getSnapshot, designNavigation.getSnapshot);
    const current = sample;
    const shown = useDesignWorkspace();
    const scope = props.context.id;
    const [restoring, setRestoring] = useState(() => !!resume && !current && restoredScope !== scope && resume.has(scope));
    useLayoutEffect(() => {
      if (current || !resume || !workspace.bridged) return;
      resume.bindScope(scope);
      if (mountedScope !== undefined && mountedScope !== scope) {
        restoredScope = undefined;
        workspace.activeProject.set(null);
      }
      mountedScope = scope;
      if (!restoring) {
        restoredScope = scope;
        return;
      }
      // A domain switch can unmount this effect while the shared controller is still loading.
      // Only the mount that consumes its result may mark the scope as restored.
      let live = true;
      void workspace.projectsFor(props.context).then(controller => {
        if (!live) return;
        if (workspace.activeProject.current() === null) workspace.activeProject.set(resume.verifiedProject(controller));
        restoredScope = scope;
      }, () => { /* Projects has its own retry state if its local store failed. */ })
        .finally(() => { if (live) setRestoring(false); });
      return () => { live = false; };
    }, [scope, current]);
    const destination = route.sampleDestination ?? props.destination;
    useLayoutEffect(() => {
      if (destination !== 'review/canvas') cancelPlacement(shown);
      cancelRequestNavigation(shown.closure.requests, destination);
    }, [shown, destination]);
    useLayoutEffect(() => {
      if (!current || shown === workspace) return;
      // The sample is seeded asynchronously. Observe only its resolved workspace and remember
      // the initial destination for standalone callers across unmounts, just like a later choice.
      const update = () => {
        if (sample === current) publish(snapshot.sampleDestination ?? props.destination, shown.activeProject.current());
      };
      update();
      return shown.activeProject.subscribe(update);
    }, [current, shown, props.destination]);
    if (!current && restoring) return createElement('div', { role: 'status', className: 'hq-sr-only' }, 'Opening saved workspace…');
    if (!current) return createElement(domain.Component, props);
    return createElement(current.Component, { ...props, destination: route.sampleDestination ?? props.destination,
      navigate(next) { if (sample === current) publish(next); } });
  }
  const Component: ComponentType<ModulePort> = (props) => createElement(DesignSessionProvider, { session, durable: workspace },
    createElement(SessionChrome, { ...props, key: resume ? props.context.id : undefined }));
  // Optional capability on the actual module entry. The restricted browser composition supplies no such entry.
  const composed: DesignDomain<ComponentType<ModulePort>> = { ...domain, Component: Object.assign(Component, { designNavigation, designQuickOpen }) };
  const flush = createDeactivate(composed);
  return {
    designDomain: composed,
    designPresentation: composed.presentation,
    designReferenceReads: referenceReads,
    /** This composition's navigation as data for a shell to register. Pure: it mounts and loads nothing. */
    designNavSource: domain.navSource,
    designNavigation,
    designDeactivate() {
      cancelPlacement(workspace);
      cancelRequestNavigation(workspace.closure.requests);
      flush();
      void workspace.interactive.deactivate();
    },
  };
}

const production = createDesignComposition();
export const designDomain = production.designDomain;
export const designPresentation = production.designPresentation;
export const designReferenceReads = production.designReferenceReads;
export const designNavSource = production.designNavSource;
export const designDeactivate = production.designDeactivate;
export type { DesignRuntimePorts, InteractiveCatalogPort, InteractiveCatalogItem } from './compose/runtime-ports.ts';

export type { DesignDomain } from '../ui/contract.ts';

export { createDesignReferenceProvider } from './references-provider/index.ts';
export type { DesignReferenceKind, DesignReferenceRecord, DesignReferenceRead, DesignReferenceReads } from './references-provider/index.ts';
