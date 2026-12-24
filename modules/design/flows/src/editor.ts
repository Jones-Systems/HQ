import type { FlowDocument, HotspotId, Transition } from './contract.ts';
import { parseFlow, type ParseResult } from './model.ts';

/**
 * Returns a new structurally validated document and never mutates its input. Referential breakage is
 * allowed and stays reported by `validateFlow`.
 */
export const retargetHotspot = (flow: FlowDocument, id: HotspotId, transition: Transition): ParseResult =>
  parseFlow(structuredClone({ ...flow, hotspots: flow.hotspots.map((hotspot) => hotspot.id === id ? { ...hotspot, transition } : hotspot) }));
