// Client state. The server is the authority: a change counts as saved only
// after the server confirms it. Drag moves show a visibly *pending* projection
// that is rolled back on rejection; a lost response leaves the change marked
// "unconfirmed" and it is re-sent once reachable through the replay route,
// quoting its request id, exact body bytes and the state version read before
// the first send, so it is never applied twice.

import { api, ApiError, NetworkError, isReplayable } from './api.js';
import { resolveZone, todayISO } from './dates.js';
import { uid } from './dom.js';
import { projectMove } from './ordering.js';

const SYNC_INTERVAL_MS = 20000;
const DRAFT_KEY = 'planning.drafts.v1';

export const state = {
  phase: 'loading', // loading | ready | error
  loadError: null,
  items: [],
  byId: new Map(),
  settings: { default_tz: 'America/New_York', week_start: 'sun', stale_days: 21 },
  version: 0,
  connection: 'online', // online | offline
  inFlight: 0,
  unconfirmed: [],
  pendingIds: new Set(),
  lastSavedAt: null,
  lastError: null,
  loadedAt: null,
  drafts: readDrafts(),
};

/** The owner's display zone for "today" and clock times (settings.default_tz). */
export function displayZone() {
  return resolveZone(state.settings?.default_tz);
}

/** Today's ISO day in the display zone. */
export function displayToday(now = new Date()) {
  return todayISO(now, displayZone());
}

const listeners = new Set();
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
let notifyQueued = false;
export function notify() {
  if (notifyQueued) return;
  notifyQueued = true;
  queueMicrotask(() => {
    notifyQueued = false;
    for (const fn of listeners) fn();
  });
}

export class OfflineError extends Error {
  constructor() {
    super('The planning server is unreachable, so this change was not sent.');
  }
}

function setItems(list) {
  state.items = list;
  state.byId = new Map(list.map((it) => [it.id, it]));
}

function upsert(item) {
  const index = state.items.findIndex((it) => it.id === item.id);
  const next = [...state.items];
  if (index >= 0) next[index] = item;
  else next.push(item);
  setItems(next);
}

function setConnection(value) {
  if (state.connection !== value) {
    state.connection = value;
    notify();
  }
}

// Counts confirmed writes, so a snapshot read across one can be recognised.
let writeSeq = 0;
let loadInFlight = null;
let queuedLoad = null;
// A confirmed version can still be missing changes that require a snapshot.
let refreshPending = false;
let refreshTimer = null;

export function load({ quiet = false } = {}) {
  if (!loadInFlight) {
    loadInFlight = runLoad({ quiet }).finally(() => {
      loadInFlight = null;
    });
    return loadInFlight;
  }

  // Keep snapshot reads in order across workspace switches. Concurrent requests
  // share one follow-up read after the active one settles.
  refreshPending = true;
  if (!queuedLoad) {
    queuedLoad = loadInFlight.then(() => {
      queuedLoad = null;
      if (state.inFlight > 0 || state.unconfirmed.length > 0) {
        scheduleRefresh();
        return undefined;
      }
      return load({ quiet: true });
    });
  }
  return queuedLoad;
}

async function runLoad({ quiet }) {
  if (!quiet && state.phase !== 'ready') {
    state.phase = 'loading';
    notify();
  }
  const seq = writeSeq;
  // This read can satisfy a queued refresh. Keep it pending until a snapshot commits.
  clearTimeout(refreshTimer);
  refreshTimer = null;
  try {
    const snapshot = await api.state();
    if (writeSeq !== seq || state.inFlight > 0 || state.unconfirmed.length > 0) {
      // The snapshot may predate a write confirmed or queued meanwhile.
      if (!state.unconfirmed.length) setConnection('online');
      scheduleRefresh();
      return;
    }
    setItems(snapshot.items);
    if (!queuedLoad) refreshPending = false;
    clearTimeout(refreshTimer);
    refreshTimer = null;
    state.settings = snapshot.settings;
    state.version = snapshot.state_version;
    state.phase = 'ready';
    state.loadError = null;
    state.loadedAt = new Date();
    setConnection('online');
  } catch (err) {
    if (state.phase !== 'ready') {
      state.phase = 'error';
      state.loadError = err.message;
    }
    if (err instanceof NetworkError) setConnection('offline');
  }
  notify();
}

function applyResult(result) {
  writeSeq += 1;
  if (result?.item) upsert(result.item);
  if (result?.settings) state.settings = result.settings;
  // Bulk changes advance the version while the local workspace still needs a snapshot.
  let needsRefresh = (!result?.item && !result?.settings) || Boolean(result?.positions_rebalanced);
  if (typeof result?.state_version === 'number') {
    const expectedOnlyOurs = result.state_version === state.version + 1;
    state.version = Math.max(state.version, result.state_version);
    // Another device changed something in between: pull the full picture.
    if (!expectedOnlyOurs) needsRefresh = true;
  }
  if (needsRefresh) scheduleRefresh();
}

function scheduleRefresh() {
  refreshPending = true;
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    // Unconfirmed changes reload once they are settled (retryUnconfirmed).
    if (state.unconfirmed.length) return;
    if (state.inFlight > 0) scheduleRefresh();
    else load({ quiet: true });
  }, 250);
}

/** First send goes through the normal route; any later one through replay. */
function send(entry, resend) {
  return resend && isReplayable(entry.method, entry.path)
    ? api.resend(entry)
    : api.sendText(entry.method, entry.path, entry.bodyText, entry.requestId);
}

export const INDETERMINATE_MESSAGE = 'The server can no longer tell whether this change was saved. '
  + 'The latest state has been loaded; check it before trying again.';

/**
 * Send one mutation. `project` may apply a pending local projection and must
 * return a function that undoes it. `resend` marks a request id that may have
 * been sent before (with `bodyText` and `sentAfterVersion` from that first
 * send); `onRejected` hears a definite server refusal.
 */
export async function mutate({ method, path, body, label = 'Change', project = null, requestId = uid(),
  onConfirmed = null, onRejected = null, bodyText = JSON.stringify(body || {}),
  sentAfterVersion = state.version, resend = false }) {
  if (state.connection === 'offline') throw new OfflineError();
  const restore = project ? project() : null;
  const entry = { requestId, method, path, bodyText, sentAfterVersion, label, restore, onConfirmed, onRejected };
  state.inFlight += 1;
  notify();
  try {
    const result = await send(entry, resend);
    applyResult(result);
    state.lastSavedAt = new Date();
    state.lastError = null;
    if (restore) restore.settle();
    if (onConfirmed) onConfirmed(result);
    return result;
  } catch (err) {
    if (err instanceof NetworkError) {
      state.unconfirmed.push(entry);
      setConnection('offline');
      throw err;
    }
    if (restore) restore.rollback();
    if (err instanceof ApiError) {
      if (err.code === 'revision_conflict' && err.payload.current) upsert(err.payload.current);
      if (['order_conflict', 'not_found', 'replay_indeterminate'].includes(err.code)) scheduleRefresh();
    }
    if (onRejected) onRejected(err);
    state.lastError = err.message;
    throw err;
  } finally {
    state.inFlight -= 1;
    notify();
  }
}

/**
 * Pending projection for a board move; returns {rollback, settle}. The server
 * places an unanchored move at the bottom, while the pinned `projectMove`
 * defaults to the top, so the bottom is passed explicitly.
 */
export function projectBoardMove(id, status, anchors) {
  const plan = projectMove(state.items, id, status, { ...anchors, place: anchors.place ?? 'bottom' });
  if (!plan) return null;
  const before = new Map();
  const next = state.items.map((it) => {
    const change = plan.get(it.id);
    if (!change) return it;
    before.set(it.id, it);
    return { ...it, status: change.status, position: change.position };
  });
  setItems(next);
  state.pendingIds.add(id);
  notify();
  return {
    rollback() {
      state.pendingIds.delete(id);
      setItems(state.items.map((it) => {
        const original = before.get(it.id);
        if (!original || it.revision !== original.revision) return it;
        return { ...it, status: original.status, position: original.position };
      }));
      scheduleRefresh();
    },
    settle() {
      state.pendingIds.delete(id);
      // Neighbours were renumbered server-side; refresh keeps positions exact.
      scheduleRefresh();
    },
  };
}

/** Pending projection for a field patch (used by calendar/timeline drags). */
export function projectPatch(id, patch) {
  const original = state.byId.get(id);
  if (!original) return null;
  upsert({ ...original, ...patch });
  state.pendingIds.add(id);
  notify();
  return {
    rollback() {
      state.pendingIds.delete(id);
      const current = state.byId.get(id);
      if (current && current.revision === original.revision) upsert(original);
    },
    settle() {
      state.pendingIds.delete(id);
    },
  };
}

let retrying = null;
let retryLoading = false;
let retryAgain = false;

/**
 * Re-send unconfirmed changes in order, through the replay route where the
 * server offers one. Overlapping calls share the replay pass.
 */
export function retryUnconfirmed() {
  if (!retrying) {
    // Publish the shared promise before the drain can clear it on exit.
    retrying = Promise.resolve().then(drainUnconfirmed);
  } else if (retryLoading) {
    // Check for writes queued during the snapshot before fetching the current workspace.
    retryAgain = true;
  }
  return retrying;
}

async function drainUnconfirmed() {
  const failures = [];
  try {
    for (;;) {
      retryAgain = false;
      while (state.unconfirmed.length) {
        const entry = state.unconfirmed[0];
        try {
          const result = await send(entry, true);
          applyResult(result);
          if (entry.restore) entry.restore.settle();
          if (entry.onConfirmed) entry.onConfirmed(result);
          state.lastSavedAt = new Date();
        } catch (err) {
          if (err instanceof NetworkError) {
            setConnection('offline');
            notify();
            return failures;
          }
          if (entry.restore) entry.restore.rollback();
          if (entry.onRejected) entry.onRejected(err);
          const indeterminate = err instanceof ApiError && err.code === 'replay_indeterminate';
          failures.push({ label: entry.label, message: indeterminate ? INDETERMINATE_MESSAGE : err.message, indeterminate });
        }
        const index = state.unconfirmed.indexOf(entry);
        if (index >= 0) state.unconfirmed.splice(index, 1);
      }
      setConnection('online');
      retryLoading = true;
      await load({ quiet: true });
      retryLoading = false;
      if (!retryAgain || state.connection === 'offline') return failures;
    }
  } finally {
    retryLoading = false;
    retrying = null;
  }
}

let onReconnect = () => {};
export function setReconnectHandler(fn) {
  onReconnect = fn;
}

export async function checkServer() {
  try {
    const { state_version: version } = await api.version();
    const wasOffline = state.connection === 'offline';
    if (wasOffline) {
      setConnection('online');
      // Re-send unconfirmed changes and refresh the workspace.
      const failures = await retryUnconfirmed();
      onReconnect(failures);
    } else if ((refreshPending || version !== state.version) && state.inFlight === 0 && state.unconfirmed.length === 0) {
      await load({ quiet: true });
    }
  } catch (err) {
    if (err instanceof NetworkError) setConnection('offline');
  }
}

export function startSync() {
  setInterval(() => {
    if (!document.hidden) checkServer();
  }, SYNC_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkServer();
  });
  window.addEventListener('online', () => checkServer());
  window.addEventListener('offline', () => setConnection('offline'));
}

// ------------------------------------------------------------------ drafts
// Device drafts exist only while the server is unreachable. They are labelled
// as not accepted by the planning store until sent and confirmed.

function readDrafts() {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((d) => d && d.localId && d.fields) : [];
  } catch {
    return [];
  }
}

function writeDrafts() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(state.drafts));
    return true;
  } catch {
    return false;
  }
}

export function addDraft(fields) {
  const draft = { localId: uid(), requestId: uid(), fields, savedAt: new Date().toISOString() };
  state.drafts = [...state.drafts, draft];
  const ok = writeDrafts();
  notify();
  return ok;
}

export function discardDraft(localId) {
  state.drafts = state.drafts.filter((d) => d.localId !== localId);
  writeDrafts();
  notify();
}

function updateDraft(localId, changes) {
  state.drafts = state.drafts.map((d) => (d.localId === localId ? { ...d, ...changes } : d));
  writeDrafts();
}

/**
 * Send a draft. The first send records its bytes and base version on the
 * device, so a send whose answer was lost (even across a reload) is repeated
 * only through the replay route.
 */
export async function sendDraft(draft) {
  if (state.connection === 'offline') throw new OfflineError();
  const current = state.drafts.find((d) => d.localId === draft.localId) || draft;
  const resend = Boolean(current.sent);
  const sent = current.sent || { version: state.version, body: JSON.stringify({ fields: current.fields }) };
  if (!resend) updateDraft(current.localId, { sent });
  return mutate({
    method: 'POST', path: '/api/items', bodyText: sent.body, sentAfterVersion: sent.version, resend,
    label: `Draft “${current.fields.title}”`, requestId: current.requestId,
    onConfirmed: () => discardDraft(current.localId),
    // A refusal means it was not stored. After an indeterminate answer the
    // owner reconciles, so a later send is a new request.
    onRejected: (err) => updateDraft(current.localId, ['replay_indeterminate', 'request_id_reused'].includes(err.code)
      ? { sent: null, requestId: uid() } : { sent: null }),
  });
}

export function getItem(id) {
  return state.byId.get(id) || null;
}

const ITEM_PATH = /^\/api\/items\/([^/]+)/;

export function isPending(id) {
  const segment = encodeURIComponent(id);
  return state.pendingIds.has(id) || state.unconfirmed.some((u) => ITEM_PATH.exec(u.path)?.[1] === segment);
}
