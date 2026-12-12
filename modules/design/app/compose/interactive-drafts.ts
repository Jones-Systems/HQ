import { isIdText, type AnnotationRef, type Point } from '../../annotations/src/contract.ts';
import { isFiniteNumber } from '../../annotations/src/geometry.ts';
import { LIMITS as MARK_LIMITS } from '../../annotations/src/validate.ts';
import { PROJECTS_KEY_PREFIX, StorageConflictError, WORKSPACE_NAMESPACE, type ProjectStoragePort } from '../../projects/src/contract.ts';
import { LIMITS } from '../../requests/src/validate.ts';
import { DesignBridgeError } from './bridge-documents.ts';
import { authoringDigest, canonicalize, sameCanonical } from './canonical.ts';
import { PROPOSAL_ID, proposalDigest, type ProposalSubmission } from './interactive-authoring.ts';
import { catalogProject, interactiveTarget, type InteractiveCatalogItem } from './runtime-ports.ts';
import type { DesignWorkspace } from './workspace.ts';

type Text = { readonly text: string; readonly pending: boolean };
type Proposal = Text & {
  readonly kind: 'proposal'; readonly version: string | null; readonly excluded: readonly string[];
  readonly submission?: ProposalSubmission;
};
type Edit = Text & { readonly kind: 'edit'; readonly version: string; readonly id: string; readonly original: string };
export type CommentDraft = Text & {
  readonly kind: 'comment'; readonly version: string; readonly tool: 'label' | 'box'; readonly points: readonly Point[];
};
type Entry = Proposal | Edit | CommentDraft;
type Draft = { readonly entries: readonly Entry[]; readonly nextNote: string };
type Status = 'loading' | 'ready' | 'memory' | 'saving' | 'saved' | 'unsupported' | 'unavailable' | 'conflict' | 'unknown' | 'invalid' | 'refused';
type Snapshot = Draft & { readonly status: Status; readonly committing: boolean };
export type ReviewDrafts = Snapshot & { readonly store: ReviewDraftStore };
export function draftHold({ committing, status }: Snapshot) {
  if (committing) return 'Wait for the save to finish.';
  if (status === 'loading') return 'Checking local drafts…';
  if (status === 'unavailable' || status === 'unsupported' || status === 'unknown' || status === 'conflict' || status === 'refused') {
    return 'Check local drafts in Review first.';
  }
  return null;
}
const EMPTY: Draft = { entries: [], nextNote: '' };
const SCHEMA = 'hq.design.live-review-draft/v1';
const text = (value: unknown, limit: number) => typeof value === 'string' && value.length <= limit;
const version = (value: unknown) => typeof value === 'string' && /^capture-[a-f0-9]{64}$/u.test(value);
const record = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const fields = (value: unknown, keys: string[]): value is Record<string, unknown> =>
  record(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));

function validEntry(value: unknown): value is Entry {
  if (!record(value) || typeof value.pending !== 'boolean') return false;
  const common = ['kind', 'version', 'text', 'pending'];
  if (value.kind === 'proposal') {
    const keys = [...common, 'excluded'];
    if ('submission' in value) {
      keys.push('submission');
      const attempt = value.submission;
      if (!version(value.version) || !fields(attempt, ['creationId', 'digest'])
        || typeof attempt.creationId !== 'string' || !PROPOSAL_ID.test(attempt.creationId)
        || typeof attempt.digest !== 'string' || !/^sha256:[a-f0-9]{64}$/u.test(attempt.digest)) return false;
    }
    return fields(value, keys) && (value.version === null || version(value.version)) && text(value.text, LIMITS.intent)
      && Array.isArray(value.excluded) && value.excluded.length <= MARK_LIMITS.annotations && value.excluded.every(isIdText);
  }
  if (value.kind === 'edit') return fields(value, [...common, 'id', 'original'])
    && version(value.version) && isIdText(value.id) && text(value.text, MARK_LIMITS.note) && text(value.original, MARK_LIMITS.note);
  return value.kind === 'comment' && fields(value, [...common, 'tool', 'points'])
    && version(value.version) && text(value.text, MARK_LIMITS.note) && (value.tool === 'label' || value.tool === 'box')
    && Array.isArray(value.points) && value.points.length <= (value.tool === 'label' ? 1 : 2)
    && value.points.every(point => fields(point, ['x', 'y']) && isFiniteNumber(point.x) && isFiniteNumber(point.y));
}

const slot = (entry: Entry) => entry.kind === 'proposal' ? entry.kind : entry.kind + '/' + entry.version;
function parse(value: unknown, scope: string): Draft | null {
  if (!fields(value, ['schema', 'scope', 'writeId', 'entries', 'nextNote']) || value.schema !== SCHEMA || value.scope !== scope
    || typeof value.writeId !== 'string' || !/^[a-f0-9-]{36}$/u.test(value.writeId)
    || !Array.isArray(value.entries) || !value.entries.every(validEntry) || typeof value.nextNote !== 'string'
    || value.nextNote.length > MARK_LIMITS.note || new Set(value.entries.map(slot)).size !== value.entries.length) return null;
  return { entries: value.entries, nextNote: value.nextNote };
}

// Projects and Flows may mount different wrappers of the same workspace. Share a single writer
// through their project document accessor, including while its last change is still in flight.
const writers = new WeakMap<DesignWorkspace['contentFor'], Map<string, ReviewDraftStore>>();
export type ReviewDraftStore = ReturnType<typeof createWriter>;
export function reviewDraftFor(workspace: DesignWorkspace, item: InteractiveCatalogItem): ReviewDraftStore {
  const project = catalogProject(item);
  const { hostId, rootId, sourceProjectId, relativePath, revision, metadata, repoIdentity } = item.entry;
  const target = interactiveTarget(item);
  // Like samePreviewSource, include the exact presentation. Only a digest goes to storage.
  const identity = JSON.stringify([workspace.storageTag.status, project.id, hostId, rootId, sourceProjectId, relativePath,
    revision, metadata.sourceKind, repoIdentity.localOnly, repoIdentity.rootCommit, repoIdentity.normalizedRemote, target]);
  const group = writers.get(workspace.contentFor) ?? new Map<string, ReviewDraftStore>();
  writers.set(workspace.contentFor, group);
  const existing = group.get(identity);
  if (existing) return existing;
  const durable = workspace.bridged && workspace.storageTag.status === 'workspace'
    && !!target && !!hostId && !!rootId && !!sourceProjectId && !!revision?.trim();
  const store = createWriter(item, durable ? async () => {
    const { storage, tag, content } = await workspace.contentFor(project);
    if (tag.status !== 'workspace' || content.projectId !== project.id) throw Error('Project unavailable');
    const scope = await authoringDigest(identity);
    return { storage, scope, key: PROJECTS_KEY_PREFIX + 'review-drafts/' + scope.slice(7) };
  } : null, () => { if (group.get(identity) === store) group.delete(identity); });
  group.set(identity, store);
  return store;
}

type Binding = { storage: ProjectStoragePort; scope: string; key: string };
type SaveResult = 'saved' | 'refused' | 'unknown';
function createWriter(item: InteractiveCatalogItem, open: (() => Promise<Binding>) | null, release: () => void) {
  let state: Snapshot = { ...EMPTY, status: open ? 'loading' : 'memory', committing: false };
  let base = EMPTY;
  let revision: string | null = null;
  let binding: Binding | undefined;
  let reading = false;
  let writing: Promise<void> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  function update(patch: Partial<Snapshot>) {
    state = { ...state, ...patch };
    for (const listener of listeners) listener();
  }
  function retire() {
    if (!listeners.size && !state.committing && !writing && !reading && (state.status === 'ready' || state.status === 'saved')) release();
  }
  async function load() {
    if (!open || writing || reading || state.committing || state.status === 'saving') return;
    reading = true;
    update({ status: 'loading' });
    try {
      binding = await open();
      const stored = await binding.storage.readDocument(WORKSPACE_NAMESPACE, binding.key);
      const draft = stored === null ? EMPTY : parse(stored.value, binding.scope);
      if (!draft) { update({ status: 'unsupported' }); return; }
      revision = stored?.revision ?? null;
      base = draft;
      update({ ...draft, status: stored ? 'saved' : 'ready' });
    } catch { update({ status: 'unavailable' }); }
    finally { reading = false; retire(); }
  }
  async function writeLatest({ storage, key, scope }: Binding) {
    while (state.status === 'saving') {
      const draft: Draft = { entries: state.entries, nextNote: state.nextNote };
      if (sameCanonical(base, draft)) { update({ status: revision ? 'saved' : 'ready' }); return; }
      // A second window could write identical text at the same revision. Match this attempt too.
      let value: Draft & { schema: string; scope: string; writeId: string };
      try {
        value = { schema: SCHEMA, scope, writeId: globalThis.crypto.randomUUID(), ...draft };
        if (!parse(value, scope) || new TextEncoder().encode(canonicalize(value)).length > 2_000_000) {
          update({ status: 'invalid' }); return;
        }
      } catch { update({ status: 'invalid' }); return; }
      const next = String(Number(revision) + 1);
      try {
        await storage.writeDocument(WORKSPACE_NAMESPACE, key, value, { expectedRevision: revision });
      } catch (error) {
        if (error instanceof StorageConflictError) { update({ status: 'conflict' }); return; }
        if (error instanceof DesignBridgeError && error.kind !== 'unknown') { update({ status: 'refused' }); return; }
        // A lost reply may still have committed. Only the original next revision can confirm it.
      }
      const stored = await storage.readDocument(WORKSPACE_NAMESPACE, key).catch(() => null);
      if (!stored || stored.revision !== next || !sameCanonical(stored.value, value)) {
        update({ status: 'unknown' }); return;
      }
      revision = next;
      base = draft;
    }
  }
  function flush(): Promise<void> | undefined {
    clearTimeout(timer);
    if (!writing && binding && state.status === 'saving') {
      writing = writeLatest(binding).finally(() => {
        writing = undefined;
        if (state.status === 'saving') return flush();
        else retire();
      });
    }
    return writing;
  }
  function change(patch: Partial<Draft>, immediate = false) {
    if (state.status === 'loading') return;
    const writable = ['ready', 'saved', 'saving', 'invalid'].includes(state.status);
    update({ ...patch, ...(writable ? { status: 'saving' } : {}) });
    if (!writable) return;
    clearTimeout(timer);
    if (immediate || !listeners.size) void flush();
    else timer = setTimeout(flush, 250);
  }
  function replace(entry: Entry, replacement: Entry | null) {
    const entries = [...state.entries];
    const index = entries.findIndex(old => slot(old) === slot(entry));
    if (replacement) entries[index < 0 ? entries.length : index] = replacement;
    else if (index >= 0) entries.splice(index, 1);
    change({ entries }, !replacement);
  }
  return {
    snapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (state.status === 'loading') void load();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) { void flush(); retire(); }
      };
    },
    reload: load,
    flush,
    retry() {
      if (state.status !== 'refused' || state.committing) return;
      update({ status: 'saving' });
      return flush();
    },
    set(entry: Entry) {
      if (draftHold(state)) return;
      // Editing, including deleting every character, cannot detach a submitted proposal.
      // Only an explicit Clear or a confirmed receipt retires the identity.
      if (entry.kind === 'proposal') {
        const previous = state.entries.find(old => old.kind === 'proposal');
        if (previous?.pending && !previous.submission) return;
        if (previous?.submission) {
          replace(previous, { ...entry, version: previous.version, submission: previous.submission });
          // Do not coalesce reviewed resume and an immediate Save back into the same pending
          // document. The resume must still compete at the revision this window observed.
          if (previous.pending && !entry.pending) void flush();
          return;
        }
      }
      replace(entry, entry);
    },
    clear(entry: Entry) { if (!draftHold(state) && state.entries.includes(entry)) replace(entry, null); },
    nextNote(nextNote: string) { if (state.nextNote !== nextNote) change({ nextNote }, !nextNote); },
    // Fence an intentional save before entering Requests or Annotations. A crash or ambiguous
    // reply leaves the text for review and cannot silently create a second request or comment.
    async commit(entry: Entry, action: (submission?: ProposalSubmission) => Promise<SaveResult>,
      selection?: { readonly version: string; readonly marks: readonly AnnotationRef[] }) {
      if (draftHold(state) || entry.pending || !state.entries.includes(entry)) return;
      update({ committing: true });
      try {
        let pending: Entry = { ...entry, pending: true };
        if (entry.kind === 'proposal') {
          const version = entry.version ?? selection?.version;
          if (!version || (selection && selection.version !== version)) return 'refused';
          let submission = entry.submission;
          if (!submission) {
            try {
              const creationId = `request_${globalThis.crypto.randomUUID()}`;
              submission = { creationId, digest: await proposalDigest(creationId, item, version, entry.text, selection?.marks ?? []) };
            } catch {
              if (state.status !== 'memory') update({ status: 'invalid' });
              return 'refused';
            }
          }
          pending = { ...entry, version, submission, pending: true };
        }
        replace(entry, pending);
        await flush();
        if (state.status !== 'saved' && state.status !== 'memory') {
          if (!base.entries.includes(pending)) replace(pending, entry);
          return;
        }
        const result = await action(pending.kind === 'proposal' ? pending.submission : undefined).catch(() => 'unknown' as const);
        if (result !== 'unknown') {
          // Another window may already be using this ID even if our own action stopped early.
          const resumed = pending.kind === 'proposal' ? { ...pending, pending: false } : entry;
          replace(pending, result === 'saved' ? null : resumed);
          await flush();
        }
        return result;
      } finally { update({ committing: false }); retire(); }
    },
  };
}
