import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button, IconButton, StatusChip } from '@hq/ui';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { previewSourceKey } from '../interactive-workspace.ts';
import { draftHold, reviewDraftFor, type CommentDraft, type ReviewDraftStore } from '../interactive-drafts.ts';
import { describePreviewError, fitFrame, frameFullyVisible, reviewBeside, stageHeightBudget, type FrameBox, type FrameFit } from '../preview-frame.ts';
import { findPreview, openPreviewSource, PREVIEW_SIZES, previewCollection, previewGroups, previewIdentity, previewKey, previewKind, previewUnavailableReason, previewViewport } from '../preview-navigation.ts';
import { catalogProject, interactiveTarget, type InteractiveCatalogItem } from '../runtime-ports.ts';
import { matchesPreview, samePreviewSource } from '../source-binding.ts';
import { useDesignProject, useDesignWorkspace } from '../workspace-context.tsx';
import { useProtectLiveDrafts } from '../ReviewCloseBoundary.tsx';
import { InteractiveAction } from './InteractiveAction.tsx';
import { InteractiveCapture } from './InteractiveCapture.tsx';
import { InteractiveEdit, type EditSession } from './InteractiveEdit.tsx';
import { CapturedFlow, InteractiveReview } from './InteractiveReview.tsx';
import { SourceBinding } from './SourceBinding.tsx';
import './interactive-workbench.css';

const MODES = [{ tool: null, label: 'Browse', short: 'Browse' }, { tool: 'pick', label: 'Pick element', short: 'Pick' },
  { tool: 'cite', label: 'Cite selected text', short: 'Cite' }] as const;
const OVERLAYS = '[role="dialog"], [aria-modal="true"], dialog[open], [data-hq-overlay="open"]';
const RESIZE_HINT = 'Changing size reloads this page. Unsaved changes on the site may be lost.';
const noDraft = (): ReturnType<ReviewDraftStore['snapshot']> | null => null;
const noSubscription = () => () => {};
const paths = {
  back: 'M19 12H5m6 6-6-6 6-6', forward: 'M5 12h14m-6-6 6 6-6 6', close: 'M6 6l12 12M18 6 6 18',
  comment: 'M4 4h16v13H9l-5 4zM8 9h8m-8 4h5',
  capture: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  review: 'M4 4h16v16H4zM14 4v16M7 9h4m-4 4h3',
};

function Glyph({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75"
    strokeLinejoin="round" strokeLinecap="round"><path d={paths[name]} /></svg>;
}

function Sizes() {
  return PREVIEW_SIZES.map(({ id, label, viewport }) => <option key={id} value={id}>{label} · {viewport.w} × {viewport.h}</option>);
}

function scrollportOf(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === 'auto' || overflowY === 'scroll') return node;
  }
  return null;
}

function innerBox(element: HTMLElement): FrameBox {
  const rect = element.getBoundingClientRect();
  return { x: rect.x + element.clientLeft, y: rect.y + element.clientTop, width: element.clientWidth, height: element.clientHeight };
}

/**
 * The live site is a native view composited above this renderer, so it cannot be clipped or covered.
 * The frame element is sized to the logical viewport and is the only region the view may occupy.
 */
export function InteractivePanel({ context: shell, navigate }: Pick<DesignSectionProps, 'context' | 'navigate'>) {
  const workspace = useDesignWorkspace();
  const { interactive, projectPreviews } = workspace;
  const context = useDesignProject(shell);
  const snapshot = useSyncExternalStore(interactive.subscribe, interactive.snapshot, interactive.snapshot);
  const { selected, session, annotations, capture, error, version, image } = snapshot;
  const [repair, setRepair] = useState<InteractiveCatalogItem | null>(null);
  const [choice, setChoice] = useState<{ item: InteractiveCatalogItem; id: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [problem, setProblem] = useState('');
  const busy = snapshot.busy || snapshot.held || checking;
  const revealedSession = useRef<string | null>(null);
  const panel = useRef<HTMLElement>(null);
  const workbench = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const closePreview = useRef<HTMLButtonElement>(null);
  const review = useRef<HTMLElement>(null);
  const [route, setRoute] = useState('');
  const [device, setDevice] = useState('auto');
  const store = session && selected && context.id === catalogProject(selected).id ? reviewDraftFor(workspace, selected) : null;
  useProtectLiveDrafts(store);
  const local = useSyncExternalStore(store?.subscribe ?? noSubscription, store?.snapshot ?? noDraft, noDraft);
  const drafts = store && local ? { store, ...local } : null;
  const draftBusy = !drafts || !!draftHold(drafts);
  // Pick and Cite consume the controller's note before the mark write finishes. Keep the
  // local copy until that exact note was consumed and the annotation save was confirmed.
  const armed = useRef<{ sessionId: string; text: string; store: ReviewDraftStore } | null>(null);
  const note = annotations?.snapshot.pendingNote;
  useEffect(() => {
    if (!session || !store) { armed.current = null; return; }
    if (note && local?.status === 'loading') {
      armed.current = null;
      annotations?.setPendingNote('');
      return;
    }
    if (note) armed.current = { sessionId: session.sessionId, text: note, store };
    const prior = armed.current;
    const created = annotations?.snapshot.lastOutcome;
    if (!note && prior?.store === store && prior.sessionId === session.sessionId && annotations?.snapshot.save === 'saved'
      && created?.status === 'applied' && created.created?.note === prior.text && store.snapshot().nextNote === prior.text) {
      armed.current = null;
      store.nextNote('');
    }
  }, [session, annotations, note, snapshot, store, local?.status]);
  // A status poll can retire the frame (and its region editor) while a mockup is open.
  // Keep the original session and writer here so neither input nor Quit protection follows the live page.
  const [visual, setVisual] = useState<{
    edit: EditSession;
    writer: ReviewDraftStore;
    region?: { seed: CommentDraft | undefined };
  } | null>(null);
  const [editorVersion, setEditorVersion] = useState<string | null>(null);
  const [explanation, explain] = useState<string | null>(null);
  const editing = !!drafts && !!version && !!image && !!capture && editorVersion === version;
  const suspended = useRef(false);
  suspended.current = !!visual || editing || session?.status === 'crashed';
  const [fit, setFit] = useState<FrameFit | null>(null);
  const [beside, setBeside] = useState(false);
  const [paused, setPaused] = useState(false);
  const fitted = useRef(false);
  fitted.current = fit !== null && fit.width > 0;
  const placeNow = useRef<(() => void) | null>(null);
  const viewportW = session?.viewport.w, viewportH = session?.viewport.h;
  useEffect(() => {
    let mounted = true;
    let pending = interactive.catalogAvailable;
    const flush = () => {
      const state = interactive.snapshot();
      if (!mounted || !pending || state.busy || state.held) return;
      pending = false;
      void interactive.refresh();
    };
    const offCatalog = projectPreviews?.subscribe?.(() => { pending = true; flush(); });
    const offBusy = interactive.subscribe(flush);
    queueMicrotask(flush);
    return () => { mounted = false; offCatalog?.(); offBusy(); void interactive.deactivate(); };
  }, [interactive, projectPreviews]);
  useEffect(() => { explain(null); }, [session?.sessionId, snapshot.busy]);
  useEffect(() => { if (session) setRoute(session.route + session.state); }, [session?.sessionId, session?.route, session?.state]);
  useEffect(() => { if (editorVersion && editorVersion !== version) setEditorVersion(null); }, [editorVersion, version]);
  useEffect(() => {
    if (!session) return;
    const timer = globalThis.setInterval(() => { void interactive.poll(); }, 500);
    return () => globalThis.clearInterval(timer);
  }, [interactive, session?.sessionId]);
  // Fit the logical viewport into the stage width and one scrollport height, never enlarging the page.
  useLayoutEffect(() => {
    const root = panel.current, bench = workbench.current, box = stage.current;
    if (!root || !bench || !box || !viewportW || !viewportH) { setFit(null); return; }
    const scroller = scrollportOf(root);
    const measure = () => {
      const rootRect = root.getBoundingClientRect(), stageRect = box.getBoundingClientRect(), benchRect = bench.getBoundingClientRect();
      const height = stageHeightBudget(scroller?.clientHeight ?? window.innerHeight, stageRect.top - rootRect.top, benchRect.bottom - stageRect.bottom);
      setBeside(reviewBeside(root.clientWidth, height, { w: viewportW, h: viewportH }));
      const next = fitFrame({ width: box.clientWidth, height }, { w: viewportW, h: viewportH });
      setFit((previous) => previous && previous.width === next.width && previous.height === next.height ? previous : next);
    };
    const size = new ResizeObserver(measure); size.observe(root); size.observe(bench); size.observe(box); if (scroller) size.observe(scroller);
    window.addEventListener('resize', measure);
    measure();
    return () => { size.disconnect(); window.removeEventListener('resize', measure); };
  }, [session?.sessionId, viewportW, viewportH, beside]);
  useLayoutEffect(() => {
    const element = frame.current;
    if (!element || !session) return;
    const scroller = panel.current ? scrollportOf(panel.current) : null;
    let previous = '', last: { x: number; y: number; width: number; height: number } | null = null;
    const send = (placement: NonNullable<typeof last>, visible: boolean) => {
      const key = JSON.stringify([placement, visible]);
      if (key === previous) return;
      previous = key;
      void interactive.place(placement, visible);
    };
    const place = () => {
      // Unfitted boxes (the pre-fit fallback, a collapsed panel) are never sent: an oversized placement could
      // land after the fitted one. The last fitted placement is hidden instead, which keeps its size.
      if (!fitted.current) { setPaused(false); if (last) send(last, false); return; }
      const rect = element.getBoundingClientRect();
      const clips = [{ x: 0, y: 0, width: window.innerWidth, height: window.innerHeight }, ...(scroller ? [innerBox(scroller)] : [])];
      const inView = frameFullyVisible({ x: rect.x, y: rect.y, width: rect.width, height: rect.height }, clips);
      const visible = inView && !suspended.current && !document.hidden && !document.querySelector(OVERLAYS);
      setPaused(!inView && rect.width >= 1 && rect.height >= 1);
      // Keep the exact fitted native size while hidden. Layout shifts in the capture editor (e.g. the
      // arrival of a scrollbar) must not advance the host generation and invalidate that capture.
      if (!visible || rect.width < 1 || rect.height < 1) { if (last) send(last, false); return; }
      last = { x: Math.round(rect.x), y: Math.round(rect.y), width: Math.round(rect.width), height: Math.round(rect.height) };
      send(last, true);
    };
    const size = new ResizeObserver(place); size.observe(element);
    if (panel.current) size.observe(panel.current);
    if (scroller) size.observe(scroller);
    const overlays = new MutationObserver(place); overlays.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'role', 'aria-modal', 'hidden', 'data-hq-overlay'] });
    window.addEventListener('resize', place); document.addEventListener('scroll', place, true); document.addEventListener('visibilitychange', place);
    place(); placeNow.current = place;
    return () => { placeNow.current = null; size.disconnect(); overlays.disconnect(); window.removeEventListener('resize', place); document.removeEventListener('scroll', place, true); document.removeEventListener('visibilitychange', place); };
  }, [interactive, session?.sessionId]);
  // A fit that leaves the frame box unchanged produces no resize observation, so place explicitly.
  useLayoutEffect(() => { placeNow.current?.(); }, [fit, beside, editing, visual, session?.status]);
  useEffect(() => {
    if (!session) { revealedSession.current = null; return; }
    if (snapshot.busy || revealedSession.current === session.sessionId) return;
    revealedSession.current = session.sessionId;
    panel.current?.scrollIntoView({ block: 'start' });
    closePreview.current?.focus({ preventScroll: true });
  }, [session?.sessionId, snapshot.busy]);
  const grouped = previewGroups(snapshot.items);
  const bookmark = snapshot.bookmark;
  const resume = bookmark && findPreview(snapshot.items, bookmark);
  const lastPage = resume && snapshot.resumePage?.source === previewSourceKey(resume) ? snapshot.resumePage : null;
  const pending = snapshot.held ? 'Check the earlier action before continuing.' : checking ? 'Checking the capture destination…'
    : snapshot.busy ? 'Wait for the current action to finish.' : null;
  const connection = !interactive.catalogAvailable ? 'Source catalog not connected. Enroll a source in Settings.'
    : !interactive.available ? 'Live preview needs durable storage and a desktop preview connection.'
    : !interactive.selectProjectAvailable ? 'Project selection is unavailable in this workspace.' : null;
  const repairing = repair && findPreview(snapshot.items, previewIdentity(repair));
  const source = repairing && repair && samePreviewSource(repair, repairing) ? repairing : selected;
  const destination = source && projectPreviews?.destination(source);
  const savedId = destination?.projectId ?? '';
  const chosenId = choice && source && destination && samePreviewSource(choice.item, source)
    && projectPreviews?.destination(choice.item)?.revision === destination.revision
    && (!choice.id || destination.projects.some(project => project.id === choice.id)) ? choice.id : savedId;
  const unsaved = chosenId !== savedId ? 'Apply the change or press Escape in the destination picker to cancel.' : null;
  // Website and gallery actions open through the same workspace as the picker.
  useLayoutEffect(() => { interactive.setDestinationEditing(!!unsaved); }, [interactive, unsaved]);
  const openReason = pending ?? connection ?? unsaved ?? (!source ? 'Choose a source project first.'
    : !interactiveTarget(source) ? previewUnavailableReason(source)
    : catalogProject(source).id !== context.id ? 'Select this source in the project context before opening it.' : null);

  const saveDestination = async (projectId: string | null) => {
    if (!source || !projectPreviews || pending || connection) return;
    setChecking(true);
    setProblem('');
    try {
      const enrolled = await projectPreviews.saveBinding(source, projectId);
      // Refresh invalidates the prior selection. Keep the verified source’s
      // picker mounted while the new destination is checked and selected.
      setRepair(enrolled);
      await interactive.refresh();
      if (!panel.current) return;
      const latest = interactive.snapshot();
      const item = findPreview(latest.items, previewIdentity(source));
      if (latest.busy || latest.held || latest.session || latest.error || !item || !samePreviewSource(enrolled, item)
        || (item.project?.id ?? null) !== projectId) {
        setProblem('The destination was saved. Refresh sources to check it before opening.');
        return;
      }
      setChoice(null);
      interactive.setDestinationEditing(false);
      await interactive.select(item);
      setRepair(null);
    } catch {
      setChoice(null);
      setProblem('Couldn’t confirm the change. Check the current destination before trying again.');
      await interactive.refresh();
    } finally { setChecking(false); }
  };

  const openChecked = async (item: InteractiveCatalogItem, restore = false) => {
    if (pending || connection || unsaved || (!restore && openReason)) return;
    setProblem('');
    await interactive.refresh();
    if (!panel.current) return;
    const latest = interactive.snapshot();
    const identity = previewIdentity(item);
    const current = findPreview(latest.items, identity);
    if (latest.busy || latest.held || latest.session || latest.error || !matchesPreview(item, current)
      || (!restore && current !== latest.selected)) {
      setProblem('Couldn’t confirm the source and destination. Check them before opening.');
      return;
    }
    if (restore) await openPreviewSource(interactive, identity, true);
    else await interactive.open(previewViewport(device));
  };

  const showPreview = () => {
    setEditorVersion(null);
    panel.current?.scrollIntoView({ block: 'start' });
    workbench.current?.querySelector<HTMLElement>('.hqw-modes [aria-pressed="true"]')?.focus({ preventScroll: true });
  };
  const showReview = () => {
    setEditorVersion(null);
    if (!review.current) return;
    review.current.scrollTop = 0;
    if (beside) panel.current?.scrollIntoView({ block: 'start' });
    else review.current.scrollIntoView({ block: 'start' });
    review.current.focus({ preventScroll: true });
  };
  const takeCapture = async (mark: boolean) => {
    if (busy || !session || !selected) return;
    if (projectPreviews) {
      setChecking(true);
      try {
        await projectPreviews.validate(selected);
      } catch {
        if (interactive.snapshot().session?.sessionId === session.sessionId) {
          setProblem('Couldn’t verify the source and destination. Check them before capturing again.');
          await interactive.close();
          if (!interactive.snapshot().session) await interactive.refresh();
        }
        return;
      } finally { setChecking(false); }
      const latest = interactive.snapshot();
      if (!panel.current || latest.session?.sessionId !== session.sessionId || !matchesPreview(selected, latest.selected)) return;
    }
    if (mark) annotations?.selectTool(null);
    const saved = await interactive.capture();
    const current = interactive.snapshot();
    if (!saved || current.capture !== saved || !current.image) return;
    if (mark) setEditorVersion(current.version);
    else if (beside && review.current) review.current.scrollTop = 0;
  };
  const tool = annotations?.snapshot.editor.tool;
  const marking = tool === 'pick' || tool === 'cite';
  const qualified = session?.pickQualified && annotations?.canPickOrCite;
  const qualification = 'Pick and Cite stay off until this host passes capture checks. Use Comment to mark a saved image.';
  const held = pending ?? (session?.status === 'crashed' ? 'Close the preview and reopen this source.' : null);
  const preset = PREVIEW_SIZES.find(({ viewport }) => viewport.w === viewportW && viewport.h === viewportH && viewport.dpr === session?.viewport.dpr);
  const hint = tool === 'pick' ? 'Click an element on the page to save it.'
    : tool === 'cite' ? 'Select text on the page to quote it.'
    : !qualified ? qualification
    : 'Browse the page. Capture saves this view. Comment marks a point or area.';
  const message = explanation ?? (snapshot.notice === 'Coherent capture saved.' ? 'Capture saved. Mark it or add it to a flow in Review.' : snapshot.notice) ?? hint;

  return <section ref={panel} aria-label="Interactive project" className="hqw-panel">
    {!session ? <>
      <div className="hqw-intro">
        <h2>Interactive project</h2>
        <p className="hqw-muted">Open a website or prototype to browse, capture screens and suggest changes.</p>
      </div>
      <div className="hqw-header">
        <label className="hqw-source"><span>Source</span>
          <select aria-label="Interactive source project" value={source ? previewKey(previewIdentity(source)) : ''} disabled={busy || !!unsaved || !interactive.catalogAvailable}
            onChange={({ target }) => {
              const item = snapshot.items.find((item) => previewKey(previewIdentity(item)) === target.value);
              if (!item || busy || unsaved) return;
              setProblem('');
              setChoice(null);
              setRepair(interactiveTarget(item) ? null : item);
              if (interactiveTarget(item)) void interactive.select(item);
            }}>
            <option value="" disabled>Choose a source project</option>
            {grouped.groups.map((group) => <optgroup key={group.key} label={group.label}>
              {group.items.map((item) => <option key={previewKey(previewIdentity(item))} value={previewKey(previewIdentity(item))}>
                {item.entry.displayName} · {previewKind(item)}{item.freshness !== 'fresh' ? ' · ' + item.freshness : ''}
              </option>)}
            </optgroup>)}
            {grouped.unavailable.length > 0 && <optgroup label="Not interactive">
              {grouped.unavailable.map((item) => <option disabled={!projectPreviews?.destination(item)} key={previewKey(previewIdentity(item))} value={previewKey(previewIdentity(item))}>
                {item.entry.displayName} · {previewUnavailableReason(item)}
              </option>)}
            </optgroup>}
          </select>
        </label>
        {source && destination && <SourceBinding item={source} destination={destination} pending={pending ?? connection} value={chosenId}
          onChange={id => { setProblem(''); setChoice({ item: source, id }); }} onSave={id => void saveDestination(id)} />}
        <label><span>Viewport</span>
          <select aria-label="Preview viewport" value={device} disabled={busy} onChange={({ target }) => setDevice(target.value)}>
            <option value="auto">Source default</option><Sizes />
          </select>
        </label>
        <InteractiveAction size="md" variant="primary" reason={openReason} onClick={() => { if (source) void openChecked(source); }}>Open live preview</InteractiveAction>
      </div>
      <div className="hqw-actions">
        {bookmark && <div aria-label="Resume preview" className="hqw-resume">
          {resume && interactiveTarget(resume) ? <>
            <InteractiveAction reason={pending ?? connection ?? unsaved} onClick={() => void openChecked(resume, true)}>
              Resume {previewCollection(resume)}/{resume.entry.displayName}
            </InteractiveAction>
            {lastPage && <span className="hqw-muted">{lastPage.route} · {lastPage.viewport.w} × {lastPage.viewport.h}</span>}
          </> : <p role="status">Saved preview unavailable. {previewUnavailableReason(resume)} Your bookmark is retained.</p>}
        </div>}
        <InteractiveAction variant="ghost" reason={pending ?? (!interactive.catalogAvailable ? connection : null)}
          onClick={() => { setProblem(''); void interactive.refresh(); }}>Refresh sources</InteractiveAction>
      </div>
      {(connection || (source && openReason && !pending)) && <p className="hqw-muted" role="status">{connection ?? openReason}</p>}
      {problem && <p role="alert">{problem}</p>}
      {error && <p role="alert">{describePreviewError(error)}</p>}
      {snapshot.notice && <p role="status">{snapshot.notice}</p>}
      <CapturedFlow snapshot={snapshot} navigate={navigate} onBrowse={showPreview} />
    </> : <>
      <div className={beside ? 'hqw-body is-beside' : 'hqw-body'}>
        <section ref={workbench} aria-label="Live preview workbench" className="hqw-workbench">
          <form className="hqw-bar" aria-label="Preview navigation and tools" onSubmit={(event) => {
            event.preventDefault();
            if (!held && route.trim()) void interactive.navigate(route).then(() => {
              const current = interactive.snapshot();
              if (!current.error && current.session?.sessionId === session.sessionId) setRoute(current.session.route + current.session.state);
            });
          }}>
            <div className="hqw-location">
              <InteractiveAction variant="ghost" className="hqw-icon" aria-label="Back" title="Back" explain={explain}
                reason={held ?? (snapshot.history.length < 2 ? 'This is the first page in this preview.' : null)} onClick={() => void interactive.back()}>
                <Glyph name="back" />
              </InteractiveAction>
              <InteractiveAction variant="ghost" className="hqw-icon" aria-label="Forward" title="Forward" explain={explain}
                reason={held ?? (!snapshot.forwardHistory.length ? 'Go back to a previous page first.' : null)} onClick={() => void interactive.forward()}>
                <Glyph name="forward" />
              </InteractiveAction>
              <input aria-label="Preview route" className="hqw-route" title={'Current page · ' + session.route + session.state} spellCheck={false}
                value={route} maxLength={2048} readOnly={!!held} onChange={(event) => setRoute(event.target.value)} onKeyDown={(event) => {
                  if (event.key === 'Escape') setRoute(session.route + session.state);
                }} />
              <InteractiveAction type="submit" explain={explain} reason={held ?? (!route.trim() ? 'Enter a path or section on this site.' : null)}>Go</InteractiveAction>
              <select className="hqw-resize" aria-label="Resize preview" title={RESIZE_HINT}
                onFocus={() => explain(RESIZE_HINT)} onBlur={() => explain(null)}
                onMouseEnter={() => explain(RESIZE_HINT)} onMouseLeave={() => explain(null)}
                value={preset?.id ?? 'current'} disabled={!!held} onChange={({ target }) => {
                  const viewport = previewViewport(target.value);
                  if (viewport) void interactive.resize(viewport);
                }}>
                {!preset && <option value="current">{viewportW} × {viewportH} @{session.viewport.dpr}×</option>}
                <Sizes />
              </select>
              <span className="hqw-scale" title="Fit to available space">{fit && fit.width > 0 ? Math.round(fit.scale * 100) + '%' : '—'}</span>
              <IconButton ref={closePreview} size="sm" label="Close preview" icon={<Glyph name="close" />} disabled={snapshot.busy}
                onClick={() => void interactive.close()} />
            </div>
            <div className="hqw-tools">
              <div role="group" aria-label="Annotation mode" className="hqw-modes">
                {MODES.map((mode) => <InteractiveAction key={mode.label} title={mode.label} variant="ghost" aria-pressed={mode.tool === null ? !marking : tool === mode.tool}
                  aria-label={qualified ? mode.label : mode.short} explain={explain} reason={held ?? (mode.tool && !qualified ? qualification
                    : mode.tool && annotations?.snapshot.readOnly ? 'Comments on this capture are read-only.' : null)}
                  onClick={() => annotations?.selectTool(mode.tool)}>
                  <span>{mode.short}{qualified && <span className="hqw-full-label">{mode.label.slice(mode.short.length)}</span>}</span>
                </InteractiveAction>)}
              </div>
              <span className="hqw-spacer" />
              <InteractiveAction variant="ghost" aria-label="Comment" title="Capture the page and mark a point or area" explain={explain}
                reason={held} onClick={() => void takeCapture(true)}><Glyph name="comment" /><span>Comment</span></InteractiveAction>
              <InteractiveAction variant="primary" aria-label="Capture" title="Save the current view" explain={explain} reason={held}
                onClick={() => void takeCapture(false)}><Glyph name="capture" /><span>Capture</span></InteractiveAction>
              <Button size="sm" variant="ghost" aria-label="Review capture" title="Review capture and create a request" onClick={showReview}>
                <Glyph name="review" /><span>Review</span>
              </Button>
            </div>
          </form>
          <div className="hqw-context">
            {session.status === 'crashed' && <StatusChip tone="danger" label="Crashed" detail="Close and reopen" />}
            {error ? <p role="alert" className="hqw-message" title={error}>{describePreviewError(error)}</p>
              : <p role="status" className="hqw-message" title={message}>{message}</p>}
            {marking && annotations && drafts && <input className="hqw-comment" aria-label="Comment for next mark" placeholder="Optional comment" maxLength={4000}
              disabled={draftBusy || busy || (!!drafts.nextNote && !note)} value={note}
              onChange={({ target }) => { drafts.store.nextNote(target.value); annotations.setPendingNote(target.value); }} />}
          </div>
          <div ref={stage} className="hqw-stage" style={fit ? { height: fit.height } : undefined}>
            <div ref={frame} aria-label="Host live preview surface" className="hqw-frame"
              style={fit ? { width: fit.width, height: fit.height } : { width: '100%', aspectRatio: viewportW + ' / ' + viewportH }}>
              {editing || paused ? <div className="hqw-frame-note">
                <p>{editing ? 'Preview paused while you mark the saved capture.' : 'Preview paused while it is out of view.'}</p>
                <Button size="sm" onClick={showPreview}>Show preview</Button>
              </div> : <p className="hqw-visually-hidden">Live content appears in the desktop preview surface. It hides while HQ dialogs are open or the surface is out of view.</p>}
            </div>
          </div>
          <p className="hqw-caption">Live preview: runs this site's code with normal browser network access; isolated from HQ</p>
        </section>
        <aside aria-label="Review" ref={review} tabIndex={-1} className="hqw-review">
          {selected && projectPreviews?.destination(selected) && <p className="hqw-muted">
            {selected.project ? <>Saving captures to <strong>{selected.project.name}</strong>.</> : 'Captures stay with this source.'}
            {' '}Close the preview to change the destination.
          </p>}
          {drafts ? <InteractiveReview snapshot={snapshot} navigate={navigate} onBrowse={showPreview}
            onVisual={edit => setVisual({ edit, writer: drafts.store })}
            onMark={() => { annotations?.selectTool(null); setEditorVersion(version); }} drafts={drafts} />
            : <p role="status">Reopen this preview in its project to review drafts.</p>}
        </aside>
      </div>
      {editing && version && capture && image && drafts && <InteractiveCapture key={version} capture={capture} version={version} image={image}
        snapshot={snapshot} drafts={drafts} onDone={showReview}
        onVisual={(edit, seed) => setVisual({ edit, writer: drafts.store, region: { seed } })} />}
    </>}
    {visual && <InteractiveEdit session={visual.edit} snapshot={snapshot} sameSource={visual.writer === store}
      onClose={() => setVisual(null)} onSaved={() => {
        setVisual(null);
        // clear() checks the complete seed so a newer region note always survives.
        if (visual.region?.seed) visual.writer.clear(visual.region.seed);
        if (visual.region && visual.writer === store) showReview();
      }} />}
  </section>;
}
