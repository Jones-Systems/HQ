import type {
  AgentChannelPort,
  AgentEvent,
  AgentMode,
  AnnotationDocument,
  AnnotationId,
  AnnotationRef,
  AnnotationStorePort,
  ClipboardPort,
  IdPort,
  Point,
  SourceFrame,
  VersionId,
} from './contract.ts';
import { createEditor, emptyDocument, reduce } from './editor.ts';
import type { DrawKind, EditorAction, EditorState, Outcome, Tool } from './editor.ts';
import type { MarkTarget } from './marks.ts';
import { formatCopyExport } from './export.ts';
import type { CopyExportOptions } from './export.ts';
import { resolveAll, resolveRequestFor } from './resolution.ts';
import type { ResolvedAnnotation } from './resolution.ts';
import { parseAnnotationDocument } from './validate.ts';

export type LoadResult =
  | { readonly status: 'loaded'; readonly document: AnnotationDocument }
  | { readonly status: 'empty'; readonly document: AnnotationDocument }
  /** Unknown schema or invalid record: shown read-only, never overwritten. */
  | { readonly status: 'unsupported' | 'invalid'; readonly document: AnnotationDocument };

export async function loadAnnotations(store: AnnotationStorePort, version: VersionId): Promise<LoadResult> {
  const raw = await store.load(version);
  if (raw === null || raw === undefined) return { status: 'empty', document: emptyDocument(version) };
  const parsed = parseAnnotationDocument(raw);
  if (!parsed.ok) return { status: parsed.reason === 'unsupported-schema' ? 'unsupported' : 'invalid', document: emptyDocument(version) };
  if (parsed.document.versionId !== version) return { status: 'invalid', document: emptyDocument(version) };
  return { status: 'loaded', document: parsed.document };
}

export interface AnnotationPorts {
  readonly ids: IdPort;
  readonly clipboard: ClipboardPort;
  readonly store: AnnotationStorePort;
  /** Absent for static captures: Pick and Cite are then unavailable. */
  readonly agent?: AgentChannelPort;
}

export interface ControllerSnapshot {
  readonly editor: EditorState;
  readonly frame: SourceFrame | null;
  readonly readOnly: boolean;
  readonly save: 'idle' | 'dirty' | 'saving' | 'saved' | 'failed' | 'conflict' | 'unknown';
  readonly lastOutcome: Outcome | null;
  readonly resolved: readonly ResolvedAnnotation[];
  /** Note attached to the next created mark (Pick, Cite or drawn), then cleared. */
  readonly pendingNote: string;
}

export function agentModeFor(tool: Tool | null): AgentMode {
  return tool === 'pick' ? 'pick' : tool === 'cite' ? 'cite' : 'off';
}

/** A definite refusal cannot be confirmed by reading another writer's identical document. */
export function annotationSaveRefusal(error: unknown): 'conflict' | 'failed' | undefined {
  if (typeof error !== 'object' || error === null || ('outcome' in error && error.outcome === 'unknown-effect')) return;
  const kind = 'kind' in error ? error.kind : 'code' in error ? error.code : undefined;
  if (kind === 'conflict') return 'conflict';
  if (kind === 'read-only' || kind === 'invalid' || kind === 'unavailable') return 'failed';
}

/**
 * Composes the pure editor with injected ports. Root supplies the current
 * SourceFrame; the controller never infers a version or rebinds anchors.
 */
export class AnnotationController {
  readonly #ports: AnnotationPorts;
  readonly #listeners = new Set<() => void>();
  #snapshot: ControllerSnapshot;
  #unsubscribe: (() => void) | null = null;
  #persisted: AnnotationDocument | null;
  #unconfirmed: AnnotationDocument | null = null;
  #saving: Promise<void> | null = null;
  #writers = 0;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(load: LoadResult, ports: AnnotationPorts) {
    this.#ports = ports;
    const readOnly = load.status === 'unsupported' || load.status === 'invalid';
    this.#persisted = load.status === 'loaded' ? load.document : null;
    this.#snapshot = { editor: createEditor(load.document), frame: null, readOnly, save: 'idle', lastOutcome: null, resolved: [], pendingNote: '' };
    if (ports.agent !== undefined) this.#unsubscribe = ports.agent.subscribe((event) => this.#onAgentEvent(event));
  }

  get snapshot(): ControllerSnapshot {
    return this.#snapshot;
  }

  get canPickOrCite(): boolean {
    return this.#ports.agent !== undefined;
  }

  get hasClipboard(): boolean {
    return this.#ports.clipboard.adapter === 'real';
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  dispose(): void {
    this.#ports.agent?.setMode('off');
    this.#unsubscribe?.();
    this.#unsubscribe = null;
    this.#listeners.clear();
  }

  setFrame(frame: SourceFrame): void {
    this.#update({ ...this.#snapshot, frame });
  }

  selectTool(tool: Tool | null): Outcome {
    if ((tool === 'pick' || tool === 'cite') && this.#ports.agent === undefined) {
      return this.#record({ status: 'rejected', reason: 'unavailable' });
    }
    const outcome = this.#dispatch({ type: 'select-tool', tool }, false);
    this.#ports.agent?.setMode(agentModeFor(tool));
    return outcome;
  }

  setPendingNote(note: string): void {
    this.#update({ ...this.#snapshot, pendingNote: note });
  }

  /** Draws a mark; without an explicit note it takes and clears the pending note. */
  draw(kind: DrawKind, points: readonly Point[], note?: string, frame = this.#snapshot.frame): Outcome {
    if (frame === null) return this.#record({ status: 'rejected', reason: 'no-frame' });
    return this.#create({ type: 'draw', id: this.#ports.ids.next(), kind, points, frame, note: note ?? this.#snapshot.pendingNote }, note === undefined);
  }

  erase(point: Point, radius: number, frame = this.#snapshot.frame, original?: AnnotationRef): Outcome {
    if (frame === null) return this.#record({ status: 'rejected', reason: 'no-frame' });
    return this.#dispatch({ type: 'erase', point, radius, frame, original });
  }

  reshape(original: AnnotationRef, target: MarkTarget, frame = this.#snapshot.frame): Outcome {
    if (frame === null) return this.#record({ status: 'rejected', reason: 'no-frame' });
    return this.#dispatch({ type: 'reshape', original, target, frame });
  }

  setNote(id: AnnotationId, note: string, group?: symbol): Outcome {
    return this.#dispatch({ type: 'set-note', id, note, group });
  }

  remove(id: AnnotationId): Outcome {
    return this.#dispatch({ type: 'delete', id });
  }

  toggleRevisit(id: AnnotationId): Outcome {
    return this.#dispatch({ type: 'toggle-revisit', id });
  }

  undo(): Outcome {
    return this.#dispatch({ type: 'undo' });
  }

  redo(): Outcome {
    return this.#dispatch({ type: 'redo' });
  }

  exportText(options?: CopyExportOptions): string {
    return formatCopyExport(this.#snapshot.editor.document, options);
  }

  async copy(options?: CopyExportOptions): Promise<string> {
    const text = this.exportText(options);
    await this.#ports.clipboard.writeText(text);
    return text;
  }

  /** Saved-screen and Compare views share one writer per controller. Live previews retain their explicit save lifecycle. */
  autosave(): () => void {
    this.#writers++;
    return () => {
      this.#writers--;
      if (this.#writers === 0 && this.#timer !== undefined) this.#flushEdits();
    };
  }

  #flushEdits(): void {
    // The failure and the unconfirmed document stay on the controller across view changes.
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (this.#snapshot.save !== 'dirty') return;
    void this.save().catch(() => undefined);
  }

  /** Serialise saves, including the last edit made while an older document is being written. */
  async save(): Promise<'saved' | 'read-only'> {
    if (this.#snapshot.readOnly) return 'read-only';
    clearTimeout(this.#timer);
    this.#timer = undefined;
    if (this.#saving === null) {
      this.#saving = Promise.resolve().then(() => this.#writeChanges()).finally(() => { this.#saving = null; });
    }
    await this.#saving;
    if (this.#persisted !== this.#snapshot.editor.document) return this.save();
    return 'saved';
  }

  async #writeChanges(): Promise<void> {
    if (this.#snapshot.save === 'conflict') throw new Error('Stored annotations changed. Reopen before saving.');
    const set = (save: ControllerSnapshot['save']) => this.#update({ ...this.#snapshot, save });
    set('saving');
    while (this.#unconfirmed || this.#persisted !== this.#snapshot.editor.document) {
      // Check the document before writing. The durable adapter also guards the revision at commit
      // because a live review or another window can save between this read and the write.
      let loaded: LoadResult;
      try { loaded = await loadAnnotations(this.#ports.store, this.#snapshot.editor.document.versionId); }
      catch (error) {
        set(this.#unconfirmed ? 'unknown' : annotationSaveRefusal(error) ?? 'failed');
        throw error;
      }
      const stored = loaded.status === 'empty' ? null : loaded.document;
      if (loaded.status === 'invalid' || loaded.status === 'unsupported') {
        set('conflict');
        throw new Error('Stored annotations cannot be edited.');
      }
      if (this.#unconfirmed) {
        if (JSON.stringify(stored) !== JSON.stringify(this.#unconfirmed)) {
          set('unknown');
          throw new Error('Annotation save outcome unknown. Reopen before continuing.');
        }
        this.#persisted = this.#unconfirmed;
        this.#unconfirmed = null;
        continue;
      }
      if (JSON.stringify(stored) !== JSON.stringify(this.#persisted)) {
        set('conflict');
        throw new Error('Stored annotations changed. Reopen before saving.');
      }
      const document = this.#snapshot.editor.document;
      try { await this.#ports.store.save(document); }
      catch (error) {
        const refusal = annotationSaveRefusal(error);
        if (refusal) set(refusal);
        else {
          this.#unconfirmed = document;
          set('unknown');
        }
        throw error;
      }
      this.#persisted = document;
    }
    set('saved');
  }

  /** Re-resolves live anchors through the agent (or stored geometry for static captures). */
  async refreshResolution(): Promise<readonly ResolvedAnnotation[]> {
    const { frame, editor } = this.#snapshot;
    if (frame === null) return [];
    const annotations = editor.document.annotations;
    const requests = annotations.map(resolveRequestFor).filter((r) => r !== null);
    let live: Awaited<ReturnType<AgentChannelPort['resolve']>> | undefined;
    if (this.#ports.agent !== undefined && requests.length > 0) live = await this.#ports.agent.resolve(requests);
    const displayFrame = live === undefined ? frame : { ...frame, viewport: live.frame.viewport };
    const resolved = resolveAll(annotations, displayFrame, live?.results);
    // A late result applies only while its document and frame are still current.
    if (this.#snapshot.editor.document.annotations === annotations && this.#snapshot.frame === frame) {
      this.#update({ ...this.#snapshot, resolved });
    }
    return resolved;
  }

  #onAgentEvent(event: AgentEvent): void {
    const frame = this.#snapshot.frame;
    if (frame === null) {
      this.#record({ status: 'rejected', reason: 'no-frame' });
      return;
    }
    this.#create({ type: 'agent-event', id: this.#ports.ids.next(), event, frame, note: this.#snapshot.pendingNote }, true);
  }

  #create(action: EditorAction, consumesPending: boolean): Outcome {
    const outcome = this.#dispatch(action);
    if (outcome.status === 'applied' && consumesPending && this.#snapshot.pendingNote !== '') this.setPendingNote('');
    return outcome;
  }

  #dispatch(action: EditorAction, mutates = true): Outcome {
    if (mutates && this.#snapshot.readOnly) return this.#record({ status: 'rejected', reason: 'read-only' });
    const { state, outcome } = reduce(this.#snapshot.editor, action);
    const { save } = this.#snapshot;
    const dirty = state.document !== this.#snapshot.editor.document
      && save !== 'failed' && save !== 'conflict' && save !== 'unknown';
    this.#update({ ...this.#snapshot, editor: state, lastOutcome: outcome, save: dirty && save !== 'saving' ? 'dirty' : save });
    if (dirty && this.#writers > 0) {
      clearTimeout(this.#timer);
      if (action.type === 'set-note' && action.group) this.#timer = setTimeout(() => this.#flushEdits(), 350);
      else this.#flushEdits();
    }
    return outcome;
  }

  #record(outcome: Outcome): Outcome {
    this.#update({ ...this.#snapshot, lastOutcome: outcome });
    return outcome;
  }

  #update(next: ControllerSnapshot): void {
    this.#snapshot = next;
    for (const listener of this.#listeners) listener();
  }
}
