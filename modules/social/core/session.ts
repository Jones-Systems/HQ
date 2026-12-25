import { useSyncExternalStore } from 'react';
import { FEATURE_HQ_REQUEST_ID, FEATURE_HQ_REFERENCES, hasFeature, PortFailure, portErrorOf, type Draft, type DraftFields, type PortError, type SaveDraft, type SocialWorkspacePort, type WorkspaceSnapshot } from './port';
import { checkDraft } from './validate';

/**
 * Social UI state that must survive the shell remounting the module on every domain switch
 * (spec.hq-social-work#iface.domain-module.001). It lives at module level, keyed by the HQ
 * project ID, for the session only; persistence across restarts waits for a storage port (G-3).
 */

export type WorkspaceLoad =
  | { readonly status: 'idle' }
  | { readonly status: 'loading'; readonly last?: WorkspaceSnapshot }
  | { readonly status: 'ready'; readonly snapshot: WorkspaceSnapshot }
  /** `last` keeps the stale snapshot visible with its own `observedAt`, never as fresh. */
  | { readonly status: 'error'; readonly error: PortError; readonly last?: WorkspaceSnapshot };

/** One save whose result is not known, exactly as it was sent. */
export interface SaveAttempt {
  /** `create` and `copy` make a new draft, so a second one would leave two; `update` replaces version `base.version` of `base`. */
  readonly kind: 'create' | 'copy' | 'update';
  readonly fields: DraftFields;
  readonly base: Draft | null;
  /** The drafts already in the library when it was sent. None of them can be what it made. */
  readonly known: readonly string[];
  /** Sent with a new draft or copy when the service recognises a repeated save, so repeating it cannot make a second one. */
  readonly requestId?: string;
}

export interface DraftEditor {
  /** The stored draft this editor started from; null for a new, unsaved draft. */
  readonly base: Draft | null;
  readonly fields: DraftFields;
  readonly status: 'editing' | 'saving' | 'conflict' | 'error';
  readonly error?: PortError;
  /** Saves still without a known result, oldest first. Text typed since them is only in `fields`. */
  readonly attempts?: readonly SaveAttempt[];
}

export interface SocialSessionState {
  readonly workspace: WorkspaceLoad;
  readonly editors: Readonly<Record<string, DraftEditor>>;
  /** Page-owned UI state such as filters, selection and scroll, keyed by page. */
  readonly view: Readonly<Record<string, unknown>>;
}

/** 32 lowercase hex digits, the form a service with `FEATURE_HQ_REQUEST_ID` accepts. */
export const newRequestId = (): string => crypto.randomUUID().replaceAll('-', '');

const INITIAL: SocialSessionState = { workspace: { status: 'idle' }, editors: {}, view: {} };

export function draftFields(draft: Draft): DraftFields {
  const { id: _id, version: _version, updated_at: _updatedAt, ...fields } = draft;
  return fields;
}

export function isDirty(editor: DraftEditor): boolean {
  if (!editor.base) return true;
  return JSON.stringify(editor.fields) !== JSON.stringify(draftFields(editor.base));
}

/** Whether a stored draft holds exactly these fields, compared as the service stores them. */
export function sameStoredFields(draft: Draft, fields: DraftFields, features: readonly string[]): boolean {
  const checked = checkDraft(fields, { features });
  if (!checked.ok) return false;
  const actual = checkDraft(draftFields(draft), { features });
  return actual.ok && JSON.stringify(actual.value.fields) === JSON.stringify(checked.value.fields)
    && (!features.includes(FEATURE_HQ_REFERENCES) || JSON.stringify(draft.links ?? []) === JSON.stringify(checked.value.links ?? []));
}

/** The newest snapshot held, fresh or stale; check `load.status` before calling it current. */
export function workspaceSnapshot(load: WorkspaceLoad): WorkspaceSnapshot | undefined {
  return load.status === 'ready' ? load.snapshot : load.status === 'idle' ? undefined : load.last;
}

/** Puts a stored draft in the snapshot, unless the snapshot already holds that version or a later one. */
function withDraft(snapshot: WorkspaceSnapshot, saved: Draft): WorkspaceSnapshot {
  const held = snapshot.content.find((draft) => draft.id === saved.id);
  if (held && held.version >= saved.version) return snapshot;
  return { ...snapshot, content: [saved, ...snapshot.content.filter((draft) => draft.id !== saved.id)] };
}

/** The lost save of a new draft or copy whose request ID the service recognises, so saving again cannot make a second one. */
export function repeatable(editor: DraftEditor, snapshot: WorkspaceSnapshot | undefined): SaveAttempt | undefined {
  return snapshot && hasFeature(snapshot, FEATURE_HQ_REQUEST_ID) ? editor.attempts?.find((attempt) => attempt.requestId) : undefined;
}

export class SocialSession {
  private state: SocialSessionState = INITIAL;
  private readonly listeners = new Set<() => void>();
  private loading: Promise<void> | null = null;
  private following: Promise<void> | null = null;
  /** Drafts saved while a read is in flight; its answer may have been taken before them. */
  private savedDuringLoad: Draft[] = [];

  getState = (): SocialSessionState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private set(next: SocialSessionState): void {
    this.state = next;
    for (const listener of this.listeners) listener();
  }

  private setEditor(key: string, editor: DraftEditor | null): void {
    const { [key]: _previous, ...rest } = this.state.editors;
    this.set({ ...this.state, editors: editor ? { ...rest, [key]: editor } : rest });
  }

  /**
   * Reads the workspace (a content-class call). A read already in flight may have been answered before the change
   * the caller wants to see, so calls made during one share a single further read that starts after it.
   */
  load(port: SocialWorkspacePort): Promise<void> {
    if (this.loading) {
      return this.following ??= this.loading.then(() => {
        this.following = null;
        return this.load(port);
      });
    }
    const last = workspaceSnapshot(this.state.workspace);
    this.savedDuringLoad = [];
    this.set({ ...this.state, workspace: { status: 'loading', ...(last ? { last } : {}) } });
    this.loading = port.snapshot().then(
      (snapshot) => this.set({ ...this.state, workspace: { status: 'ready', snapshot: this.savedDuringLoad.reduce(withDraft, snapshot) } }),
      (reason) => {
        const kept = workspaceSnapshot(this.state.workspace);
        this.set({ ...this.state, workspace: { status: 'error', error: portErrorOf(reason) ?? { kind: 'unavailable' }, ...(kept ? { last: kept } : {}) } });
      },
    ).finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  /** Opens an editor, or returns the existing one so unsaved text is never replaced. */
  openEditor(key: string, base: Draft | null, fields?: DraftFields): DraftEditor {
    const existing = this.state.editors[key];
    if (existing) return existing;
    if (!base && !fields) throw new Error('A new draft editor needs initial fields');
    const editor: DraftEditor = { base, fields: fields ?? draftFields(base!), status: 'editing' };
    this.setEditor(key, editor);
    return editor;
  }

  editDraft(key: string, patch: Partial<DraftFields>): void {
    const editor = this.state.editors[key];
    if (!editor || editor.status === 'saving') return;
    this.setEditor(key, { ...editor, fields: { ...editor.fields, ...patch } });
  }

  closeEditor(key: string): void {
    this.setEditor(key, null);
  }

  /**
   * One versioned save. A conflict keeps the user's text and never overwrites the other copy;
   * the user chooses `reopenLatest` or `saveAsCopy`. Nothing is retried automatically.
   */
  async saveEditor(port: SocialWorkspacePort, key: string): Promise<Draft | null> {
    const editor = this.state.editors[key];
    if (!editor || editor.status === 'saving') return null;
    const request: SaveDraft = editor.base ? { ...editor.fields, id: editor.base.id, version: editor.base.version } : { ...editor.fields };
    return this.save(port, key, editor, request, editor.base ? 'update' : 'create');
  }

  /** Saves the editor's text as a new draft, leaving the changed copy untouched. */
  async saveAsCopy(port: SocialWorkspacePort, key: string): Promise<Draft | null> {
    const editor = this.state.editors[key];
    if (!editor || editor.status === 'saving') return null;
    return this.save(port, key, editor, { ...editor.fields }, 'copy');
  }

  /**
   * An earlier save turned out to be stored as `saved`: the editor now starts from it, and every field changed since
   * that save (`sent`) keeps the user's value. `target` moves it to that draft's own editor, unless one is open there
   * with other edits; false means nothing moved.
   */
  adoptSaved(key: string, saved: Draft, sent: DraftFields, target = key): boolean {
    const editor = this.state.editors[key];
    if (!editor || editor.status === 'saving') return false;
    if (target !== key && this.hasEdits(target)) return false;
    const fields: Record<string, unknown> = { ...draftFields(saved) };
    for (const field of new Set([...Object.keys(sent), ...Object.keys(editor.fields)]) as Set<keyof DraftFields>) {
      if (JSON.stringify(editor.fields[field]) !== JSON.stringify(sent[field])) fields[field] = editor.fields[field];
    }
    this.setEditor(target, { base: saved, fields: fields as unknown as DraftFields, status: 'editing' });
    return true;
  }

  /** Moves an editor, with its text and state, to the key of the draft it now rests on, unless other edits are open there. */
  moveEditor(key: string, target: string): boolean {
    const editor = this.state.editors[key];
    if (!editor || editor.status === 'saving' || this.hasEdits(target)) return false;
    this.setEditor(target, editor);
    return true;
  }

  private hasEdits(key: string): boolean {
    const editor = this.state.editors[key];
    return !!editor && (editor.status !== 'editing' || isDirty(editor));
  }

  /**
   * Reloads the workspace and replaces the editor with the latest stored copy. Only a fresh read holding a
   * newer version replaces it, and only if nothing was typed while it was read; otherwise the editor keeps its text
   * and state, and null is returned.
   */
  async reopenLatest(port: SocialWorkspacePort, key: string): Promise<Draft | null> {
    const editor = this.state.editors[key];
    if (!editor?.base) return null;
    await this.load(port);
    const load = this.state.workspace;
    if (load.status !== 'ready' || this.state.editors[key] !== editor) return null;
    const latest = load.snapshot.content.find((draft) => draft.id === editor.base!.id);
    if (!latest || latest.version <= editor.base.version) return null;
    this.setEditor(key, { base: latest, fields: draftFields(latest), status: 'editing' });
    return latest;
  }

  /**
   * Saves the text as it is now; text from an earlier save is never sent again. A new draft or copy whose reply was lost
   * keeps its request ID, so the service answers with the one draft an earlier try made, if any. Text that draft does not
   * hold yet is then saved onto its version 1, so a change made to it elsewhere is a conflict.
   */
  private async save(port: SocialWorkspacePort, key: string, editor: DraftEditor, request: SaveDraft, kind: SaveAttempt['kind']): Promise<Draft | null> {
    const snapshot = workspaceSnapshot(this.state.workspace);
    const recognised = kind !== 'update' && !!snapshot && hasFeature(snapshot, FEATURE_HQ_REQUEST_ID);
    const lost = recognised ? repeatable(editor, snapshot) : undefined;
    const requestId = recognised ? lost?.requestId ?? newRequestId() : undefined;
    const known = lost?.known ?? snapshot?.content.map((draft) => draft.id) ?? [];
    this.setEditor(key, { ...editor, status: 'saving' });
    try {
      const saved = await port.saveDraft(requestId ? { ...editor.fields, request_id: requestId } : request);
      // A claimed successful save must echo the links; only a repeated one may answer with a draft saved from earlier text.
      if (!lost && editor.fields.links && snapshot && hasFeature(snapshot, FEATURE_HQ_REFERENCES)
        && JSON.stringify(saved.links ?? []) !== JSON.stringify(editor.fields.links)) {
        throw new PortFailure({ kind: 'unknown', attemptedAt: new Date().toISOString() });
      }
      this.replaceDraft(saved);
      const changedSince = editor.attempts?.some((attempt) => attempt.requestId && JSON.stringify(attempt.fields) !== JSON.stringify(editor.fields));
      if (lost && changedSince && !sameStoredFields(saved, editor.fields, snapshot!.features)) {
        this.setEditor(key, { base: { ...saved, version: 1 }, fields: editor.fields, status: 'editing' });
        return await this.saveEditor(port, key);
      }
      this.setEditor(key, { base: saved, fields: draftFields(saved), status: 'editing' });
      return saved;
    } catch (reason) {
      const error = portErrorOf(reason) ?? { kind: 'unknown', attemptedAt: new Date().toISOString() };
      this.setEditor(key, {
        ...editor, status: error.kind === 'conflict' ? 'conflict' : 'error', error,
        ...(error.kind === 'unknown' ? { attempts: [...(editor.attempts ?? []), { kind, fields: editor.fields, base: editor.base, known, ...(requestId ? { requestId } : {}) }] } : {}),
      });
      return null;
    }
  }

  private replaceDraft(saved: Draft): void {
    if (this.loading) this.savedDuringLoad.push(saved);
    const { workspace } = this.state;
    if (workspace.status === 'ready') this.set({ ...this.state, workspace: { ...workspace, snapshot: withDraft(workspace.snapshot, saved) } });
    else if (workspace.status !== 'idle' && workspace.last) this.set({ ...this.state, workspace: { ...workspace, last: withDraft(workspace.last, saved) } });
  }

  setView(page: string, value: unknown): void {
    this.set({ ...this.state, view: { ...this.state.view, [page]: value } });
  }
}

const sessions = new Map<string, SocialSession>();

/** The session for an HQ project; the same instance across module remounts. */
export function socialSession(projectId: string): SocialSession {
  let session = sessions.get(projectId);
  if (!session) {
    session = new SocialSession();
    sessions.set(projectId, session);
  }
  return session;
}

/** Test-only: forget every session. */
export function resetSocialSessions(): void {
  sessions.clear();
}

export function useSocialSession(projectId: string): { readonly state: SocialSessionState; readonly session: SocialSession } {
  const session = socialSession(projectId);
  const state = useSyncExternalStore(session.subscribe, session.getState, session.getState);
  return { state, session };
}
