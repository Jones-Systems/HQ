import { previewIdentity, previewKey, previewRoute, previewViewport, rendererPreviewBookmark, type PreviewIdentity } from './preview-navigation.ts';
import { validRegion } from './preview-frame.ts';
import type { CaptureRecord, PreviewParams, PreviewSession, PreviewValues, PreviewRect, PreviewViewport } from '@hq/contracts/preview';
import type { AgentChannelPort, AgentEvent, AgentMode, AnnotationDocument, Point, SourceFrame } from '../../annotations/src/contract.ts';
import type { Outcome } from '../../annotations/src/editor.ts';
import { LIMITS as ANNOTATION_LIMITS } from '../../annotations/src/validate.ts';
import { annotationId, versionId as annotationVersionId } from '../../annotations/src/contract.ts';
import { AnnotationController, loadAnnotations } from '../../annotations/src/controller.ts';
import { ProjectContentRepository } from '../../projects/src/repository.ts';
import { addView, addVersion, linkSource } from '../../projects/src/content.ts';
import { projectId, viewId, versionId, sourceProjectId } from '../../projects/src/ids.ts';
import { jcsDigest } from '../../flows/src/jcs.ts';
import { writeFlowRevision } from './flow-write.ts';
import { createFlowRepository } from '../../flows/src/repository.ts';
import { flowId, type FlowDocument } from '../../flows/src/contract.ts';
import { createProjectsStorage, createFlowsStorage, createAnnotationsStorage, isStoreErrorCode, type WorkspaceRecords } from '../storage/index.ts';
import type { RequestsEnvironment } from '../sections/requests/env.ts';
import { appendCapturedScreen, savePreviewRequest, type ProposalSelection } from './interactive-authoring.ts';
import type { DesignRuntimePorts, InteractiveCatalogItem } from './runtime-ports.ts';
import { authoringDigest, sameCanonical } from './canonical.ts';
import { DesignBridgeError } from './bridge-documents.ts';
import { catalogProject, interactiveTarget } from './runtime-ports.ts';
import { createProjectContentEvents, type ProjectContentEvents } from './content-events.ts';
import { designFailure, designFailureOf, DesignOperationError, isDesignFailure, toDesignOperationError, type DesignFailure, type DesignFailureContext } from './errors.ts';
import { registerProject } from './screen-versions.ts';
import { captureThumbnailRef } from './capture-thumbnail.ts';

/** Operation names are part of the backend contract (BACKEND-CONTRACT.md). */
const CAPTURE_ACCEPT: DesignFailureContext = { section: 'captures', operation: 'captures.accept', action: 'save the capture', write: true };

export interface InteractiveSnapshot {
  readonly bookmark: PreviewIdentity | null;
  readonly items: readonly InteractiveCatalogItem[];
  readonly selected: InteractiveCatalogItem | null;
  readonly session: PreviewSession | null;
  readonly capture: CaptureRecord | null;
  readonly version: string | null;
  readonly image: string | null;
  readonly annotations: AnnotationController | null;
  readonly flow: FlowDocument | null;
  readonly busy: boolean;
  readonly held: boolean;
  readonly error: string | null;
  /** The typed failure behind `error` when it has one (see `designFeedback`); cleared whenever `error` is. */
  readonly failure: DesignFailure | null;
  readonly notice: string | null;
  readonly history: readonly string[];
  readonly forwardHistory: readonly string[];
  readonly resumePage: { readonly source: string; readonly route: string; readonly viewport: PreviewViewport } | null;
}

export function captureMatches(capture: CaptureRecord, session: PreviewSession): boolean {
  return session.status === 'open' && capture.sessionId === session.sessionId && capture.versionId === session.versionId && capture.generation === session.generation
    && capture.route === session.route && capture.state === session.state
    && capture.viewport.w === session.viewport.w && capture.viewport.h === session.viewport.h && capture.viewport.dpr === session.viewport.dpr;
}

export function anchorMatches(frame: SourceFrame, capture: CaptureRecord | null, version: string | null): boolean {
  return capture !== null && frame.versionId === version && frame.route === capture.route && frame.state === capture.state
    && frame.viewport.w === capture.viewport.w && frame.viewport.h === capture.viewport.h && frame.viewport.dpr === capture.viewport.dpr
    && frame.scroll.x === capture.scroll.x && frame.scroll.y === capture.scroll.y
    && frame.captureDigest === capture.captureDigest;
}

// A page (including its query and hash) lives in memory only. The persisted bookmark remains an opaque source identity.
export function previewSourceKey(item: InteractiveCatalogItem): string {
  const target = interactiveTarget(item);
  return JSON.stringify([previewKey(previewIdentity(item)), catalogProject(item).id, item.entry.rootId, item.entry.revision, target?.kind, target?.url]);
}

/** Each controller serializes its writes. Bind each put to the revision it checked, including a missing document. */
function previewAnnotationStore(records: WorkspaceRecords, currentDraft: () => AnnotationDocument | undefined) {
  let base: { key: string; revision: number | null; draft: AnnotationDocument } | undefined;
  return createAnnotationsStorage({
    kind: records.kind, namespace: records.namespace, listDocuments: (prefix) => records.listDocuments(prefix),
    async getDocument(key) {
      const draft = currentDraft();
      const stored = await records.getDocument(key);
      base = draft && { key, revision: stored?.revision ?? null, draft };
      return stored;
    },
    async putDocument(key, value) {
      if (base?.key !== key || base.draft !== currentDraft()) throw new Error('The comment changed before it could be saved.');
      const { revision: expectedRevision, draft } = base;
      try { return await records.putDocument(key, value, { expectedRevision }); }
      catch (error) {
        // Reconcile only a real write, once. Returning its receipt here lets the controller advance its saved base.
        const stored = await records.getDocument(key).catch(() => null);
        if (isStoreErrorCode(error, 'conflict') || (error instanceof DesignBridgeError && error.kind !== 'unknown')) throw error;
        if (stored?.revision === (expectedRevision ?? 0) + 1 && currentDraft() === draft && sameCanonical(stored.value, value)) return stored;
        throw error;
      }
    },
  });
}

/** One visible host session; all authoring reuses the existing durable section repositories. */
export function createInteractiveWorkspace(records: WorkspaceRecords | null, requests: RequestsEnvironment, ports: DesignRuntimePorts,
  contentEvents: ProjectContentEvents = createProjectContentEvents()) {
  const listeners = new Set<() => void>();
  const agentListeners = new Set<(event: AgentEvent) => void>();
  const repository = records ? new ProjectContentRepository(createProjectsStorage(records), requests.clock) : null;
  const flows = records ? createFlowRepository(createFlowsStorage(records)) : null;
  const bookmarkStore = ports.previewBookmark ?? rendererPreviewBookmark;
  let state: InteractiveSnapshot = { bookmark: bookmarkStore.read(), items: [], selected: null, session: null, capture: null, version: null, image: null, annotations: null, flow: null,
    busy: false, held: false, error: null, failure: null, notice: null, history: [], forwardHistory: [], resumePage: null };
  let after = 0;
  let polling = false;
  let pollDone = Promise.resolve();
  let lifecycle = 0;
  let closing: Promise<null> | null = null;
  let mode: AgentMode = 'off';
  let unsubscribeAnnotations: (() => void) | undefined;
  let flowWritable = false;
  let operationHeld = false;
  const next = (kind: string) => `${kind}-${globalThis.crypto.randomUUID()}`;
  const update = (patch: Partial<InteractiveSnapshot>) => {
    state = { ...state, ...patch, ...(patch.error === null && !('failure' in patch) ? { failure: null } : {}) };
    for (const listener of listeners) listener();
  };
  /** One short sentence for the panel, plus the typed failure when the error has one. */
  function failureOf(error: unknown, fallback: string): { readonly message: string; readonly failure: DesignFailure | null } {
    if (isDesignFailure(error)) {
      const failure = designFailureOf(error);
      return { message: failure.description === undefined ? failure.message : `${failure.message}. ${failure.description}`, failure };
    }
    return { message: error instanceof Error ? error.message : fallback, failure: null };
  }
  async function call<R extends keyof PreviewParams>(route: R, params: PreviewParams[R]): Promise<PreviewValues[R]> {
    if (!ports.preview) throw new Error('Live preview unavailable: the desktop preview port is not connected.');
    let result;
    try { result = await ports.preview.call(route, params); }
    catch {
      if (['open', 'capture', 'navigate', 'events'].includes(route)) {
        operationHeld = true; update({ held: true });
        throw new Error(`Preview ${route} outcome is unknown. Close the preview and reconcile before continuing.`);
      }
      throw new Error(`Preview ${route} unavailable.`);
    }
    if (!result.ok) throw new Error(`Preview ${result.kind}${result.reason ? `: ${result.reason}` : ''}`);
    return result.value;
  }
  async function action<T>(run: () => Promise<T>): Promise<T | undefined> {
    if (state.busy || operationHeld) return undefined;
    const epoch = lifecycle;
    update({ busy: true, error: null, notice: null });
    try {
      await pollDone;
      if (operationHeld || epoch !== lifecycle) return undefined;
      return await run();
    }
    catch (error) {
      const { message, failure } = failureOf(error, 'Operation unavailable.');
      // A write whose result is not confirmed holds further work until the owner reopens, never a blind retry.
      if (failure?.outcome === 'unknown-effect' || /unknown|unresolved/iu.test(message)) { operationHeld = true; update({ held: true }); }
      update({ error: message, failure }); return undefined;
    }
    finally { update({ busy: false }); }
  }
  function observe(session: PreviewSession, direction?: 'back' | 'forward') {
    const previous = state.session;
    if (previous && (previous.sessionId !== session.sessionId || previous.versionId !== session.versionId)) throw new Error('Preview session changed. Reopen explicitly.');
    if (previous && session.generation < previous.generation) return;
    if (previous && session.generation === previous.generation && session.route === previous.route && session.state === previous.state
      && session.status === previous.status && session.pickQualified === previous.pickQualified && session.viewport.w === previous.viewport.w
      && session.viewport.h === previous.viewport.h && session.viewport.dpr === previous.viewport.dpr
      && session.contentSize.w === previous.contentSize.w && session.contentSize.h === previous.contentSize.h) return;
    const location = session.route + session.state;
    let { history, forwardHistory, resumePage } = state;
    if (direction === 'back' && history.at(-2) === location) {
      forwardHistory = [...forwardHistory, history.at(-1)!];
      history = history.slice(0, -1);
    } else if (history.at(-1) !== location) {
      history = [...history, location].slice(-100);
      forwardHistory = direction === 'forward' && forwardHistory.at(-1) === location ? forwardHistory.slice(0, -1) : [];
    }
    if (state.selected && session.status === 'open' && previewRoute(location, session) === location) {
      resumePage = { source: previewSourceKey(state.selected), route: location, viewport: session.viewport };
    }
    const stale = state.capture && !captureMatches(state.capture, session);
    update({ session, history, forwardHistory, resumePage, ...(stale ? { capture: null, version: null, image: null,
      notice: 'The preview changed. Capture it again to comment or save a request.' } : {}) });
  }
  async function annotationsFor(id: string, frame?: SourceFrame) {
    if (!records) throw new Error('Durable annotations unavailable.');
    const previous = state.annotations;
    if (previous?.snapshot.editor.document.versionId === id) {
      if (frame) previous.setFrame(frame);
      return previous;
    }
    const epoch = lifecycle;
    const pendingNote = previous?.snapshot.pendingNote ?? '';
    const tool = previous?.snapshot.editor.tool ?? null;
    const annotationsStore = previewAnnotationStore(records, () =>
      !operationHeld && state.version === id ? state.annotations?.snapshot.editor.document : undefined);
    const loaded = await loadAnnotations(annotationsStore, annotationVersionId(id));
    if (epoch !== lifecycle) return null;
    unsubscribeAnnotations?.(); previous?.dispose();
    const controller = new AnnotationController(loaded, { store: annotationsStore,
      ids: { adapter: 'real', next: () => annotationId(next('annotation')) },
      clipboard: { adapter: 'real', async writeText(text) { if (!globalThis.navigator?.clipboard) throw new Error('Clipboard unavailable.'); await globalThis.navigator.clipboard.writeText(text); } },
      ...(state.session?.pickQualified ? { agent } : {}) });
    if (frame) controller.setFrame(frame);
    controller.setPendingNote(pendingNote); controller.selectTool(tool);
    unsubscribeAnnotations = controller.subscribe(() => update({ annotations: controller }));
    update({ annotations: controller });
    return controller;
  }
  async function acceptCapture(capture: CaptureRecord) {
    const epoch = lifecycle;
    const session = state.session;
    const selected = state.selected;
    if (!repository) throw new DesignOperationError(designFailure('unavailable', CAPTURE_ACCEPT, { reason: 'no-storage' }));
    if (!session || !selected || !captureMatches(capture, session) || !/^sha256:[0-9a-f]{64}$/u.test(capture.captureDigest)) {
      throw new DesignOperationError(designFailure('stale', CAPTURE_ACCEPT, { reason: 'capture-changed',
        description: 'The page changed after it was captured. Capture it again.' }));
    }
    // Host session identity stays native. Saved versions identify immutable capture frames, including empty state and scroll.
    const binding = { sourceProjectId: String(selected.entry.sourceProjectId), sourceRevision: selected.entry.revision ?? null,
      route: capture.route, state: capture.state, viewport: capture.viewport, scroll: capture.scroll, captureDigest: capture.captureDigest };
    const savedVersion = versionId(`capture-${(await authoringDigest(binding)).slice('sha256:'.length)}`);
    const project = catalogProject(selected);
    const vid = viewId(`interactive-${selected.entry.sourceProjectId}`);
    // The host stored the PNG under its digest before it returned the record. Its size is not in the record, so the
    // thumbnail is described from the stored bytes, and only when they qualify; otherwise the version has none.
    const thumbnail = await captureThumbnailRef(records ? (digest) => records.getBlob(digest) : null, capture.captureDigest);
    // Readers re-read after any attempt: success, a definite failure (their cache may be stale) or an unknown outcome.
    try {
      await repository.update(projectId(project.id), (content, now) => {
        if (content.versions.some((version) => version.id === savedVersion)) return content;
        let nextContent = linkSource(content, sourceProjectId(selected.entry.sourceProjectId), selected.entry.revision ?? null, now);
        if (!nextContent.views.some((view) => view.id === vid)) nextContent = addView(nextContent, { id: vid, title: project.name, kind: 'prototype' }, now);
        return addVersion(nextContent, { id: savedVersion, viewId: vid, label: `Live capture ${capture.route}`.slice(0, 300),
          origin: 'owner-created', capture: { route: capture.route + capture.state, viewport: capture.viewport, captureDigest: capture.captureDigest,
            contentSize: capture.contentSize, scroll: capture.scroll, capturedAt: capture.capturedAt,
            ...(selected.entry.revision ? { sourceRevision: selected.entry.revision } : {}) },
          ...(thumbnail ? { thumbnail } : {}) }, now);
      });
      // A captured external project joins the same gallery as projects created here. Browsing alone never registers it.
      if (records) await registerProject(records, project.id, project.name);
    } catch (error) {
      throw toDesignOperationError(error, CAPTURE_ACCEPT);
    } finally {
      contentEvents.notify(project.id);
    }
    if (epoch !== lifecycle) return false;
    if (!state.session || !captureMatches(capture, state.session)) throw new Error('The preview changed. Capture the page again.');
    const controller = await annotationsFor(savedVersion, { ...capture, versionId: annotationVersionId(savedVersion) });
    if (!controller || epoch !== lifecycle) return false;
    if (!state.session || !captureMatches(capture, state.session)) throw new Error('The preview changed. Capture the page again.');
    update({ capture, version: savedVersion, image: state.capture?.captureDigest === capture.captureDigest ? state.image : null });
    return true;
  }
  async function showImage(capture: CaptureRecord) {
    if (state.capture !== capture) return false;
    if (state.image) return true;
    const image = await call('image', { captureId: capture.captureId });
    if (state.capture !== capture) return false;
    if (!image.startsWith('data:image/png;base64,') || image.length > 24 * 1024 * 1024) throw new Error('The capture is saved, but its image is unavailable.');
    update({ image });
    return true;
  }

  async function saveMarks(controller: AnnotationController) {
    if (!records || controller.snapshot.readOnly) throw new Error('These comments are read-only.');
    try { await controller.save(); }
    catch { throw new Error('Comment save outcome is unresolved. Reopen this capture to check the saved comments.'); }
  }
  const agent: AgentChannelPort = {
    adapter: 'real',
    setMode(nextMode) {
      const changed = nextMode !== mode;
      if (!changed && nextMode === 'off') return;
      mode = nextMode;
      // A finished action's notice would otherwise hide the new mode's instruction in the context line.
      if (changed && state.notice) update({ notice: null });
      const session = state.session;
      if (!session) return;
      // Placement and in-site navigation advance the host generation between polls. Setting a mode is
      // idempotent and sends nothing, so one stale reply re-reads the session and reapplies the mode.
      const apply = async (current: PreviewSession, retry: boolean): Promise<void> => {
        try { await call('mode', { sessionId: current.sessionId, generation: current.generation, mode: nextMode }); }
        catch (error) {
          if (!retry || !(error instanceof Error) || error.message !== 'Preview stale: navigation') throw error;
          const latest = await call('status', { sessionId: current.sessionId });
          if (mode !== nextMode || state.session?.sessionId !== current.sessionId) return;
          observe(latest);
          await apply(latest, false);
        }
      };
      void apply(session, true).catch((error: unknown) => {
        if (mode === nextMode && state.session?.sessionId === session.sessionId) {
          update({ error: error instanceof Error ? error.message : 'Pick/Cite unavailable.' });
        }
      });
    },
    async resolve(requests) {
      const session = state.session;
      if (!session || !state.capture || !captureMatches(state.capture, session)) throw new Error('Capture is stale. Capture this frame before resolving.');
      return call('resolve', { sessionId: session.sessionId, generation: session.generation, requests });
    },
    subscribe(listener) { agentListeners.add(listener); return () => { agentListeners.delete(listener); }; },
  };
  async function close() {
    const epoch = ++lifecycle;
    await pollDone;
    if (epoch !== lifecycle) return;
    const session = state.session;
    if (session) {
      closing ??= call('close', { sessionId: session.sessionId }).finally(() => { closing = null; });
      await closing;
    }
    if (epoch !== lifecycle) return;
    const controller = state.annotations;
    unsubscribeAnnotations?.(); unsubscribeAnnotations = undefined;
    update({ session: null, capture: null, version: null, image: null, annotations: null, history: [], forwardHistory: [],
      ...(!operationHeld ? { error: null, notice: null } : {}) });
    controller?.dispose(); agentListeners.clear(); mode = 'off'; after = 0;
    return epoch;
  }
  async function closePreview() {
    if (!state.session) { lifecycle++; return; }
    const alreadyBusy = state.busy;
    if (!alreadyBusy) update({ busy: true });
    try { await close(); }
    catch (error) { update({ error: error instanceof Error ? error.message : 'Preview close unavailable.' }); }
    finally { if (!alreadyBusy) update({ busy: false }); }
  }
  async function open(viewport?: PreviewViewport, page?: string) {
    const selected = state.selected;
    if (!selected || !records || !ports.onSelectProject) throw new Error('Select a connected source project before opening.');
    const target = interactiveTarget(selected);
    if (!target) throw new Error('This source has no available interactive presentation. Stills remain static references.');
    const size = viewport ?? previewViewport(target.kind === 'web-prototype' ? 'phone' : 'desktop')!;
    const address = new URL(target.url);
    if (page !== undefined) {
      const requested = new URL(page, address);
      if (previewRoute(page, { route: '/' }) !== page || requested.origin !== address.origin || requested.href.length > 2048) {
        throw new Error('This page cannot be reopened at that size. Return to the start page first.');
      }
      address.href = requested.href;
    }
    const epoch = await close();
    if (epoch !== lifecycle || selected !== state.selected) return;
    const id = annotationVersionId(next('version'));
    const session = await call('open', { versionId: id, url: address.href, label: selected.entry.displayName, viewport: size });
    if (epoch !== lifecycle) { await call('close', { sessionId: session.sessionId }); return; }
    if (session.versionId !== id) { await call('close', { sessionId: session.sessionId }); throw new Error('Preview returned a different version.'); }
    observe(session);
    await annotationsFor(id);
  }
  async function navigate(input: string | undefined, direction?: 'back' | 'forward') {
    const session = state.session;
    if (!session || input === undefined) return;
    const route = previewRoute(input, session);
    if (!route) throw new Error('Enter a path starting with / or a section starting with # on this site.');
    const observed = await call('navigate', { sessionId: session.sessionId, route });
    // Commit history only after a successful navigation, using the page reported by the host (including redirects).
    if (state.session?.sessionId === session.sessionId) observe(observed, direction);
  }

  async function currentCapture(version: string | null) {
    const session = state.session;
    if (!session || !version || !state.capture || !state.selected) return null;
    const latest = await call('status', { sessionId: session.sessionId });
    if (state.session?.sessionId !== session.sessionId) return null;
    observe(latest);
    if (state.version !== version || !state.capture || !captureMatches(state.capture, latest)) return null;
    return { capture: state.capture, version, selected: state.selected };
  }
  return {
    snapshot: () => state,
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    available: records !== null && ports.preview !== undefined,
    catalogAvailable: ports.sources !== undefined,
    selectProjectAvailable: ports.onSelectProject !== undefined,
    refresh: () => action(async () => {
      if (!ports.sources) throw new Error('Source catalogs unavailable. Connect an enrolled source in Settings.');
      const items = await ports.sources.list();
      if (state.selected) {
        const selected = items.find((item) => item.entry.sourceProjectId === state.selected?.entry.sourceProjectId && item.entry.hostId === state.selected.entry.hostId) ?? null;
        if (!selected || catalogProject(selected).id !== catalogProject(state.selected).id || selected.entry.revision !== state.selected.entry.revision || JSON.stringify(selected.entry.metadata) !== JSON.stringify(state.selected.entry.metadata)
          || !interactiveTarget(selected)) await close();
        update({ selected });
      }
      update({ items });
    }),
    select: (item: InteractiveCatalogItem) => action(async () => {
      const epoch = await close();
      if (epoch !== lifecycle) return;
      const selected = state.items.find((candidate) => candidate.entry.sourceProjectId === item.entry.sourceProjectId && candidate.entry.hostId === item.entry.hostId);
      if (!selected) throw new Error('Source selection is stale. Refresh the catalog.');
      if (!interactiveTarget(selected)) throw new Error('This source has no available interactive presentation.');
      flowWritable = false;
      const bookmark = previewIdentity(selected);
      bookmarkStore.write(bookmark);
      update({ selected, flow: null, bookmark });
      const project = catalogProject(selected);
      ports.onSelectProject?.({ id: project.id, label: project.name, navigation: 'preserve-design' });
      const existing = await flows?.load(flowId(`interactive-${selected.entry.sourceProjectId}`));
      if (epoch !== lifecycle) return;
      if (existing && existing.status !== 'ok' && existing.status !== 'missing') throw new Error('Saved interactive flow is invalid or unsupported; it was not replaced.');
      flowWritable = existing?.status === 'ok' || existing?.status === 'missing';
      update({ flow: existing?.status === 'ok' ? existing.flow : null });
      return true;
    }),
    open: (viewport?: PreviewViewport) => action(() => open(viewport)),
    resume: () => action(() => {
      const { resumePage, selected } = state;
      return resumePage && selected && previewSourceKey(selected) === resumePage.source
        ? open(resumePage.viewport, resumePage.route) : open();
    }),
    resize: (viewport: PreviewViewport) => action(async () => {
      const session = state.session;
      if (!session) return;
      const current = await call('status', { sessionId: session.sessionId });
      if (state.session?.sessionId !== session.sessionId) return;
      observe(current);
      if (current.generation !== state.session.generation || current.status !== 'open') throw new Error('Check the current page before resizing the preview.');
      if (current.viewport.w === viewport.w && current.viewport.h === viewport.h && current.viewport.dpr === viewport.dpr) return;
      const { history, forwardHistory } = state;
      const location = current.route + current.state;
      await open(viewport, location);
      const reopened = state.session;
      if (reopened && reopened.route + reopened.state === location) update({ history, forwardHistory });
    }),
    close: closePreview,
    deactivate: closePreview,
    navigate: (route: string) => action(() => navigate(route)),
    back: () => action(() => navigate(state.history.at(-2), 'back')),
    forward: () => action(() => navigate(state.forwardHistory.at(-1), 'forward')),
    async place(rect: PreviewRect, visible: boolean) {
      const session = state.session;
      if (!session) return;
      try { const nextSession = await call('place', { sessionId: session.sessionId, rect, visible }); if (state.session?.sessionId === session.sessionId) observe(nextSession); }
      catch (error) { if (state.session?.sessionId === session.sessionId) update({ error: error instanceof Error ? error.message : 'Preview placement unavailable.' }); }
    },
    async poll() {
      if (polling || state.busy || operationHeld || !state.session) return;
      polling = true;
      const epoch = lifecycle;
      let releasePoll!: () => void;
      pollDone = new Promise<void>((resolve) => { releasePoll = resolve; });
      const sessionId = state.session.sessionId;
      try {
        const session = await call('status', { sessionId });
        if (epoch !== lifecycle || state.session?.sessionId !== sessionId) return;
        observe(session);
        if (mode === 'off' || !session.pickQualified || session.status !== 'open') return;
        const batch = await call('events', { sessionId, after });
        if (epoch !== lifecycle || state.session?.sessionId !== sessionId) return;
        for (const event of batch.events) {
          if (event.sequence <= after) continue;
          after = event.sequence;
          if ((event.event.type === 'element-picked' ? 'pick' : 'cite') !== mode || event.generation !== state.session.generation || !captureMatches(event.capture, state.session)
            || event.event.generation !== event.generation || event.event.frame.scroll.x !== event.capture.scroll.x
            || event.event.frame.scroll.y !== event.capture.scroll.y || event.event.frame.viewport.w !== event.capture.viewport.w
            || event.event.frame.viewport.h !== event.capture.viewport.h || event.event.frame.viewport.dpr !== event.capture.viewport.dpr) {
            update({ notice: 'The page or tool changed. Mark the current page again.' }); continue;
          }
          if (!await acceptCapture(event.capture)) return;
          for (const listener of agentListeners) listener(event.event);
          const controller = state.annotations;
          const outcome = controller?.snapshot.lastOutcome;
          if (!controller || outcome?.status !== 'applied' || !outcome.created) throw new Error('That mark could not be added. Check the capture and the selected tool.');
          await saveMarks(controller);
          if (state.error?.startsWith('Preview stale: mark-')) update({ error: null });
          if (await showImage(event.capture)) update({ notice: `Saved ${outcome.created.letter}. Edit the comment in Review.` });
        }
        after = Math.max(after, batch.after);
      } catch (error) {
        const { message, failure } = failureOf(error, 'Preview observation unavailable.');
        if (failure?.outcome === 'unknown-effect' || /unknown|unresolved/iu.test(message)) { operationHeld = true; update({ held: true }); }
        update({ error: message, failure });
      } finally { polling = false; releasePoll(); }
    },
    capture: () => action(async () => {
      if (!state.session) return;
      const before = state.session;
      const latest = await call('status', { sessionId: before.sessionId });
      if (state.session?.sessionId !== before.sessionId) return;
      observe(latest);
      const session = state.session!;
      const capture = await call('capture', { sessionId: session.sessionId, expectedGeneration: session.generation });
      if (!await acceptCapture(capture)) return;
      if (!await showImage(capture)) return;
      update({ notice: 'Coherent capture saved.' });
      return capture;
    }),
    saveAnnotations: (version = state.version) => action(async () => {
      const current = await currentCapture(version);
      const controller = state.annotations;
      if (!current || !controller?.snapshot.frame || !anchorMatches(controller.snapshot.frame, current.capture, version)) {
        throw new Error('Capture the current page to save its comments.');
      }
      await saveMarks(controller);
      update({ notice: 'Annotations saved on this device.' });
    }),
    editMark: (version: string, edit: (controller: AnnotationController) => Outcome) => action(async () => {
      const current = await currentCapture(version);
      const controller = state.annotations;
      if (!current || !controller?.snapshot.frame || !anchorMatches(controller.snapshot.frame, current.capture, version)) {
        throw new Error('The capture changed. Check the new capture before editing.');
      }
      if (controller.snapshot.readOnly) throw new Error('These comments are read-only.');
      const outcome = edit(controller);
      if (outcome.status === 'rejected') throw new Error('This comment could not be changed. Check the selected mark and try again.');
      await saveMarks(controller);
      update({ notice: 'Comments saved on this device.' });
      return true;
    }),
    comment: (version: string, kind: 'label' | 'box', points: readonly Point[], note: string) => action(async () => {
      const current = await currentCapture(version);
      const controller = state.annotations;
      if (!current || !state.image || !controller?.snapshot.frame || !anchorMatches(controller.snapshot.frame, current.capture, version)) {
        throw new Error('The capture changed. Choose a spot on the current capture.');
      }
      const { viewport, scroll, route, state: hash } = current.capture;
      if (controller.snapshot.readOnly || route.length > ANNOTATION_LIMITS.route || hash.length > ANNOTATION_LIMITS.state) {
        throw new Error('This capture cannot accept comments.');
      }
      if (!note.trim() || points.length !== (kind === 'label' ? 1 : 2)
        || !points.every(({ x, y }) => x >= scroll.x && y >= scroll.y && x <= scroll.x + viewport.w && y <= scroll.y + viewport.h)
        || (kind === 'box' && !validRegion(points[0]!, points[1]!))) {
        throw new Error('Choose a point or draw an area on the capture and add a comment.');
      }
      controller.selectTool(kind);
      const outcome = controller.draw(kind, points, note.trim());
      controller.selectTool(null);
      if (outcome.status !== 'applied' || !outcome.created) throw new Error('The comment could not be added to this capture.');
      await saveMarks(controller);
      update({ notice: `Comment ${outcome.created.letter} saved on this device.` });
      return outcome.created;
    }),
    resolve: (version = state.version) => action(async () => {
      if (!await currentCapture(version)) throw new Error('Capture the current page to check anchors.');
      await state.annotations?.refreshResolution();
      update({ notice: 'Anchors checked. The original positions are unchanged.' });
    }),
    addScreen: (version = state.version) => action(async () => {
      if (!flowWritable) throw new Error('Saved interactive flow is unavailable or read-only.');
      const bound = await currentCapture(version);
      if (!bound || !flows) throw new Error('Capture the current frame before adding a screen.');
      const { capture, selected } = bound;
      const id = flowId(`interactive-${selected.entry.sourceProjectId}`);
      const loaded = await flows.load(id);
      if (loaded.status !== 'ok' && loaded.status !== 'missing') throw new Error('Saved interactive flow is invalid or unsupported. It was not replaced.');
      const current = loaded.status === 'ok' ? loaded.flow : null;
      if (current && String(current.projectId) !== catalogProject(selected).id) throw new Error('Saved interactive flow belongs to a different project.');
      if (state.capture !== capture) throw new Error('The capture changed. Check the current screen before adding it.');
      update({ flow: current });
      const flow = appendCapturedScreen(current, selected, capture, bound.version, next('screen'));
      const digest = await jcsDigest(flow);
      if (state.capture !== capture) throw new Error('The capture changed. Check the current screen before adding it.');
      // Flows read the project's saved flows; tell them after the write, and after one whose result is unknown.
      const result = await writeFlowRevision(flows, flow, loaded.status === 'ok' ? loaded.revision : null, digest);
      contentEvents.notify(catalogProject(selected).id);
      if (result.status === 'conflict') throw new Error('The flow changed before the screen was added. Review the current flow and try again.');
      if (result.status === 'uncertain') throw new Error('Flow save outcome is unknown. Reopen and check the current flow before continuing.');
      if (result.status === 'failed') throw new Error(result.reason);
      update({ flow, notice: `Screen ${flow.screens.length} saved to this project’s flow.` });
    }),
    createProposal: (intent: string, selection?: ProposalSelection) => {
      const expected = selection?.version ?? state.version;
      const included = selection ? new Set(selection.annotationIds) : null;
      return action(async () => {
        const bound = await currentCapture(expected);
        if (!bound?.selected.entry.revision || !intent.trim()) throw new Error('A current capture, source revision and change description are required.');
        const { capture, selected, version } = bound;
        const annotations = state.annotations;
        const marks = (annotations?.snapshot.editor.document.annotations ?? []).filter((mark) =>
          anchorMatches(mark.anchor, capture, version) && (!included || included.has(mark.id)));
        if (included && marks.length !== included.size) throw new Error('The selected comments changed. Review what will be included.');
        if (state.capture !== capture) throw new Error('The capture changed. Check what will be included before saving.');
        // Only Requests/Runs can freeze a draft or explicitly confirm a send.
        const requestId = await savePreviewRequest(requests, selected, capture, version, intent.trim(), marks, next('capture'));
        update({ notice: 'Unsent request saved on this device. Open Requests to review it.' });
        return requestId;
      });
    },
  };
}
export type InteractiveWorkspace = ReturnType<typeof createInteractiveWorkspace>;
