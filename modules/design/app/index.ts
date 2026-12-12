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
 * unavailable. The unbridged workspace keeps its explicit in-memory example labels. A workspace with no project
 * opens the labelled, session-only sample instead of a blank board; leaving it is remembered for the session.
 * Chrome storage uses guarded localStorage; navigation and deactivation never dispatch work.
 */
import { createElement, useState, type ComponentType } from 'react';
import type { ModulePort } from '@hq/contracts';
import type { DesignDomain } from '../ui/contract.ts';
import { createProductionDesignDomain } from '../ui/index.ts';
import { createDeactivate, guardedLocalStorage } from './compose/session.ts';
import './compose/chrome-reset.css';
import { createBridgeWorkspaceDocuments } from './compose/bridge-documents.ts';
import { createDesignReferenceReads } from './compose/reference-reads.ts';
import { useDesignWorkspace } from './compose/workspace-context.tsx';
import { createDesignWorkspace, type DesignWorkspace } from './compose/workspace.ts';
import { createDesignSession, DesignSessionProvider, useDesignSession } from './compose/design-session.tsx';
import type { DesignRuntimePorts } from './compose/runtime-ports.ts';

/** Desktop creates one composition with its enrolled capabilities; construction performs no launch or dispatch. */
export function createDesignComposition(ports: DesignRuntimePorts = {}) {
  const transport = globalThis.window?.hqServices?.design;
  const documents = ports.documents !== undefined ? ports.documents
    : typeof transport === 'object' && transport !== null && typeof transport.call === 'function'
      ? createBridgeWorkspaceDocuments(transport) : null;
  const workspace = createDesignWorkspace(documents, ports);
  const referenceReads = createDesignReferenceReads(documents);
  const domain = createProductionDesignDomain({ storage: guardedLocalStorage() });
  // The owner's workspace, or the labelled session-only sample (opened by choice, or when there is no project yet).
  const session = createDesignSession({ documents });
  const sampleChrome = new WeakMap<DesignWorkspace, { readonly domain: typeof domain; destination: string }>();
  function SampleChrome(props: ModulePort) {
    const sample = useDesignWorkspace();
    let chrome = sampleChrome.get(sample);
    if (chrome === undefined) {
      chrome = { domain: createProductionDesignDomain({ storage: null }), destination: props.destination };
      sampleChrome.set(sample, chrome);
    }
    const current = chrome;
    const [destination, setDestination] = useState(current.destination);
    return createElement(current.domain.Component, { ...props, destination,
      navigate(next) { current.destination = next; setDestination(next); } });
  }
  function SessionChrome(props: ModulePort) {
    const { mode } = useDesignSession();
    return createElement(mode === 'sample' ? SampleChrome : domain.Component, props);
  }
  const Component: ComponentType<ModulePort> = (props) => createElement(DesignSessionProvider, { session, durable: workspace }, createElement(SessionChrome, props));
  const composed: DesignDomain<ComponentType<ModulePort>> = { ...domain, Component };
  const flush = createDeactivate(composed);
  return {
    designDomain: composed,
    designPresentation: composed.presentation,
    designReferenceReads: referenceReads,
    /** This composition's navigation as data for a shell to register. Pure: it mounts and loads nothing. */
    designNavSource: domain.navSource,
    designDeactivate() { flush(); void workspace.interactive.deactivate(); },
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
