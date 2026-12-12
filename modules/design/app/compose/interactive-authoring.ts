import type { CaptureRecord } from '@hq/contracts/preview';
import type { AnnotationRef } from '../../annotations/src/contract.ts';
import { FLOW_SCHEMA, flowId, projectId, screenId, versionId, type FlowDocument, type FlowId } from '../../flows/src/contract.ts';
import { routeName } from '../../flows/src/presentation.ts';
import { parseFlow } from '../../flows/src/model.ts';
import type { RequestDraft } from '../../requests/src/contract.ts';
import { newDraft } from '../../requests/src/draft.ts';
import { LIMITS, parseAnnotationRef, parseDraft, parseEvidenceRef, parseSourceRef } from '../../requests/src/validate.ts';
import type { RequestsEnvironment } from '../sections/requests/env.ts';
import { REQUESTS_KEY_ROOT, type WorkspaceRecords } from '../storage/index.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import { authoringDigest, sameCanonical } from './canonical.ts';
import { flowScreenLocation } from './preview-navigation.ts';
import { catalogProject, interactiveTarget, type InteractiveCatalogItem } from './runtime-ports.ts';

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
  readonly submission?: ProposalSubmission;
}

export interface ProposalSubmission {
  readonly creationId: string;
  readonly digest: string;
}

export const PROPOSAL_ID = /^request_[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/u;

function requestSource(selected: InteractiveCatalogItem, version: string) {
  const { entry } = selected;
  return { title: `Changes to ${entry.displayName}`.slice(0, LIMITS.title).trimEnd(),
    source: { projectId: catalogProject(selected).id, viewId: `interactive-${entry.sourceProjectId}`,
      versionId: version, sourceRevision: entry.revision ?? null } };
}

// A capture version binds the route, viewport, scroll position and image digest. Include the
// complete selected marks too: a note or anchor can change without changing its identifier.
export function proposalDigest(creationId: string, selected: InteractiveCatalogItem, version: string,
  intent: string, marks: readonly AnnotationRef[]) {
  const { hostId, rootId, relativePath } = selected.entry;
  return authoringDigest({ creationId, hostId, rootId: rootId ?? null, relativePath, target: interactiveTarget(selected),
    ...requestSource(selected, version), intent: intent.trim(), marks });
}

function requestContent(selected: InteractiveCatalogItem, capture: CaptureRecord, version: string,
  intent: string, marks: readonly AnnotationRef[], evidenceId: string) {
  if (marks.length > LIMITS.list) throw new Error(`Choose up to ${LIMITS.list} comments for one request.`);
  if (!intent || intent.length > LIMITS.intent || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|\p{Cs}/u.test(intent)) {
    throw new Error('Check the text of your request before saving it.');
  }
  const { title, source } = requestSource(selected, version);
  const evidence = parseEvidenceRef({ evidenceId, kind: 'capture', label: (capture.route + capture.state).slice(0, LIMITS.label),
    versionId: version, digest: capture.captureDigest });
  const included = marks.map((mark) => {
    try { return parseAnnotationRef(mark); }
    catch { throw new Error(`Comment ${mark.letter} cannot be included. Check its text or uncheck it before saving.`); }
  });
  return { title, sources: [parseSourceRef(source)], intent, annotations: included, evidence: [evidence] as const };
}

type Content = ReturnType<typeof requestContent>;
type BoundSubmission = ProposalSubmission & {
  readonly records: Pick<WorkspaceRecords, 'namespace' | 'getDocument' | 'listDocuments'>;
  readonly current: () => boolean;
};

function initialDraft(draft: RequestDraft, { title, sources }: Content) {
  return newDraft({ requestId: draft.requestId, draftId: draft.draftId, now: draft.createdAt, title, sources });
}

// The workspace caches sessions, and opening a request can repair a pending freeze. Inspect
// storage without either effect. Only the initial create and one complete edit are a receipt.
async function observeSubmission({ records, creationId }: BoundSubmission, content: Content, attempted?: RequestDraft) {
  const prefix = REQUESTS_KEY_ROOT + creationId + '/';
  const key = prefix + 'draft';
  const stored = await records.getDocument(key);
  const keys = await records.listDocuments(prefix);
  if (!stored && !keys.length) return 'missing';
  if (!stored || stored.key !== key || stored.namespace !== records.namespace || stored.revision !== 2
    || keys.length !== 1 || keys[0] !== key) return 'different';
  const draft = parseDraft(stored.value);
  const expected = { ...initialDraft(draft, content), ...content, revision: content.annotations.length + 2, updatedAt: draft.updatedAt };
  return draft.requestId === creationId && sameCanonical(stored.value, expected) && (!attempted || sameCanonical(draft, attempted))
    ? 'matched' : 'different';
}

const unresolved = 'Request save outcome is unresolved. Open Requests to check the draft before creating another.';
const changed = 'This request or its proposal changed. Your text is still here. Check Requests, then restore the original proposal or copy your changes.';

/** Validate the selected evidence before creating a draft. Creation and editing are separate writes in Requests. */
export async function savePreviewRequest(requests: RequestsEnvironment, selected: InteractiveCatalogItem, capture: CaptureRecord,
  version: string, intent: string, marks: readonly AnnotationRef[], evidenceId: string, submission?: BoundSubmission) {
  const content = requestContent(selected, capture, version, intent, marks, evidenceId);
  const { title, sources, annotations, evidence } = content;
  if (submission) {
    const { creationId, digest } = submission;
    if (!PROPOSAL_ID.test(creationId) || await proposalDigest(creationId, selected, version, intent, marks) !== digest) throw Error(changed);
    const prior = await observeSubmission(submission, content).catch(() => { throw Error(unresolved); });
    if (!submission.current()) throw Error('The capture changed. Check the current screen before saving.');
    if (prior === 'matched') return creationId;
    if (prior !== 'missing') throw Error(changed);
  }
  let attempted: RequestDraft | undefined;
  try {
    const request = await requests.create({ title, sources, ...(submission && { creationId: submission.creationId }) });
    const initial = request.state.draft;
    if (!initial || (submission && request.state.requestId !== submission.creationId)
      || initial.requestId !== request.state.requestId || !sameCanonical(initial, initialDraft(initial, content))
      || request.state.packets.length || request.state.sends.length) throw Error();
    if (!request.edit({ type: 'set-intent', intent })) throw new Error();
    for (const annotation of annotations) {
      if (!request.edit({ type: 'add-annotation', annotation })) throw new Error();
    }
    if (!request.edit({ type: 'add-evidence', evidence: evidence[0] })) throw new Error();
    attempted = request.state.draft ?? undefined;
    await request.flush();
    const { requestId, draft, save } = request.state;
    if (!draft || draft !== attempted || save !== 'saved') throw new Error();
    if (!submission) {
      const stored = await requests.open(requestId);
      if (!sameCanonical(stored.state.draft, draft) || stored.state.sends.length !== 0 || stored.state.packets.length !== 0) throw new Error();
      return requestId;
    }
  } catch {
    if (!submission) throw Error(unresolved);
  }
  // A competing create or a lost reply can leave a complete draft. Never edit the winner
  // or retry a write. A partial draft is not a receipt.
  if (submission && await observeSubmission(submission, content, attempted).catch(() => null) === 'matched') return submission.creationId;
  throw Error(unresolved);
}
