import { clonePlain } from '../core/clone';
import type { Item } from '../core/types';
import {
  PlannerPortError, REPLAY_FEATURE,
  type Anchor, type ApplyResult, type CheckResult, type HistoryEntry, type PlannerError, type PlannerHealth, type PlannerPort,
  type PlannerRecovery, type PlannerRecoveryError, type RecoveryIntent, type SettingsWriteResult, type Snapshot, type UnavailableReason,
  type WriteResult,
} from '../core/port';
import { parseIntent } from './intent';
import { probePlanner } from './health';
import {
  ENTITY_ID_PATTERN, isServiceResponse, REQUEST_ID_PATTERN,
  type PlannerTransport, type ServiceResponse, type WorkMutationCall, type WorkParams, type WorkRoute, type WorkServiceParams,
} from './transport';
import {
  canonicalFields, canonicalSettings, decodeCurrent, decodeError, decodeHistory, decodeItemBody, decodeReplay, decodeSettingsWrite,
  decodeSnapshot, decodeVersion, decodeWrite, deepFreeze, fieldErrors, intentKey,
} from './wire';

// The Planner live adapter (task.work-live-adapter.001, spec.hq-agent-cli#iface.work-live-transport.001). It
// implements the existing PlannerPort over the typed bridge transport and adds a replay-aware recovery sidecar.
//
// Replay safety: before a write is first sent, its typed intent is frozen into a session ledger with the state
// version observed before the send (the replay baseline, never raised later). A write whose outcome is unknown is never
// re-sent through its ordinary route and never retried automatically: the service's request record can be evicted, and
// an ordinary same-ID send after eviction would apply it a second time. Repeating the same ordinary call sends nothing.
// It is resolved only through the closed replay route, with the recorded intent and baseline: an explicit check
// (lookup), and then an explicit apply (resend), allowed only once after this adapter's own check proved it
// `not_applied`. Without `requests.replay`, a recorded intent or a baseline, nothing is sent and the outcome stays
// indeterminate. The service still rechecks every replay against its own record.
//
// A durable queue keeps an unresolved intent across a restart by exporting it as plain JSON and adopting it into a new
// session. Adoption registers it as unresolved with no Apply authorized and sends nothing, so it is resolved exactly as
// an intent recorded by this session: only through an explicit Check, then an explicit Apply.

/** Unresolved intents the ledger holds. Past it, a new write is refused before it is sent; none is forgotten. */
export const UNRESOLVED_LIMIT = 200;
/**
 * Settled intents kept in full; past it the oldest settled intent is dropped but its request ID stays retired for the
 * session, so a reused ID is still refused rather than sent through the ordinary route.
 */
export const SETTLED_LIMIT = 2_000;

interface LedgerEntry {
  readonly call: WorkMutationCall;
  readonly key: string;
  readonly sentAfterVersion: number;
  state: 'unresolved' | 'settled';
  /**
   * Set only by this adapter's own Check answering `not_applied` for an unresolved intent; it authorizes exactly one
   * explicit Apply. Any later Check clears it before sending, and an Apply consumes it before sending, so an
   * uncertain Apply or a failed or indeterminate Check needs a new `not_applied` Check first.
   */
  applyAuthorized: boolean;
}

/** A read-only view of recorded intents, for tests and diagnostics; deliberately not part of the port. */
export interface LedgerView {
  unresolved(): string[];
  intent(requestId: string): { call: WorkMutationCall; sentAfterVersion: number; state: 'unresolved' | 'settled' } | null;
}

export interface PlannerLive {
  port: PlannerPort;
  recovery: PlannerRecovery;
  ledger: LedgerView;
  item(id: string): Promise<Item>;
  /** One explicit connection check over this adapter's transport. It reads only `GET /api/version`; deliberately not part of the port. */
  health(): Promise<PlannerHealth>;
}

type WriteOutput = WriteResult | SettingsWriteResult;

function fail(error: PlannerRecoveryError): never {
  throw new PlannerPortError(error);
}

const invalid = (field: string, message: string): PlannerError => ({ kind: 'invalid', errors: [{ field, message }] });
const unavailable = (reason: UnavailableReason): PlannerError => ({ kind: 'unavailable', reason });
const is2xx = (status: number) => status >= 200 && status < 300;

/** Why a received non-2xx answer means the Planner cannot be used: refused (403, 421) or failing (5xx); otherwise null. */
function unusable(status: number): UnavailableReason | null {
  if (status === 403 || status === 421) return 'refused';
  return status >= 500 && status <= 599 ? 'server_error' : null;
}

/** A received non-2xx answer to a write, and whether it provably had no effect. */
function writeFailure(response: { status: number; body: unknown }, requestId: string): { error: PlannerError; noEffect: boolean } {
  const { status } = response;
  const unknown = { error: { kind: 'unknown', requestId } as PlannerError, noEffect: false };
  const err = decodeError(response.body);
  if (status === 404) return { error: { kind: 'not_found' }, noEffect: true };
  if (status === 403 || status === 421) return { error: unavailable('refused'), noEffect: true };
  if (status === 400 || status === 413 || status === 415) {
    const errors = err ? fieldErrors(err.body) : null;
    return { error: { kind: 'invalid', errors: errors ?? [{ field: 'body', message: err?.message ?? `The Planner refused the request (${status}).` }] }, noEffect: true };
  }
  if (status === 409 && err?.error === 'revision_conflict') {
    const current = decodeCurrent(err.body);
    return current ? { error: { kind: 'revision_conflict', current }, noEffect: true } : unknown;
  }
  if (status === 409 && err?.error === 'order_conflict') return { error: { kind: 'order_conflict' }, noEffect: true };
  if (status === 422 && err?.error === 'request_id_reused') return { error: { kind: 'request_id_reused' }, noEffect: true };
  if (status === 422 && err) {
    const errors = fieldErrors(err.body);
    if (errors) return { error: { kind: 'invalid', errors }, noEffect: true };
  }
  // A redirect, a 5xx, an unrecognised status or a malformed body: the write may have been applied.
  return unknown;
}

export function createPlannerLive(transport: PlannerTransport): PlannerLive {
  const ledger = new Map<string, LedgerEntry>();
  const settledOrder: string[] = [];
  /** Request IDs whose settled intent was dropped. IDs only; it grows with the session's writes. */
  const retired = new Set<string>();
  let observedVersion: number | null = null;
  let observedFeatures: string[] | null = null;

  async function call<R extends WorkRoute>(route: R, params: WorkParams[R]): Promise<ServiceResponse> {
    try {
      const response = await transport.call(route, params);
      return isServiceResponse(response) ? response : { ok: false, kind: 'unknown' };
    } catch {
      return { ok: false, kind: 'unknown' };
    }
  }

  function observe(stateVersion: number, features?: string[]) {
    observedVersion = Math.max(observedVersion ?? stateVersion, stateVersion);
    if (features) observedFeatures = [...features];
  }

  /**
   * A read: any failure to get a well-formed 2xx is `unavailable` with its reason, except a Planner `not_found` 404
   * for an item or history read. No answer is `unreachable`; 403 and 421 are `refused`; 5xx is `server_error`; any
   * other status (including a board/version 404 or a foreign 404 body) or a malformed body is `incompatible`.
   */
  async function read<R extends WorkRoute, T>(route: R, params: WorkParams[R], decode: (body: unknown) => T | null): Promise<T> {
    const response = await call(route, params);
    if (!response.ok) return fail(unavailable('unreachable'));
    if (response.status === 404 && (route === 'item' || route === 'history') && decodeError(response.body)?.error === 'not_found') {
      return fail({ kind: 'not_found' });
    }
    if (!is2xx(response.status)) return fail(unavailable(unusable(response.status) ?? 'incompatible'));
    const value = decode(response.body);
    return value === null ? fail(unavailable('incompatible')) : value;
  }

  async function readSnapshot(): Promise<Snapshot> {
    const snapshot = await read('state', {}, decodeSnapshot);
    observe(snapshot.stateVersion, snapshot.features);
    return snapshot;
  }

  async function readItem(id: string): Promise<Item> {
    if (!ENTITY_ID_PATTERN.test(id)) return fail({ kind: 'not_found' });
    const item = await read('item', { id }, decodeItemBody);
    if (item.id !== id) return fail(unavailable('incompatible'));
    return item;
  }

  async function readVersion(): Promise<number> {
    const version = await read('version', {}, decodeVersion);
    observe(version.stateVersion, version.features);
    return version.stateVersion;
  }

  function settle(entry: LedgerEntry) {
    if (entry.state === 'settled') return;
    entry.state = 'settled';
    settledOrder.push(entry.call.params.requestId);
    while (settledOrder.length > SETTLED_LIMIT) {
      const oldest = settledOrder.shift()!;
      ledger.delete(oldest);
      retired.add(oldest);
    }
  }

  function forget(requestId: string) {
    ledger.delete(requestId);
  }

  /**
   * Decodes a 2xx write body into the port's result. `changed` holds full items.
   * For a fresh write, read the board back after a move (which can renumber even on a no-op) or when the service
   * reports `positions_rebalanced: true`. A failed or older read-back leaves the write confirmed and marks it `stale`.
   */
  async function result(entry: LedgerEntry, body: unknown, replayed: boolean): Promise<WriteOutput | null> {
    if (entry.call.route === 'settings') {
      const settings = decodeSettingsWrite(body);
      if (settings) observe(settings.stateVersion);
      return settings;
    }
    const decoded = decodeWrite(body);
    if (!decoded) return null;
    observe(decoded.stateVersion);
    const { item, stateVersion, positionsRebalanced } = decoded;
    const changed = entry.call.route === 'create' || (decoded.changedFields?.length ?? 0) > 0 ? [item] : [];
    if (replayed || (entry.call.route !== 'move' && !positionsRebalanced)) return { item, changed, stateVersion, replayed };
    try {
      const snapshot = await readSnapshot();
      if (snapshot.stateVersion < stateVersion) throw new Error('read-back older than the write');
      const neighbours = snapshot.items.filter((other) => other.status === item.status && other.id !== item.id);
      return { item, changed: [item, ...neighbours], stateVersion, replayed };
    } catch {
      return { item, changed: [item], stateVersion, replayed, stale: true };
    }
  }

  async function replay(mode: 'lookup' | 'resend', requestId: string): Promise<CheckResult | ApplyResult> {
    const entry = ledger.get(requestId);
    if (!entry) return fail({ kind: 'replay_indeterminate', requestId, reason: 'no_intent' });
    if (!(observedFeatures ?? []).includes(REPLAY_FEATURE)) return fail({ kind: 'replay_indeterminate', requestId, reason: 'unsupported' });
    if (mode === 'resend') {
      // Only the adapter's own prior `not_applied` Check of this unresolved intent allows a resend; otherwise the
      // outcome stays unknown and nothing is sent.
      if (entry.state !== 'unresolved' || !entry.applyAuthorized) return fail({ kind: 'unknown', requestId });
    }
    entry.applyAuthorized = false;
    // A lookup that gets no usable answer is unavailable; a resend that does not is unknown, as it may have landed.
    const unknown: PlannerRecoveryError = { kind: 'unknown', requestId };
    const lost = (reason: UnavailableReason): PlannerRecoveryError => mode === 'lookup' ? unavailable(reason) : unknown;
    const response = await call('replay', { mode, requestId, original: entry.call, sentAfterVersion: entry.sentAfterVersion });
    if (!response.ok) return fail(response.kind === 'unavailable' ? unavailable('unreachable') : lost('unreachable'));
    if (is2xx(response.status)) {
      const decoded = decodeReplay(response.body);
      if (!decoded) return fail(lost('incompatible'));
      if (decoded.outcome === 'not_applied') {
        if (mode !== 'lookup') return fail(unknown);
        entry.applyAuthorized = entry.state === 'unresolved';
        return { outcome: 'not_applied' };
      }
      // A lookup never applies; an `applied_now` answer to one is a defect whose effect is unknown.
      if (decoded.outcome === 'applied_now' && mode === 'lookup') return fail({ kind: 'unknown', requestId });
      const output = await result(entry, decoded.response, decoded.outcome === 'replayed');
      if (!output) return fail({ kind: 'unknown', requestId });
      settle(entry);
      return { outcome: decoded.outcome, result: output };
    }
    const err = decodeError(response.body);
    if (response.status === 409 && err?.error === 'replay_indeterminate') {
      return fail({ kind: 'replay_indeterminate', requestId, reason: err.body.sent_after_version == null ? 'no_baseline' : 'evicted' });
    }
    if (response.status === 422 && err?.error === 'request_id_reused') return fail({ kind: 'request_id_reused' });
    // A baseline newer than the store: nothing can be proved about the write at this address. The entry stays held.
    if (response.status === 400 && await baselineAhead(entry)) return fail({ kind: 'replay_indeterminate', requestId, reason: 'store_changed' });
    // A lookup is unavailable only when the Planner cannot be used; any other refusal leaves the write unknown.
    if (mode === 'lookup') {
      const reason = unusable(response.status);
      return fail(reason ? unavailable(reason) : unknown);
    }
    // A resend that the service refused rolled back: the original never landed and still has not.
    const { error, noEffect } = writeFailure(response, requestId);
    if (noEffect && error.kind !== 'unavailable') forget(requestId);
    return fail(error);
  }

  /**
   * Whether the store's version is now below the entry's recorded baseline. The service answers 400 to a replay whose
   * `sent_after_version` is above its own version, as after a store swap or restore. One read of `GET /api/version`
   * decides, so any other 400 keeps its ordinary mapping. It never writes and observes nothing.
   */
  async function baselineAhead(entry: LedgerEntry): Promise<boolean> {
    const response = await call('version', {});
    if (!response.ok || !is2xx(response.status)) return false;
    const version = decodeVersion(response.body);
    return version !== null && version.stateVersion < entry.sentAfterVersion;
  }

  /** A settled intent asked again: a read-only lookup of its recorded response. Never a resend. */
  async function settledAnswer(requestId: string): Promise<ApplyResult> {
    const answer = await replay('lookup', requestId);
    return answer.outcome === 'replayed' ? answer : fail({ kind: 'unknown', requestId });
  }

  async function write(call0: WorkMutationCall): Promise<WriteOutput> {
    const { requestId } = call0.params;
    if (!REQUEST_ID_PATTERN.test(requestId)) return fail(invalid('requestId', 'Malformed X-Request-Id.'));
    if ('id' in call0.params && !ENTITY_ID_PATTERN.test(call0.params.id)) return fail(invalid('id', 'Malformed item id.'));
    const key = intentKey(call0);
    // Sent before, but its intent is no longer held: it cannot be compared or replayed, and is never re-sent.
    if (retired.has(requestId)) return fail({ kind: 'replay_indeterminate', requestId, reason: 'no_intent' });
    const existing = ledger.get(requestId);
    if (existing) {
      if (existing.key !== key) return fail({ kind: 'request_id_reused' });
      // The same intent again is never an ordinary resubmit, and never sends a mutation: an unresolved one stays
      // unknown until an explicit Check, and a settled one is answered by a read-only lookup.
      if (existing.state === 'unresolved') return fail({ kind: 'unknown', requestId });
      return (await settledAnswer(requestId)).result;
    }
    if ([...ledger.values()].filter((e) => e.state === 'unresolved').length >= UNRESOLVED_LIMIT) {
      return fail(invalid('body', 'Too many unconfirmed changes are waiting. Check or stop tracking some before saving more.'));
    }
    const sentAfterVersion = observedVersion ?? await readVersion();
    const entry: LedgerEntry = { call: deepFreeze(clonePlain(call0)), key, sentAfterVersion, state: 'unresolved', applyAuthorized: false };
    ledger.set(requestId, entry);
    const response = await call(entry.call.route, entry.call.params as never);
    if (!response.ok) {
      if (response.kind === 'unavailable') {
        forget(requestId);
        return fail(unavailable('unreachable'));
      }
      return fail({ kind: 'unknown', requestId });
    }
    if (is2xx(response.status)) {
      const output = await result(entry, response.body, response.replayed);
      if (!output) return fail({ kind: 'unknown', requestId });
      settle(entry);
      return output;
    }
    const { error, noEffect } = writeFailure(response, requestId);
    // The service records nothing for a refused request, so its ID is free again.
    if (noEffect) forget(requestId);
    return fail(error);
  }

  // Domain typing and validation end here: the bridge carries plain records, as the shared boundary defines them.
  const fields = (value: object): Readonly<Record<string, unknown>> => {
    const checked = canonicalFields(value as never, observedFeatures ?? []);
    return checked.ok ? checked.value as Readonly<Record<string, unknown>> : fail(checked.error);
  };
  /** The anchor as the flat move fields: exactly one of `after_id`, `before_id` or `place`. */
  const anchorOf = (anchor: Anchor): Pick<WorkServiceParams['move'], 'after_id' | 'before_id' | 'place'> => {
    const a = anchor as { after_id?: string; before_id?: string; place?: 'top' | 'bottom' };
    // The service refuses both neighbours at once; dropping one here would apply a move it never accepts.
    if (a.after_id != null && a.before_id != null) return fail({ kind: 'invalid', errors: [{ field: 'body', message: 'Give either after_id or before_id, not both.' }] });
    if (a.after_id !== undefined) return { after_id: a.after_id };
    if (a.before_id !== undefined) return { before_id: a.before_id };
    return a.place !== undefined ? { place: a.place } : {};
  };

  const port: PlannerPort = {
    snapshot: readSnapshot,
    version: readVersion,
    async history(id): Promise<HistoryEntry[]> {
      if (!ENTITY_ID_PATTERN.test(id)) return fail({ kind: 'not_found' });
      return read('history', { id }, decodeHistory);
    },
    async create(input, requestId) {
      return await write({ route: 'create', params: { requestId, fields: fields(input) } }) as WriteResult;
    },
    async patch(id, revision, patch, requestId) {
      return await write({ route: 'patch', params: { id, requestId, revision, patch: fields(patch) } }) as WriteResult;
    },
    async move(id, revision, status, anchor, requestId) {
      return await write({ route: 'move', params: { id, requestId, revision, status, ...anchorOf(anchor) } }) as WriteResult;
    },
    async setArchived(id, revision, archived, requestId) {
      return await write({ route: archived ? 'archive' : 'restore', params: { id, requestId, revision } }) as WriteResult;
    },
    async markReviewed(id, revision, requestId) {
      return await write({ route: 'reviewed', params: { id, requestId, revision } }) as WriteResult;
    },
    async updateSettings(settings, requestId) {
      return await write({ route: 'settings', params: { requestId, settings: canonicalSettings(settings) as Readonly<Record<string, unknown>> } }) as SettingsWriteResult;
    },
  };

  const recovery: PlannerRecovery = {
    check: (requestId) => replay('lookup', requestId) as Promise<CheckResult>,
    // A settled intent is answered read-only; an unresolved one resends only with this adapter's own `not_applied` Check.
    apply: (requestId) => (ledger.get(requestId)?.state === 'settled' ? settledAnswer(requestId) : replay('resend', requestId) as Promise<ApplyResult>),
    release(requestId) {
      const entry = ledger.get(requestId);
      if (entry) settle(entry);
    },
    /** An unresolved intent as plain JSON, a copy the caller may keep; null when unknown, settled or retired. */
    exportIntent(requestId): RecoveryIntent | null {
      const entry = ledger.get(requestId);
      if (!entry || entry.state !== 'unresolved') return null;
      return { v: 1, requestId: entry.call.params.requestId, sentAfterVersion: entry.sentAfterVersion, call: JSON.parse(JSON.stringify(entry.call)) };
    },
    /**
     * Registers an exported intent as unresolved, with no Apply authorized, and sends nothing; it never moves the
     * observed version, so later first sends keep their own baseline. The same unresolved intent again is a no-op that
     * returns true. False for an invalid value, an ID held by a different intent or a settled or retired one, and at
     * `UNRESOLVED_LIMIT`.
     */
    adoptIntent(value): boolean {
      const intent = parseIntent(value);
      if (!intent || retired.has(intent.requestId)) return false;
      const existing = ledger.get(intent.requestId);
      if (existing) return existing.state === 'unresolved' && existing.key === intent.key && existing.sentAfterVersion === intent.sentAfterVersion;
      if ([...ledger.values()].filter((e) => e.state === 'unresolved').length >= UNRESOLVED_LIMIT) return false;
      ledger.set(intent.requestId, { call: deepFreeze(intent.call), key: intent.key, sentAfterVersion: intent.sentAfterVersion, state: 'unresolved', applyAuthorized: false });
      return true;
    },
  };

  const view: LedgerView = {
    unresolved: () => [...ledger.values()].filter((e) => e.state === 'unresolved').map((e) => e.call.params.requestId),
    intent(requestId) {
      const entry = ledger.get(requestId);
      return entry ? { call: entry.call, sentAfterVersion: entry.sentAfterVersion, state: entry.state } : null;
    },
  };

  return { port, recovery, ledger: view, item: readItem, health: () => probePlanner(transport) };
}

/** The live PlannerPort alone. Prefer `createPlannerLive`, whose recovery resolves unknown writes safely. */
export function createPlannerLivePort(transport: PlannerTransport): PlannerPort {
  return createPlannerLive(transport).port;
}

/** Alias kept for the spec's earlier name. */
export const createLivePlanner = createPlannerLive;
