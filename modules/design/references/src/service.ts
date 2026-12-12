import type {
  CollectionId, ImportOutcome, LibraryState, ReferenceId, ReferenceImportCandidate, ReferencePorts, ReferenceUse,
  ReferenceRecord, ReferenceUseId, SavedLinkInput, ValidationIssue,
} from './contract.ts';
import { LIBRARY_DOCUMENT_KEY, LINKS_DOCUMENT_KEY } from './contract.ts';
import type { ExportOptions, ReferenceExport } from './export.ts';
import { exportReferences } from './export.ts';
import type { Result } from './library.ts';
import * as ops from './library.ts';
import { planLibraryWrite, type LibraryDocuments, type LibraryKey } from './library-documents.ts';
import { emptyLinks, parseLinkDocument, prepareLink, withLinks } from './links.ts';
import { parseLibraryDocument } from './persist.ts';

export type LibraryAccess =
  | { readonly mode: 'writable' }
  /** Newer schema or invalid document: shown as-is when possible, never written. */
  | { readonly mode: 'read-only'; readonly reason: 'future-schema' | 'invalid-document' | 'storage-read-only'; readonly detail: string }
  /** A write may or may not have landed; reload authoritative state before any further write. */
  | { readonly mode: 'fenced'; readonly reason: 'unknown-write-effect' };

export type MutationResult<T = void> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: string };

type Listener = () => void;

/**
 * Reference library service over injected ports. Mutations are serialized,
 * committed to one owning document with compare-and-swap, and never delete
 * blobs. Navigation or linking never dispatches work.
 */
export class ReferenceLibrary {
  #documents: LibraryDocuments = { library: ops.emptyLibrary(), overlay: emptyLinks() };
  #state = this.#documents.library;
  #revisions: Record<LibraryKey, string | null> = { [LIBRARY_DOCUMENT_KEY]: null, [LINKS_DOCUMENT_KEY]: null };
  #access: LibraryAccess = { mode: 'writable' };
  #queue: Promise<unknown> = Promise.resolve();
  readonly #ports: ReferencePorts;
  readonly #listeners = new Set<Listener>();

  private constructor(ports: ReferencePorts) {
    this.#ports = ports;
  }

  static async open(ports: ReferencePorts): Promise<ReferenceLibrary> {
    const library = new ReferenceLibrary(ports);
    await library.#load();
    return library;
  }

  get state(): LibraryState { return this.#state; }
  get access(): LibraryAccess { return this.#access; }
  get adapterLabels(): readonly string[] {
    return [this.#ports.storage.label, this.#ports.clock.label, this.#ports.ids.label];
  }

  subscribe(listener: Listener): () => void {
    this.#listeners.add(listener);
    return () => { this.#listeners.delete(listener); };
  }

  /** Re-read both authoritative documents before clearing a fence. */
  reload(): Promise<LibraryAccess> {
    return this.#serial(async () => { await this.#load(); return this.#access; });
  }

  async #load(): Promise<void> {
    // Links can point at existing captures and collections. Read their targets
    // last so a concurrently added target cannot look like a dangling link.
    const links = await this.#ports.storage.readDocument('workspace', LINKS_DOCUMENT_KEY);
    const stored = await this.#ports.storage.readDocument('workspace', LIBRARY_DOCUMENT_KEY);
    const parsed = stored === null ? { status: 'ok' as const, state: ops.emptyLibrary() } : parseLibraryDocument(stored.value);
    if (parsed.status !== 'ok') {
      this.#set(ops.emptyLibrary(), parsed.status === 'future-schema'
        ? { mode: 'read-only', reason: 'future-schema', detail: parsed.schema }
        : { mode: 'read-only', reason: 'invalid-document', detail: parsed.path });
      return;
    }
    const overlay = links === null ? { status: 'ok' as const, document: emptyLinks() } : await parseLinkDocument(links.value, parsed.state);
    if (overlay.status !== 'ok') {
      this.#set(parsed.state, overlay.status === 'future-schema'
        ? { mode: 'read-only', reason: 'future-schema', detail: overlay.schema }
        : { mode: 'read-only', reason: 'invalid-document', detail: `${LINKS_DOCUMENT_KEY} ${overlay.path}` });
      return;
    }
    this.#documents = { library: parsed.state, overlay: overlay.document };
    this.#revisions = { [LIBRARY_DOCUMENT_KEY]: stored?.revision ?? null, [LINKS_DOCUMENT_KEY]: links?.revision ?? null };
    this.#set(withLinks(parsed.state, overlay.document), { mode: 'writable' });
  }

  #set(state: LibraryState, access: LibraryAccess): void {
    const changed = state !== this.#state || access !== this.#access;
    this.#state = state;
    this.#access = access;
    if (changed) for (const listener of this.#listeners) listener();
  }

  #serial<T>(task: () => Promise<T>): Promise<T> {
    const run = this.#queue.then(task, task);
    this.#queue = run.catch(() => undefined);
    return run;
  }

  // CAS protects only its target. Check the other revision before relying on
  // a collection or reference from it. A no-op has no CAS to detect staleness.
  async #currentExcept(target?: LibraryKey): Promise<boolean> {
    for (const key of [LINKS_DOCUMENT_KEY, LIBRARY_DOCUMENT_KEY] as const) {
      if (key === target) continue;
      const stored = await this.#ports.storage.readDocument('workspace', key);
      if ((stored?.revision ?? null) !== this.#revisions[key]) return false;
    }
    return true;
  }

  /**
   * Applies `step` and commits. A CAS conflict is a known no-effect, so the
   * step is reapplied once on reloaded state. A thrown write is an unknown
   * effect: the library fences itself until `reload()`.
   */
  async #commit<T>(
    step: (state: LibraryState) => Result<{ state: LibraryState; value: T }>,
    stage?: () => Promise<ValidationIssue | null>,
  ): Promise<MutationResult<T> & { field?: string }> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (this.#access.mode !== 'writable') return { ok: false, code: this.#access.mode };
      const result = step(this.#state);
      if (!result.ok) return result;
      const { state, value } = result.value;
      const plan = planLibraryWrite(this.#documents, this.#state, state);
      if (!plan.ok) return plan;
      if (!await this.#currentExcept(plan.value?.key)) {
        await this.#load();
        continue;
      }
      if (!plan.value) return { ok: true, value };
      const { key, documents } = plan.value;
      if (stage) {
        const issue = await stage();
        if (issue) return { ok: false, ...issue };
        stage = undefined;
      }
      const document = key === LIBRARY_DOCUMENT_KEY ? documents.library : documents.overlay;
      let written;
      try {
        written = await this.#ports.storage.writeDocument('workspace', key, document, this.#revisions[key]);
      } catch {
        this.#set(this.#state, { mode: 'fenced', reason: 'unknown-write-effect' });
        return { ok: false, code: 'unknown-write-effect' };
      }
      if (written.ok) {
        this.#revisions[key] = written.revision;
        this.#documents = documents;
        this.#set(withLinks(documents.library, documents.overlay), this.#access);
        return { ok: true, value };
      }
      if (written.reason === 'read-only') {
        this.#set(this.#state, { mode: 'read-only', reason: 'storage-read-only', detail: this.#ports.storage.label });
        return { ok: false, code: 'read-only' };
      }
      await this.#load();
    }
    return { ok: false, code: 'conflict' };
  }

  #mutate(step: (state: LibraryState) => Result<LibraryState>): Promise<MutationResult> {
    return this.#serial(() => this.#commit((state) => {
      const result = step(state);
      return result.ok ? { ok: true, value: { state: result.value, value: undefined } } : result;
    }));
  }

  /* ------------------------------------------------------------- import -- */

  /** Saved URLs share the mutation queue without accepting capture metadata. */
  saveLink(input: SavedLinkInput): Promise<ImportOutcome> {
    return this.#storeImport((now) => prepareLink(input, now));
  }

  importReference(candidate: ReferenceImportCandidate): Promise<ImportOutcome> {
    return this.#storeImport((now) => ops.prepareImport(candidate, now));
  }

  #storeImport(prepare: (now: string) => ReturnType<typeof ops.prepareImport>): Promise<ImportOutcome> {
    return this.#serial(async (): Promise<ImportOutcome> => {
      const now = this.#ports.clock.now();
      const prepared = await prepare(now);
      if (!prepared.ok) return { status: 'rejected', issues: prepared.issues };
      const committed = await this.#commit((state) => {
        const applied = ops.applyImport(state, prepared.prepared, now);
        if (!applied.ok) return applied;
        return { ok: true, value: { state: applied.state, value: applied } };
      }, async () => {
        // Reject a split commit before staging any bytes. Content-addressed
        // blobs can survive a lost CAS and need to be staged only once.
        const { record, pendingBytes } = prepared.prepared;
        if (!record.asset || this.#state.references[record.id]) return null;
        if (pendingBytes !== null) {
          const stored = await this.#ports.storage.putBlob(pendingBytes, record.asset.mediaType);
          if (stored.digest !== record.asset.digest) return { field: 'asset', code: 'digest-mismatch' };
        } else if (!(await this.#ports.storage.hasBlob(record.asset.digest))) {
          return { field: 'asset.digest', code: 'blob-missing' };
        }
        return null;
      });
      if (!committed.ok) {
        const field = committed.code === 'split-write' ? 'collectionIds' : committed.field ?? '';
        return { status: 'rejected', issues: [{ field, code: committed.code }] };
      }
      const applied = committed.value;
      if (applied.status === 'created') return { status: 'created', id: applied.id };
      return { status: applied.status, id: applied.id, differences: applied.differences };
    });
  }

  /** Imports serially, preserving input order in the outcomes. */
  async importMany(candidates: readonly ReferenceImportCandidate[]): Promise<readonly ImportOutcome[]> {
    const outcomes: ImportOutcome[] = [];
    for (const candidate of candidates) outcomes.push(await this.importReference(candidate));
    return outcomes;
  }

  /* --------------------------------------------------------- references -- */

  updateDetails(id: ReferenceId, patch: { title?: string; notes?: string; tags?: readonly string[] },
    expected?: Pick<ReferenceRecord, 'title' | 'notes' | 'tags'>): Promise<MutationResult> {
    return this.#mutate((state) => {
      const current = state.references[id];
      // Reapply across unrelated writes, but never silently overwrite another window's edits to this draft.
      if (current && expected && (current.title !== expected.title || current.notes !== expected.notes
        || current.tags.join('\n') !== expected.tags.join('\n'))) return { ok: false, code: 'details-changed' };
      const edited = ops.updateDetails(state, id, patch);
      return edited.ok && patch.tags !== undefined ? ops.setTags(edited.value, id, patch.tags) : edited;
    });
  }

  setStarred(id: ReferenceId, starred: boolean): Promise<MutationResult> {
    return this.#mutate((state) => ops.setStarred(state, id, starred, this.#ports.clock.now()));
  }

  setTags(id: ReferenceId, tags: readonly string[]): Promise<MutationResult> {
    return this.#mutate((state) => ops.setTags(state, id, tags));
  }

  setRights(id: ReferenceId, rights: { status: string; basis?: string; attribution?: string }): Promise<MutationResult> {
    return this.#mutate((state) => ops.setRights(state, id, rights, this.#ports.clock.now()));
  }

  deleteReference(id: ReferenceId): Promise<MutationResult> {
    return this.#mutate((state) => ops.tombstoneReference(state, id, this.#ports.clock.now()));
  }

  restoreReference(id: ReferenceId): Promise<MutationResult> {
    return this.#mutate((state) => ops.restoreReference(state, id));
  }

  /* -------------------------------------------------------- collections -- */

  createCollection(name: string, description = '', member?: ReferenceId): Promise<MutationResult<CollectionId>> {
    return this.#serial(() => {
      const id = this.#ports.ids.next('col');
      return this.#commit((state) => {
        let result = ops.createCollection(state, id, name, description, this.#ports.clock.now());
        if (result.ok && member !== undefined) result = ops.addToCollection(result.value, id as CollectionId, member);
        return result.ok ? { ok: true, value: { state: result.value, value: id as CollectionId } } : result;
      });
    });
  }

  renameCollection(id: CollectionId, name: string): Promise<MutationResult> {
    return this.#mutate((state) => ops.renameCollection(state, id, name));
  }

  addToCollection(id: CollectionId, referenceId: ReferenceId): Promise<MutationResult> {
    return this.#mutate((state) => ops.addToCollection(state, id, referenceId));
  }

  removeFromCollection(id: CollectionId, referenceId: ReferenceId): Promise<MutationResult> {
    return this.#mutate((state) => ops.removeFromCollection(state, id, referenceId));
  }

  /** Tombstones the collection; references and blobs are never deleted. */
  deleteCollection(id: CollectionId): Promise<MutationResult> {
    return this.#mutate((state) => ops.tombstoneCollection(state, id, this.#ports.clock.now()));
  }

  restoreCollection(id: CollectionId): Promise<MutationResult> {
    return this.#mutate((state) => ops.restoreCollection(state, id));
  }

  /* ---------------------------------------------------- use in project -- */

  /** Records an explicit link only. It never sends, launches or navigates. */
  useInProject(referenceId: ReferenceId, projectId: string, options: { viewId?: string; purpose?: string } = {}): Promise<MutationResult<ReferenceUse>> {
    return this.#serial(() => {
      const useId = this.#ports.ids.next('use');
      return this.#commit((state) => {
        const result = ops.linkToProject(state, useId, referenceId, projectId, options.viewId ?? null, options.purpose ?? '', this.#ports.clock.now());
        return result.ok ? { ok: true, value: { state: result.value.state, value: result.value.use } } : result;
      });
    });
  }

  unlinkUse(useId: ReferenceUseId): Promise<MutationResult> {
    return this.#mutate((state) => ops.unlinkFromProject(state, useId, this.#ports.clock.now()));
  }

  /* ------------------------------------------------------------- export -- */

  export(options: ExportOptions): Promise<ReferenceExport> {
    return exportReferences(this.#state, options);
  }
}
