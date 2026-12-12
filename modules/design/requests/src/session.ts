import type {
  ClaimJudgment, DecisionPacket, Digest, DispatchSlot, HandoffStatus, HandoffStatusPort, PacketId, ReturnedCandidate, ReturnsPort,
  ReviewDecision, ReviewEvent, RequestDraft, RequestId, SchedulerPort, SendRecord,
} from './contract.ts';
import { applyEdit, freezeBlockers, linkOf, type DraftEdit } from './draft.ts';
import { advancedVersion, enqueueRequest, nextVersion, relatedDraft, sameDraft, sameVersion, saveFailure, type DraftVersion } from './draft-save.ts';
import { handoffView, type HandoffView } from './handoff.ts';
import { inboxOf, type InboxItem } from './inbox.ts';
import { canonicalBytes, digestOf } from './jcs.ts';
import { deepFreeze } from './packet.ts';
import {
  FreezeBlockedError, OutcomeUnknownError, SendBlockedError, StaleDraftError, type RequestSnapshot, type RequestStore,
} from './store.ts';
import { ValidationError, brandId } from './validate.ts';

export type SaveStatus = 'saved' | 'unsaved' | 'saving' | 'error';

export interface DraftRecovery {
  readonly local: RequestDraft;
  readonly saved: RequestDraft;
  readonly documentRevision: number | undefined;
  readonly readOnly: string | null;
  readonly unconfirmed: boolean;
  readonly revisionConflict?: RequestSnapshot['revisionConflict'];
}

// The draft CAS cannot detect changes to the separately stored freeze and
// review records. Pin the lineage behind a competing revision for this choice.
async function freezeHistoryDigest(snapshot: RequestSnapshot) {
  if (!snapshot.freezeConflict || snapshot.draft?.draftId === snapshot.history.at(-1)?.draftId) return undefined;
  return digestOf({
    packets: snapshot.packets.map(packet => packet.authoringDigest),
    history: snapshot.history, continuations: snapshot.continuations, reviews: snapshot.reviews,
    candidates: Object.fromEntries(snapshot.candidates.map(candidate => [candidate.candidateId, candidate])),
  });
}

const REVISION_CONFLICT = 'Revise could not verify the original draft. The review was recorded and the saved draft was kept.';

export interface SessionState {
  readonly requestId: RequestId;
  readonly draft: RequestDraft | null;
  readonly packets: readonly DecisionPacket[];
  readonly reviews: readonly ReviewEvent[];
  readonly candidates: readonly ReturnedCandidate[];
  /** Durable send records; a packet with one can never be sent again. */
  readonly sends: readonly SendRecord[];
  /** Last connector status stored per packet. */
  readonly statuses: readonly HandoffStatus[];
  /** Packets whose transport call returned in this session (submitting until the connector reports). */
  readonly handedOff: readonly PacketId[];
  /** Why the last status or returns readback was not applied; the last-known values stay. */
  readonly readbackNotes: readonly string[];
  readonly save: SaveStatus;
  readonly savedAt: string | null;
  readonly busy: 'freezing' | 'reviewing' | 'sending' | null;
  readonly error: string | null;
  /** Freeze reasons for the current draft; empty when it can be frozen. */
  readonly blockers: readonly string[];
  readonly readOnly: string | null;
  /** An outcome is unknown; edits are held until `reconcile()`. */
  readonly unknown: boolean;
  /** Different saved content verified during an explicit reconciliation. */
  readonly conflictingDraft?: RequestDraft | null;
  /** A newer document can have identical content without proving the attempted write. */
  readonly draftRecovery?: DraftRecovery | null;
  readonly recovered: readonly string[];
}

export interface SessionOptions {
  readonly debounceMs?: number;
  readonly now: () => string;
}

/**
 * One open request: applies edits immediately in memory, autosaves after a
 * short debounce, and serializes every storage operation so a late autosave
 * can never land after a freeze or revise.
 */
export class RequestSession {
  private readonly store: RequestStore;
  private readonly scheduler: SchedulerPort;
  private readonly options: SessionOptions;
  private value: SessionState;
  private timer: unknown = null;
  private confirmed: DraftVersion;
  private uncertainSave: DraftVersion | null = null;
  private reviewedFreezeHistory: Digest | undefined;
  private readonly listeners = new Set<(state: SessionState) => void>();

  private constructor(store: RequestStore, scheduler: SchedulerPort, options: SessionOptions, snapshot: RequestSnapshot) {
    this.store = store;
    this.scheduler = scheduler;
    this.options = options;
    this.confirmed = snapshot;
    this.value = this.fromSnapshot(snapshot);
  }

  static async open(store: RequestStore, scheduler: SchedulerPort, requestId: RequestId, options: SessionOptions): Promise<RequestSession> {
    const snapshot = await enqueueRequest(store, requestId, () => store.open(requestId));
    return new RequestSession(store, scheduler, options, snapshot);
  }

  private fromSnapshot(snapshot: RequestSnapshot): SessionState {
    return {
      requestId: snapshot.requestId, draft: snapshot.draft, packets: snapshot.packets, reviews: snapshot.reviews,
      candidates: snapshot.candidates, sends: snapshot.sends, statuses: snapshot.handoff, handedOff: [], readbackNotes: [],
      save: 'saved', savedAt: null, busy: null, error: null,
      blockers: snapshot.draft ? freezeBlockers(snapshot.draft, snapshot.packets.at(-1) ?? null) : [],
      readOnly: snapshot.readOnly, unknown: false,
      recovered: snapshot.revisionConflict ? [...snapshot.recovered, REVISION_CONFLICT] : snapshot.recovered,
    };
  }

  get state(): SessionState { return this.value; }

  subscribe(listener: (state: SessionState) => void): () => void {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }

  private set(patch: Partial<SessionState>): void {
    const merged = { ...this.value, ...patch };
    const next: SessionState = patch.draft !== undefined || patch.packets !== undefined
      ? { ...merged, blockers: merged.draft ? freezeBlockers(merged.draft, merged.packets.at(-1) ?? null) : [] }
      : merged;
    this.value = next;
    for (const listener of this.listeners) listener(next);
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    return enqueueRequest(this.store, this.value.requestId, task);
  }

  get editable(): boolean {
    const state = this.value;
    return state.draft !== null && state.busy === null && state.readOnly === null && !state.unknown;
  }

  /** Combined handoff state for one packet; `now` is supplied so rendering stays deterministic. */
  handoffView(packetId: PacketId, now: string): HandoffView | null {
    const state = this.value;
    const packet = state.packets.find((item) => item.packetId === packetId);
    if (!packet) return null;
    return handoffView({
      packet, isHead: state.packets.at(-1)?.packetId === packetId,
      send: state.sends.find((item) => item.packet.packetId === packetId) ?? null,
      status: state.statuses.find((item) => item.packet.packetId === packetId) ?? null,
      candidates: state.candidates, now, handedThisSession: state.handedOff.includes(packetId),
    });
  }

  /** The returned-work inbox for this request. */
  get inbox(): InboxItem[] { return inboxOf(this.value.candidates, this.value.reviews); }

  /** Applies an edit and schedules autosave. Returns false while edits are held. */
  edit(edit: DraftEdit): boolean {
    const draft = this.value.draft;
    if (!this.editable || !draft) return false;
    this.set({ draft: applyEdit(draft, edit, this.options.now()), save: 'unsaved', error: null });
    this.schedule();
    return true;
  }

  private schedule(): void {
    if (this.timer !== null) this.scheduler.clearTimeout(this.timer);
    this.timer = this.scheduler.setTimeout(() => { this.timer = null; void this.flushPending(); }, this.options.debounceMs ?? 400);
  }

  private cancelTimer(): void {
    if (this.timer !== null) this.scheduler.clearTimeout(this.timer);
    this.timer = null;
  }

  /** Lifecycle events drain pending edits but cannot authorize a retry. */
  flushPending(): Promise<void> {
    return this.save(null);
  }

  /** An explicit retry only applies to the exact failure visible when called. */
  flush(): Promise<void> {
    return this.save(this.value.save === 'error' ? this.value : null);
  }

  private save(retry: SessionState | null): Promise<void> {
    this.cancelTimer();
    return this.enqueue(async () => {
      const draft = this.value.draft;
      if (!draft || this.value.readOnly || this.value.unknown || (this.value.save !== 'unsaved' && this.value !== retry)) return;
      this.set({ save: 'saving' });
      if (!await this.checkBase()) return;
      const attempted = nextVersion(this.confirmed, draft);
      try {
        await this.store.saveDraft(draft, this.confirmed.draftDocumentRevision);
      } catch (error) {
        this.cancelTimer();
        const failure = saveFailure(error);
        if (failure === 'unknown') this.uncertainSave = attempted;
        const reason = error instanceof Error ? error.message : String(error);
        this.set({ save: 'error', unknown: failure !== 'refused', error: failure === 'conflict'
          ? 'The saved draft changed. Your edits are still here. Reconcile to check the saved version.'
          : failure === 'unknown' ? `Draft save unconfirmed. ${reason}` : `Draft not saved. ${reason}` });
        return;
      }
      this.confirmed = attempted;
      this.set({ save: this.value.draft === draft ? 'saved' : 'unsaved', savedAt: this.options.now(), error: null });
    });
  }

  private async checkBase(): Promise<boolean> {
    try {
      const snapshot = await this.store.open(this.value.requestId);
      if (!snapshot.readOnly && sameVersion(snapshot, this.confirmed)) return true;
      this.cancelTimer();
      const frozen = snapshot.history.some(draft => draft.draftId === this.confirmed.draft?.draftId);
      this.set({ save: this.value.save === 'saved' ? 'saved' : 'error', unknown: true,
        error: frozen ? 'Another freeze consumed this draft. Reconcile to check the saved version.'
          : 'The saved draft changed or is unavailable. Reconcile to check the saved version.' });
    } catch {
      this.cancelTimer();
      this.set({ save: this.value.save === 'saved' ? 'saved' : 'error', error: 'Couldn’t check the saved draft. Your edits are still here.' });
    }
    return false;
  }

  /** Exact bytes of the in-memory draft, as autosave would write them. */
  draftBytes(): Uint8Array | null {
    return this.value.draft ? canonicalBytes(this.value.draft) : null;
  }

  /** Stores the image bytes and adds an unselected attachment candidate. */
  async addAttachment(bytes: Uint8Array, meta: { readonly mediaType: string; readonly label: string; readonly attachmentId: string }): Promise<boolean> {
    if (!this.editable) return false;
    const blobDigest = await this.enqueue(() => this.store.putAttachmentBlob(bytes));
    return this.edit({
      type: 'add-attachment',
      attachment: { attachmentId: brandId(meta.attachmentId), blobDigest, mediaType: meta.mediaType, bytes: bytes.length, label: meta.label },
    });
  }

  /** Freezes the current draft. Never sends; sending is a separate explicit action elsewhere. */
  freeze(): Promise<DecisionPacket | null> {
    const draft = this.value.draft;
    const versioned = this.confirmed.draftDocumentRevision !== undefined;
    if (!this.editable || !draft || (versioned && this.value.save === 'error')) return Promise.resolve(null);
    this.cancelTimer();
    // Queue the pending edit first so a later competing edit cannot look like an older,
    // unflushed predecessor of the frozen draft during recovery. Never retry a failed save.
    if (versioned && this.value.save === 'unsaved') void this.flushPending();
    this.set({ busy: 'freezing', error: null });
    return this.enqueue(async () => {
      if (this.value.unknown || (versioned && this.value.save !== 'saved') || !await this.checkBase()) {
        this.set({ busy: null });
        return null;
      }
      try {
        const result = await this.store.freeze(draft);
        this.set({
          busy: null, draft: result.continuation, packets: [...this.value.packets, result.packet],
          ...this.afterReplacement(result.continuation, result.cleanup),
        });
        return result.packet;
      } catch (error) {
        this.fail(error);
        if (!this.value.unknown && this.value.save === 'unsaved') this.schedule();
        return null;
      }
    });
  }

  private afterReplacement(draft: RequestDraft, cleanup: 'done' | 'pending'): Partial<SessionState> {
    this.cancelTimer();
    const replacement = nextVersion(this.confirmed, draft);
    if (cleanup === 'pending') {
      this.uncertainSave = replacement;
      return { save: 'error', unknown: true, error: 'The new draft could not be confirmed. Reconcile before making changes.' };
    }
    this.confirmed = replacement;
    return { save: 'saved', savedAt: this.options.now() };
  }

  private fail(error: unknown): void {
    if (error instanceof OutcomeUnknownError) this.set({ busy: null, unknown: true, error: error.message });
    else if (error instanceof FreezeBlockedError) this.set({ busy: null, error: error.reasons.join(' ') });
    else if (error instanceof StaleDraftError || error instanceof SendBlockedError) this.set({ busy: null, error: error.message });
    else this.set({ busy: null, error: error instanceof Error ? error.message : String(error) });
  }

  /** Appends an accept / revise / defer / reject event. Only revise creates a draft; reject creates no draft and no execution. Revise replaces the draft with a linked revision draft. */
  review(candidate: ReturnedCandidate, decision: ReviewDecision, note = '', judgments: readonly ClaimJudgment[] = []): Promise<ReviewEvent | null> {
    if (this.value.busy || this.value.readOnly || this.value.unknown) return Promise.resolve(null);
    // A revise event stores the replacement identity, not its contents. Recovery
    // must start from the same saved edits, including typing during a prior save.
    if (decision === 'revise') {
      if (this.value.save === 'error') return Promise.resolve(null);
      if (this.value.save === 'unsaved') void this.flushPending();
    }
    this.set({ busy: 'reviewing', error: null });
    return this.enqueue(async () => {
      if (this.value.unknown || (decision === 'revise' && (this.value.save !== 'saved' || !await this.checkBase()))) {
        this.set({ busy: null });
        return null;
      }
      try {
        const result = await this.store.recordReview({
          requestId: this.value.requestId, candidate, decision, note, judgments,
          active: this.value.draft, expectedRevision: this.confirmed.draftDocumentRevision,
        });
        const known = this.value.candidates.some((item) => item.candidateId === candidate.candidateId);
        this.set({
          busy: null, reviews: [...this.value.reviews, result.event],
          candidates: known ? this.value.candidates : [...this.value.candidates, candidate],
          ...(result.draft ? { draft: result.draft, ...this.afterReplacement(result.draft, result.cleanup) } : {}),
        });
        return result.event;
      } catch (error) {
        this.fail(error);
        return null;
      }
    });
  }

  /**
   * The explicit, confirmed Send. The send record is durable before the
   * transport call, so a crash or an exception afterwards leaves a fence, never
   * a resendable packet. `confirmedDestinationId` is the destination the owner
   * saw and confirmed; a different destination is refused.
   */
  send(dispatch: DispatchSlot, packetId: PacketId, confirmedDestinationId: string): Promise<'sent' | 'blocked' | 'unknown'> {
    if (this.value.busy || this.value.readOnly || this.value.unknown) return Promise.resolve('blocked');
    this.set({ busy: 'sending', error: null });
    return this.enqueue(async () => {
      if (this.value.unknown) {
        this.set({ busy: null });
        return 'blocked' as const;
      }
      let begun;
      try {
        begun = await this.store.beginSend({ requestId: this.value.requestId, packetId, expectedDestinationId: confirmedDestinationId });
      } catch (error) {
        this.fail(error);
        return error instanceof OutcomeUnknownError ? 'unknown' as const : 'blocked' as const;
      }
      this.set({ sends: [...this.value.sends, begun.record] });
      try {
        dispatch.requestSend(begun.link, begun.binding);
      } catch (error) {
        // The record stays: the packet reads as unknown and cannot be resent.
        this.set({ busy: null, error: `Handoff outcome is unknown: ${error instanceof Error ? error.message : String(error)}. Check the connector status; do not resend.` });
        return 'unknown' as const;
      }
      this.set({ busy: null, handedOff: [...this.value.handedOff, packetId] });
      return 'sent' as const;
    });
  }

  /**
   * Reads each packet's status through the read-only port and stores the last
   * known value. The port has no send method and nothing else is passed to it.
   * A failed or rejected reading keeps the last-known status and says why.
   */
  refreshHandoff(port: HandoffStatusPort): Promise<void> {
    return this.enqueue(async () => {
      if (this.value.readOnly || this.value.unknown) return;
      const notes: string[] = [];
      for (const packet of this.value.packets) {
        let raw;
        try { raw = await port.read(linkOf(packet)); } catch (error) {
          notes.push(`Status for packet #${packet.lineage.sequence} could not be read: ${error instanceof Error ? error.message : String(error)}`);
          continue;
        }
        if (raw === null) continue;
        try {
          const result = await this.store.recordHandoffStatus(this.value.requestId, raw);
          if (result.stored && result.status) {
            const status = result.status;
            this.set({ statuses: [...this.value.statuses.filter((item) => item.packet.packetId !== status.packet.packetId), status] });
          } else if (result.reason) notes.push(`Status for packet #${packet.lineage.sequence} ignored: ${result.reason}.`);
        } catch (error) {
          notes.push(`Status for packet #${packet.lineage.sequence} rejected: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      this.set({ readbackNotes: notes });
    });
  }

  /** Reads returned candidates through the read-only port; invalid items are skipped and reported. */
  refreshReturns(port: ReturnsPort): Promise<void> {
    return this.enqueue(async () => {
      if (this.value.readOnly || this.value.unknown) return;
      const notes: string[] = [];
      let items: readonly unknown[];
      try { items = await port.list(this.value.requestId); } catch (error) {
        this.set({ readbackNotes: [`Returned work could not be read: ${error instanceof Error ? error.message : String(error)}`] });
        return;
      }
      for (const raw of items) {
        try {
          const { candidate, added } = await this.store.ingestCandidate(this.value.requestId, raw);
          if (added) this.set({ candidates: [...this.value.candidates, candidate] });
        } catch (error) {
          if (error instanceof OutcomeUnknownError) { this.fail(error); return; }
          notes.push(`A returned item was skipped: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
      this.set({ readbackNotes: notes });
    });
  }

  /** Records an owner-reported return. Write-once, labelled, and never counted as an observation. */
  reportReturn(input: { readonly packetId: PacketId; readonly claims: readonly string[]; readonly artifacts?: readonly { readonly kind: 'note' | 'capture'; readonly label: string }[]; readonly host?: string; readonly model?: string }): Promise<ReturnedCandidate | null> {
    if (this.value.busy || this.value.readOnly || this.value.unknown) return Promise.resolve(null);
    return this.enqueue(async () => {
      if (this.value.unknown) return null;
      try {
        const packet = this.value.packets.find((item) => item.packetId === input.packetId);
        if (!packet) throw new ValidationError('packet', 'unknown packet');
        const candidate = await this.store.reportOwnerReturn({ ...input, requestId: this.value.requestId, packet: linkOf(packet) });
        this.set({ candidates: [...this.value.candidates, candidate], error: null });
        return candidate;
      } catch (error) {
        this.fail(error);
        return null;
      }
    });
  }

  private adopt(snapshot: RequestSnapshot): void {
    this.cancelTimer();
    this.confirmed = snapshot;
    this.uncertainSave = null;
    this.reviewedFreezeHistory = undefined;
    this.value = this.fromSnapshot(snapshot);
    for (const listener of this.listeners) listener(this.value);
  }

  /** Re-reads storage after an unknown outcome. Never repeats the uncertain write. */
  reconcile(): Promise<void> {
    return this.enqueue(async () => {
      if (!this.value.unknown) return;
      const local = this.value.draft;
      if (this.value.draftRecovery) this.set({ draftRecovery: null, conflictingDraft: null });
      const snapshot = await this.store.open(this.value.requestId);
      if (!local) {
        this.adopt(snapshot);
        return;
      }
      const stored = snapshot.draft;
      if (!stored || stored.requestId !== local.requestId || (snapshot.readOnly && !snapshot.freezeConflict)) {
        this.set({ conflictingDraft: null, error: 'The saved draft is unavailable. Your edits are still here.' });
        return;
      }
      const attempted = this.uncertainSave;
      if (!snapshot.readOnly && sameVersion(snapshot, attempted ?? this.confirmed)) {
        if (sameDraft(stored, local)) {
          this.adopt(snapshot);
          return;
        }
        // An older write succeeded, or an unrelated operation was reconciled.
        // Neither confirms edits made while it was in flight.
        this.confirmed = snapshot;
        this.uncertainSave = null;
        this.set({ ...this.fromSnapshot(snapshot), draft: local, save: 'error', conflictingDraft: null,
          error: 'Your latest edits are still unsaved. Retry save to keep them.' });
        return;
      }
      if (!advancedVersion(snapshot, this.confirmed, attempted) || !relatedDraft(snapshot, local, this.value.packets, this.confirmed)) {
        this.set({ conflictingDraft: null, error: 'Couldn’t verify a newer draft for this request. Your edits are still here.' });
        return;
      }
      const identical = sameDraft(stored, local);
      if (!attempted && !snapshot.readOnly && !snapshot.revisionConflict && (identical || this.value.save === 'saved'
        || snapshot.history.some(draft => sameDraft(draft, local)))) {
        this.adopt(snapshot);
        return;
      }
      this.reviewedFreezeHistory = await freezeHistoryDigest(snapshot);
      const draftRecovery = deepFreeze({ local, saved: stored, documentRevision: snapshot.draftDocumentRevision,
        readOnly: snapshot.readOnly, unconfirmed: !!attempted, revisionConflict: snapshot.revisionConflict });
      this.set({ draftRecovery, conflictingDraft: identical ? null : stored,
        error: snapshot.revisionConflict ? `${REVISION_CONFLICT} Review the saved version before discarding your edits.`
          : attempted ? 'The original save is unconfirmed. Review the current saved version before discarding your edits.'
          : 'A different version was saved. Review it before replacing your local edits.' });
    });
  }

  /** Explicitly choose a reviewed competing version. A new change invalidates the choice. */
  useSavedDraft(reviewed: RequestDraft): Promise<void> {
    const choice = this.value.draftRecovery;
    return this.enqueue(async () => {
      if (!choice || choice !== this.value.draftRecovery || choice.saved !== reviewed
        || choice.local !== this.value.draft || !this.value.unknown) return;
      const snapshot = await this.store.open(this.value.requestId, 'inspect');
      if (snapshot.readOnly !== choice.readOnly || snapshot.draftDocumentRevision !== choice.documentRevision
        || snapshot.revisionConflict !== choice.revisionConflict
        || !sameDraft(snapshot.draft, reviewed) || !relatedDraft(snapshot, choice.local, this.value.packets, this.confirmed)
        || this.reviewedFreezeHistory !== await freezeHistoryDigest(snapshot)
        || !await this.store.matchesDraft(reviewed, choice.documentRevision)) {
        this.set({ draftRecovery: null, conflictingDraft: null, error: 'The saved version changed again. Reconcile to review it.' });
        return;
      }
      this.adopt(snapshot);
    });
  }

  dispose(): void {
    if (this.value.save === 'unsaved' && !this.value.unknown) void this.flushPending();
    else this.cancelTimer();
    this.listeners.clear();
  }
}
