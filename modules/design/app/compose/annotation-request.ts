import type { ProjectContext } from '@hq/contracts';
import type { AnnotationRef } from '../../annotations/src/contract.ts';
import { loadAnnotations, type AnnotationController } from '../../annotations/src/controller.ts';
import { targetBounds } from '../../annotations/src/geometry.ts';
import { markName, sameCapture } from '../../annotations/src/marks.ts';
import { redactLocalPaths } from '../../annotations/src/export.ts';
import { parseAnnotationRef, parseEvidenceRef, parseSourceRef } from '../../requests/src/validate.ts';
import type { RequestsEnvironment } from '../sections/requests/env.ts';
import { frameFor, type AnnotationSession } from './annotation-session.ts';
import type { DesignWorkspace } from './workspace.ts';
import { readVisualEdit } from './visual-edits.ts';

export type ReviewDraft =
  | { status: 'saved'; requestId: string; title: string }
  | { status: 'blocked'; reason: string }
  | { status: 'unconfirmed'; requestId?: string; reason: string };

export function annotationRequestReason(session: AnnotationSession, mark: AnnotationRef): string | undefined {
  const { controller, source, target } = session;
  if (!target.captureUrl) return 'A stored capture is required to create a request.';
  if (!source.sourceRevision) return 'This version has no source revision. Choose a version that records one.';
  if (!mark.note.trim()) return 'Add a note describing the change first.';
  if (controller.snapshot.readOnly || !controller.snapshot.editor.document.annotations.includes(mark)
    || !sameCapture(mark.anchor, target.frame)) return 'Select a current mark on this version.';
  if (['conflict', 'unknown', 'failed'].includes(controller.snapshot.save)) return 'Resolve the annotation save first.';
  return undefined;
}

function line(value: string): string {
  return redactLocalPaths(value).replace(/[\s\u0000-\u001f\u007f]+/gu, ' ').trim();
}

function location(mark: AnnotationRef): string {
  const { target } = mark.anchor;
  const box = targetBounds(target);
  // Only the readable summary rounds the coordinates. The attached mark keeps every source pixel.
  const px = (value: number) => Math.round(value * 10) / 10;
  const xy = (p: { x: number; y: number }) => `(${px(p.x)}, ${px(p.y)})`;
  if (mark.kind === 'arrow' && target.kind === 'ink') return `from ${xy(target.points[0]!)} to ${xy(target.points[1]!)}`;
  if (!box) return '';
  const size = box.width || box.height ? ` · ${px(box.width)} × ${px(box.height)}` : '';
  return `at ${xy(box)}${size}`;
}

/** Validate the narrower Requests contract before its create call can leave even an empty draft. */
function draftContent(session: AnnotationSession, mark: AnnotationRef) {
  const { source, target } = session;
  const ref = parseSourceRef({ projectId: source.projectId, viewId: source.viewId, versionId: target.version, sourceRevision: source.sourceRevision });
  const annotation = parseAnnotationRef(mark);
  const screen = line(source.view || source.label || source.viewId);
  const name = `${screen} · v${source.ordinal}`;
  const edit = readVisualEdit(mark);
  const subject = edit ? edit.note.trim() || edit.text.trim() || `Change fill to ${edit.fill}` : mark.note;
  const title = `${Array.from(name).slice(0, 60).join('')} · ${mark.letter} — ${Array.from(line(subject)).slice(0, 70).join('')}`.trim();
  const label = line(source.label);
  const where = location(mark);
  const intent = [
    mark.note.trim(), '', label && label !== screen ? `${name} · ${label}` : name,
    `${mark.letter} · ${markName(mark)}${where ? ` ${where} px` : ''}`,
  ].join('\n');
  const evidence = parseEvidenceRef({
    evidenceId: `capture-${globalThis.crypto.randomUUID()}`, kind: 'capture', label: Array.from(name).slice(0, 140).join('').trim(),
    digest: target.frame.captureDigest, versionId: target.version,
  });
  return { ref, annotation, title, intent, evidence };
}

const changed = 'The selected screen or mark changed. Reopen it before creating a request.';

async function createDraft(workspace: DesignWorkspace, project: ProjectContext, session: AnnotationSession, mark: AnnotationRef): Promise<ReviewDraft> {
  const { source, target, controller } = session;
  const reason = annotationRequestReason(session, mark);
  if (reason) return { status: 'blocked', reason };
  if (project.id !== source.projectId || target.version !== target.frame.versionId) return { status: 'blocked', reason: changed };
  let body: ReturnType<typeof draftContent>;
  try { body = draftContent(session, mark); }
  catch { return { status: 'blocked', reason: 'Requests cannot represent this mark or source. Check its note and version details.' }; }

  try {
    // Do not infer a replacement from the latest version, even if it has the same image.
    const content = await workspace.readContent(project);
    const current = content.versions.find((v) => v.id === target.version);
    if (content.projectId !== source.projectId || current?.viewId !== source.viewId
      || current.capture.sourceRevision !== source.sourceRevision || !current.capture.captureDigest
      || !sameCapture(frameFor(current, current.capture.captureDigest), target.frame)) return { status: 'blocked', reason: changed };
    if (await controller.save() !== 'saved') return { status: 'blocked', reason: 'Save this mark first.' };
    const saved = await loadAnnotations(workspace.annotationsEnv().store, target.version);
    const stored = saved.document.annotations.find((item) => item.id === mark.id);
    if (saved.status !== 'loaded' || JSON.stringify(stored) !== JSON.stringify(mark) || annotationRequestReason(session, mark)) {
      return { status: 'blocked', reason: changed };
    }
  } catch {
    return { status: 'blocked', reason: 'The saved screen and mark could not be verified. No request was created.' };
  }

  let requestId: string | undefined;
  try {
    const request = await workspace.closure.requests.create({ title: body.title, sources: [body.ref] });
    requestId = request.state.requestId;
    if (!request.edit({ type: 'set-intent', intent: body.intent })
      || !request.edit({ type: 'add-annotation', annotation: body.annotation })
      || !request.edit({ type: 'add-evidence', evidence: body.evidence })) throw new Error('Draft edit held');
    const draft = request.state.draft;
    await request.flush();
    if (!draft || request.state.draft !== draft || request.state.unknown || request.state.save !== 'saved') throw new Error('Draft save unconfirmed');
    return { status: 'saved', requestId, title: body.title };
  } catch {
    return { status: 'unconfirmed', requestId, reason: 'A draft may exist in Requests. Check there before creating another. Nothing was sent.' };
  }
}

type Attempt = { mark: AnnotationRef; result: Promise<ReviewDraft>; saved: boolean };
const attempts = new WeakMap<AnnotationController, Map<string, Attempt>>();

function draftKey({ source, target }: AnnotationSession, mark: AnnotationRef): string {
  return JSON.stringify([source.projectId, source.viewId, source.sourceRevision, target.version, target.frame.captureDigest, mark.id]);
}

/** Survive selection changes and remounts. A partial or uncertain create must never be repeated automatically. */
export function reviewDraftFor(session: AnnotationSession, mark: AnnotationRef): Promise<ReviewDraft> | undefined {
  const attempt = attempts.get(session.controller)?.get(draftKey(session, mark));
  return attempt && (!attempt.saved || attempt.mark === mark) ? attempt.result : undefined;
}

export function createAnnotationRequest(workspace: DesignWorkspace, project: ProjectContext, session: AnnotationSession, mark: AnnotationRef): Promise<ReviewDraft> {
  if (project.id !== session.source.projectId) return Promise.resolve({ status: 'blocked', reason: changed });
  const previous = reviewDraftFor(session, mark);
  if (previous) return previous;
  const records = attempts.get(session.controller) ?? new Map<string, Attempt>();
  attempts.set(session.controller, records);
  const attempt: Attempt = { mark, result: createDraft(workspace, project, session, mark), saved: false };
  const key = draftKey(session, mark);
  records.set(key, attempt);
  void attempt.result.then((result) => {
    if (result.status === 'blocked') records.delete(key);
    else if (result.status === 'saved') attempt.saved = true;
  });
  return attempt.result;
}

// Navigation is a separate, explicit click. The host can prefer this ID when it initializes the Requests picker.
// Read without consuming during React render. Clear the hint after the host commits the selection.
const requested = new WeakMap<RequestsEnvironment, { projectId: string; requestId: string }>();

export function selectReviewRequest(env: RequestsEnvironment, projectId: string, requestId: string): void {
  requested.set(env, { projectId, requestId });
}

export function readReviewRequest(env: RequestsEnvironment, projectId: string): string | null {
  const choice = requested.get(env);
  return choice?.projectId === projectId ? choice.requestId : null;
}

export function clearReviewRequest(env: RequestsEnvironment, projectId: string, requestId: string): void {
  if (readReviewRequest(env, projectId) === requestId) requested.delete(env);
}
