import type { CaptureRecord } from '@hq/contracts/preview';
import type { AnnotationRef } from '../../annotations/src/contract.ts';
import { FLOW_SCHEMA, flowId, projectId, screenId, versionId, type FlowDocument, type FlowId } from '../../flows/src/contract.ts';
import { routeName } from '../../flows/src/presentation.ts';
import { parseFlow } from '../../flows/src/model.ts';
import { LIMITS, parseAnnotationRef, parseEvidenceRef, parseSourceRef } from '../../requests/src/validate.ts';
import type { RequestsEnvironment } from '../sections/requests/env.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import { authoringDigest, sameCanonical } from './canonical.ts';
import { flowScreenLocation } from './preview-navigation.ts';
import { catalogProject, type InteractiveCatalogItem } from './runtime-ports.ts';

/** Keep existing flows on their original keys. A new pairing gets its own flow
 * even when another project already has a walkthrough of the same source. */
export async function loadInteractiveFlow(repository: Pick<FlowRepository, 'load'>, item: InteractiveCatalogItem) {
  const { hostId, rootId, sourceProjectId } = item.entry;
  const project = catalogProject(item).id;
  const original = flowId(`interactive-${sourceProjectId}`);
  const existing = await repository.load(original);
  if (existing.status === 'ok' ? String(existing.flow.projectId) === project
    : existing.status !== 'missing' || project === String(sourceProjectId)) {
    return { id: original, loaded: existing };
  }
  const digest = await authoringDigest({ hostId, rootId, sourceProjectId, project });
  const id = flowId(`interactive-project-${digest.slice(7)}`);
  return { id, loaded: await repository.load(id) };
}

export function flowScreenReason(flow: FlowDocument | null, capture: CaptureRecord, version: string): string | null {
  const location = capture.route + capture.state;
  if (location.length > 512) return 'This address is too long for a flow. The capture is still saved.';
  const existing = flow?.screens.find((screen) => flowScreenLocation(screen) === location);
  if (!existing) return null;
  return existing.versionId === version ? 'This screen is already in the flow.'
    : 'The flow already has a capture for this page. Open a different page or section to add another screen.';
}

/** The project binding compares the complete location. Flows appends the decoded state, so never repeat the fragment. */
export function appendCapturedScreen(current: FlowDocument | null, selected: InteractiveCatalogItem, capture: CaptureRecord,
  version: string, newId: string, id: FlowId): FlowDocument {
  if (current && String(current.projectId) !== catalogProject(selected).id) throw new Error('Saved interactive flow belongs to a different project.');
  const blocked = flowScreenReason(current, capture, version);
  if (blocked) throw new Error(blocked);
  const route = capture.route + capture.state;
  const state = JSON.stringify('');
  const title = capture.state ? `${routeName(capture.route)} · ${capture.state}` : route;
  const screen = { id: screenId(newId), title: title.slice(0, 300).trimEnd(), versionId: versionId(version),
    route, state, viewport: capture.viewport, captureDigest: capture.captureDigest };
  const routes = current?.routes ?? [];
  const declaration = routes.find((entry) => entry.route === route);
  const nextRoutes = declaration
    ? routes.map((entry) => entry !== declaration || entry.states.includes(state) ? entry : { ...entry, states: [...entry.states, state] })
    : [...routes, { route, states: [state] }];
  // Reject bad input before attempting a write. A validation error is a known no-effect, not an uncertain save.
  const result = parseFlow({ schema: FLOW_SCHEMA, id, projectId: projectId(catalogProject(selected).id),
    title: current?.title ?? `${selected.entry.displayName} flow`, platform: current?.platform ?? 'web',
    start: current?.start ?? screen.id, routes: nextRoutes, screens: [...(current?.screens ?? []), screen], hotspots: current?.hotspots ?? [] });
  if (!result.ok) throw new Error('This screen cannot be saved in the flow. The existing flow is unchanged.');
  return result.flow;
}

export interface ProposalSelection {
  readonly version: string;
  readonly annotationIds: readonly string[];
}

/** Validate the selected evidence before creating a draft. Creation and editing are separate writes in Requests. */
export async function savePreviewRequest(requests: RequestsEnvironment, selected: InteractiveCatalogItem, capture: CaptureRecord,
  version: string, intent: string, marks: readonly AnnotationRef[], evidenceId: string) {
  if (marks.length > LIMITS.list) throw new Error(`Choose up to ${LIMITS.list} comments for one request.`);
  if (!intent || intent.length > LIMITS.intent || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|\p{Cs}/u.test(intent)) {
    throw new Error('Check the text of your request before saving it.');
  }
  const { entry } = selected;
  const source = parseSourceRef({ projectId: catalogProject(selected).id, viewId: `interactive-${entry.sourceProjectId}`,
    versionId: version, sourceRevision: entry.revision });
  const evidence = parseEvidenceRef({ evidenceId, kind: 'capture', label: (capture.route + capture.state).slice(0, LIMITS.label),
    versionId: version, digest: capture.captureDigest });
  const included = marks.map((mark) => {
    try { return parseAnnotationRef(mark); }
    catch { throw new Error(`Comment ${mark.letter} cannot be included. Check its text or uncheck it before saving.`); }
  });
  const title = `Changes to ${entry.displayName}`.slice(0, LIMITS.title).trimEnd();
  try {
    const request = await requests.create({ title, sources: [source] });
    if (!request.edit({ type: 'set-intent', intent })) throw new Error();
    for (const annotation of included) {
      if (!request.edit({ type: 'add-annotation', annotation })) throw new Error();
    }
    if (!request.edit({ type: 'add-evidence', evidence })) throw new Error();
    await request.flush();
    const { requestId, draft, save } = request.state;
    if (!draft || save !== 'saved') throw new Error();
    const stored = await requests.open(requestId);
    if (!sameCanonical(stored.state.draft, draft) || stored.state.sends.length !== 0 || stored.state.packets.length !== 0) throw new Error();
    return requestId;
  } catch {
    // A partial draft may exist, even when its first read failed. Never make a replacement automatically.
    throw new Error('Request save outcome is unresolved. Open Requests to check the draft before creating another.');
  }
}
