import {
  checkDraft, draftFields, FEATURE_HQ_REFERENCES, isDirty, portErrorNotice, SLOT_MESSAGES, workspaceSnapshot,
  type Draft, type DraftEditor, type DraftFields, type PortError, type SaveAttempt, type SocialSession, type SocialWorkspacePort,
} from '../core';
import type { SaveState } from '@hq/ui';

export type ChangeResult =
  | { readonly ok: true; readonly draft: Draft }
  | { readonly ok: false; readonly error: PortError | { readonly kind: 'blocked'; readonly message: string }; readonly reconciliation?: Reconciliation['kind'] };

export const BLOCKED_BY_EDIT = 'This draft has unsaved edits in the Library. Save or discard them first.';

/**
 * Changes stored fields of one draft (planning date/time, archive state) through exactly one versioned
 * save of the stored record. Unsaved editor text is never folded in: a draft with unsaved edits is
 * refused, and a clean open editor is closed so it reopens from the saved record.
 */
export async function changeDraft(
  session: SocialSession, port: SocialWorkspacePort, draft: Draft, patch: Partial<Pick<DraftFields, 'planned_date' | 'planning_slot' | 'archived'>>, reconcileUnknown = false,
): Promise<ChangeResult> {
  const key = `change:${draft.id}`;
  // A domain switch may remount Calendar while the previous versioned save
  // or its read-back is still in flight. Keep that editor and its evidence.
  if (session.getState().editors[key]) return { ok: false, error: { kind: 'blocked', message: 'A change to this draft is still being checked.' } };
  const open = session.getState().editors[draft.id];
  if (open && (isDirty(open) || open.status !== 'editing')) return { ok: false, error: { kind: 'blocked', message: BLOCKED_BY_EDIT } };
  if (open) session.closeEditor(draft.id);
  session.openEditor(key, draft);
  session.editDraft(key, patch);
  const saved = await session.saveEditor(port, key);
  const error = session.getState().editors[key]?.error;
  if (!saved && error?.kind === 'unknown' && reconcileUnknown) {
    const reconciled = await reconcileUnknownSave(session, port, key);
    session.closeEditor(key);
    if (reconciled.kind === 'applied') return { ok: true, draft: reconciled.draft };
    return { ok: false, error, reconciliation: reconciled.kind };
  }
  session.closeEditor(key);
  if (saved) return { ok: true, draft: saved };
  return { ok: false, error: error ?? { kind: 'unknown', attemptedAt: new Date().toISOString() } };
}

/** What the save bar shows for an editor. A conflict has its own banner and keeps the last indicator. */
export function saveStateOf(editor: DraftEditor): SaveState {
  if (editor.status === 'saving') return 'saving';
  if (editor.status === 'error') return editor.error?.kind === 'unknown' ? 'unknown' : 'failed';
  if (editor.status === 'conflict') return 'failed';
  return isDirty(editor) ? 'unsaved' : 'saved';
}

export function sameStoredFields(draft: Draft, fields: DraftFields, features: readonly string[]): boolean {
  const checked = checkDraft(fields, { features });
  if (!checked.ok) return false;
  const actual = checkDraft(draftFields(draft), { features });
  return actual.ok && JSON.stringify(actual.value.fields) === JSON.stringify(checked.value.fields)
    && (!features.includes(FEATURE_HQ_REFERENCES) || JSON.stringify(draft.links ?? []) === JSON.stringify(checked.value.links ?? []));
}

export type Reconciliation =
  /** The save happened; the editor now rests on the stored copy. */
  | { readonly kind: 'applied'; readonly draft: Draft }
  /** The stored copy is unchanged; saving again is safe and is the user's choice. */
  | { readonly kind: 'not-applied' }
  /** A new draft is not in the library. It may still arrive, so saving again can leave two; that is the user's choice. */
  | { readonly kind: 'not-seen' }
  /** Someone else's change is stored; treat as a conflict. */
  | { readonly kind: 'changed' }
  /** A new draft whose text now exists in the library; it may be the lost save, but that is not proved. */
  | { readonly kind: 'possible-match'; readonly drafts: readonly Draft[] }
  | { readonly kind: 'unavailable' };

/** The earlier create or copy that would have left exactly this draft. */
function madeBy(editor: DraftEditor, draft: Draft, features: readonly string[]): SaveAttempt | undefined {
  return editor.attempts?.find((attempt) => attempt.kind !== 'update' && !attempt.known.includes(draft.id) && sameStoredFields(draft, attempt.fields, features));
}

/**
 * Reconciles a save whose result is unknown by reading the workspace once and comparing it with what was sent. Text
 * typed since, also during the read, stays in the editor. It never saves: any further save is a separate explicit
 * user action.
 */
export async function reconcileUnknownSave(session: SocialSession, port: SocialWorkspacePort, key: string): Promise<Reconciliation> {
  await session.load(port);
  const load = session.getState().workspace;
  const editor = session.getState().editors[key];
  const last = editor?.attempts?.at(-1);
  if (load.status !== 'ready' || !editor || !last) return { kind: 'unavailable' };
  const { content, features } = load.snapshot;
  const drafts = content.filter((draft) => madeBy(editor, draft, features));
  if (drafts.length) return { kind: 'possible-match', drafts };
  if (last.kind !== 'update' || !last.base) return { kind: 'not-seen' };
  const { id, version } = last.base;
  const latest = content.find((draft) => draft.id === id);
  if (latest?.version === version) return { kind: 'not-applied' };
  const stored = latest?.version === version + 1
    ? editor.attempts!.find((attempt) => attempt.kind === 'update' && attempt.base?.version === version && sameStoredFields(latest, attempt.fields, features))
    : undefined;
  if (!latest || !stored || !session.adoptSaved(key, latest, stored.fields)) return { kind: 'changed' };
  return { kind: 'applied', draft: latest };
}

/** Moves the text of a new draft or copy, with anything typed since it was sent, onto the stored draft it had made. */
export function moveToStored(session: SocialSession, key: string, draft: Draft): boolean {
  const { editors, workspace } = session.getState();
  const editor = editors[key];
  const sent = editor && madeBy(editor, draft, workspaceSnapshot(workspace)?.features ?? []);
  return !!sent && session.adoptSaved(key, draft, sent.fields, draft.id);
}

/** Maps a validation message to the field it names, for `aria-invalid`. */
export function invalidField(error: PortError | undefined): keyof DraftFields | null {
  if (error?.kind !== 'invalid') return null;
  const message = error.message;
  if (message.startsWith('Title')) return 'title';
  if (message.startsWith('Body')) return 'body';
  if (message === 'Unknown channel') return 'channel';
  if (message === 'Unknown brand') return 'brand_id';
  if (message.includes('planning date') || message.startsWith('Planning date')
    || Object.values(SLOT_MESSAGES).some((reason) => reason === message)) return 'planned_date';
  if (message.includes('links') || message.startsWith('Links')) return 'links';
  return null;
}

/** Service messages carry no final stop; add one so a following sentence reads correctly. */
function sentence(message: string): string {
  return /[.!?]$/u.test(message) ? message : `${message}.`;
}

export function errorText(error: PortError | { kind: 'blocked'; message: string }, action: import('../core').PortAction = 'save'): string {
  return error.kind === 'blocked' ? sentence(error.message) : portErrorNotice(error, action).message;
}
