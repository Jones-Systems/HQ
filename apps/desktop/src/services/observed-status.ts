import { useSyncExternalStore } from 'react';
import { toast as appToast, type StatusTone, type ToastApi } from '@hq/ui';
import type { ServiceDomain, SocialServiceTransport, WorkServiceTransport } from '@hq/contracts/services';
import { isServiceResponse } from '../../../../modules/work/live';
import { NOT_CHECKED, levelOfStatus, wikiStatus, type DataSource, type SourceLevel, type SourceStatus } from './data-source-status';

/**
 * What real traffic last showed, per data source. Configuration alone ("Set up · not checked") says nothing about
 * whether a service answers; this records what actually happened: answers to live calls, explicit checks, and the
 * Wiki index states the native host reported. Nothing here sends a request or polls.
 */
export type Reachability = 'reachable' | 'unreachable';
export interface Observation {
  readonly state: Reachability;
  readonly status?: SourceStatus;
  /** Epoch ms of the latest call that reported this state (refreshed at most once a minute). */
  readonly at: number;
  /**
   * Epoch ms of a later request that got no clear answer (it may or may not have been delivered). It proves nothing
   * about reachability, but it means the answer at `at` is no longer the latest word, so surfaces stop calling it current.
   */
  readonly doubtAt?: number;
}

/** A reachable answer older than this is shown as the last one seen, not as the current state. */
export const OBSERVATION_STALE_MS = 5 * 60_000;
export interface WikiObservation {
  /** Per-namespace index states from the native host; `undefined` when the status call failed. */
  readonly states: readonly string[] | undefined;
  readonly at: number;
}
export type ObservedSnapshot = Readonly<Record<ServiceDomain, Observation | null> & { wiki: WikiObservation | null }>;
export type Outcome = Reachability | 'unknown';

/**
 * `ok: true` means only that an HTTP response arrived (any status), so the service answered. `unavailable` means no
 * request was sent or no connection was made. `unknown` (a request may have been delivered) and any malformed answer
 * prove nothing either way: they never change reachability. After an answer they do mark it doubted (`doubtAt`), so
 * surfaces stop calling it current and read "Last reachable" until a clear answer arrives.
 */
export function outcomeOf(answer: unknown): Outcome {
  if (!isServiceResponse(answer)) return 'unknown';
  if (answer.ok) return 'reachable';
  return answer.kind === 'unavailable' ? 'unreachable' : 'unknown';
}

const pad = (value: number) => String(value).padStart(2, '0');
/** Local 24-hour `HH:MM`. */
export function formatClock(at: number): string {
  const date = new Date(at);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
/** `HH:MM`, with the day in front when that is not today: HQ can stay open for days, and an old time must not read as today's. */
function formatSeen(at: number, now: number): string {
  const day = new Date(at);
  return day.toDateString() === new Date(now).toDateString() ? formatClock(at) : `${day.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${formatClock(at)}`;
}
export interface ObservedWording { readonly tone: StatusTone; readonly label: string; readonly detail: string }
/** The wording for one service observation. `describe` is what surfaces read; this is its observed half. */
export function describeObservation(observation: Observation, now: number = observation.at): ObservedWording {
  const time = formatSeen(observation.at, now);
  return observation.state === 'reachable'
    ? { tone: 'success', label: 'Reachable', detail: `observed ${time}` }
    : { tone: 'warning', label: 'Unreachable', detail: `last tried ${time}` };
}

/** One data source's status as every surface shows it: `text` is `label` and `detail` joined by " · ". */
export interface SourceWording extends SourceStatus {
  readonly indicator: StatusTone; readonly label: string; readonly detail: string;
  /** How much the state needs attention; every surface draws its shape from this (`LEVEL_TONE`). */
  readonly level: SourceLevel;
  /** True when the words describe an old answer ("Last reachable"), so a check would tell the user more. */
  readonly stale?: boolean;
}
export interface DescribeInput {
  /** What configuration says (or a check in progress), from `serviceStatus`, `CHECKING` or the Wiki placeholder. */
  readonly config: SourceStatus;
  /** What the observed-status store holds for this source. */
  readonly observed: Observation | WikiObservation | null;
  /** The time the words are for, so an old answer ages the same way on every surface. Defaults to the clock now. */
  readonly now?: number;
}
export const LAST_REACHABLE = 'Last reachable';
const isWikiObservation = (value: Observation | WikiObservation): value is WikiObservation => 'states' in value;
function wording(status: SourceStatus, indicator: StatusTone, label?: string, detail?: string): SourceWording {
  const [first = status.text, ...rest] = status.text.split(' · ');
  return { ...status, indicator, label: label ?? first, detail: detail ?? rest.join(' · '), level: levelOfStatus(status) };
}
/**
 * The one status description for a data source. The domain strip, the top-bar Sources summary and popover, and
 * Settings all read it, so they never disagree. A service's observation counts only while its configuration is a
 * valid saved address (`NOT_CHECKED`); sample data, a rejected or unavailable address, and a check in progress say
 * only what configuration says. The Wiki's observation is its index state.
 */
export function describe(source: DataSource, { config, observed, now = Date.now() }: DescribeInput): SourceWording {
  if (source === 'wiki') {
    if (observed && isWikiObservation(observed)) {
      const status = wikiStatus(observed.states);
      return wording(status, status.indicator ?? 'neutral');
    }
    return wording(config, config.indicator ?? 'neutral');
  }
  if (config.text === NOT_CHECKED.text && observed && !isWikiObservation(observed)) {
    // A reachable answer that is old, or followed by a request with no clear answer, is history, not the current state.
    // `doubtAt` is dropped whenever a clear answer is recorded, so its presence means a request after the last answer was unclear.
    const doubted = observed.doubtAt !== undefined;
    if (observed.state === 'reachable' && (now - observed.at >= OBSERVATION_STALE_MS || doubted)) {
      const detail = `${formatSeen(observed.at, now)} · ${doubted ? 'a later request got no clear answer' : 'not rechecked since'}`;
      return { text: `${LAST_REACHABLE} · ${detail}`, tone: 'neutral', indicator: 'unknown', label: LAST_REACHABLE, detail, stale: true, level: 'stale' };
    }
    const seen = describeObservation(observed, now);
    if (observed.status) {
      const status = observed.status;
      const [label = status.text, ...details] = status.text.split(' · ');
      const detail = [...details, seen.detail].join(' · ');
      return { ...status, text: `${label} · ${detail}`, indicator: status.indicator ?? seen.tone, label, detail, level: levelOfStatus(status) };
    }
    return { text: `${seen.label} · ${seen.detail}`, tone: observed.state === 'reachable' ? 'good' : 'bad', indicator: seen.tone, label: seen.label, detail: seen.detail, level: observed.state === 'reachable' ? 'ready' : 'unreachable' };
  }
  return wording(config, config.indicator ?? 'neutral');
}

const DOMAIN_NAMES: Record<ServiceDomain, string> = { social: 'Social', work: 'Work' };
const toastId = (domain: ServiceDomain) => `hq-service-${domain}`;
const minute = (at: number) => Math.floor(at / 60_000);
const EMPTY: ObservedSnapshot = { social: null, work: null, wiki: null };

export interface ObservedStatusStore {
  subscribe(listener: () => void): () => void;
  getSnapshot(): ObservedSnapshot;
  /** Record the answer to one real call. Never throws: observing must not change a call. */
  recordResponse(domain: ServiceDomain, answer: unknown): void;
  record(domain: ServiceDomain, outcome: Outcome, status?: SourceStatus): void;
  /** Record the Wiki index states the native host reported (`undefined` when its status call failed). No toasts. */
  recordWiki(states: readonly string[] | undefined): void;
  /** Forget every observation without toasts (tests and a fresh renderer). */
  reset(): void;
  /** The time this store stamps observations with; surfaces describe at the same time so ages are measured on one clock. */
  now(): number;
}
export interface ObservedStatusOptions {
  readonly now?: () => number;
  readonly toast?: Pick<ToastApi, 'warning' | 'success'>;
  /**
   * True while the user is looking at the domain's own status line. A change is then already in front of them, so a
   * toast would be a second surface saying the same thing; it is for a change they are not looking at.
   */
  readonly visible?: (domain: ServiceDomain) => boolean;
}

// `now` reads the clock when asked, never a copy taken at load, so a test that moves the clock moves the store with it.
export function createObservedStatusStore({ now = () => Date.now(), toast = appToast, visible = () => false }: ObservedStatusOptions = {}): ObservedStatusStore {
  let snapshot: ObservedSnapshot = EMPTY;
  const listeners = new Set<() => void>();
  const emit = () => { for (const listener of [...listeners]) listener(); };

  function record(domain: ServiceDomain, outcome: Outcome, status?: SourceStatus) {
    const previous = snapshot[domain];
    const at = now();
    if (outcome === 'unknown') {
      // No clear answer proves nothing, so the state stays. It does end any claim that the last answer is current.
      if (!previous || previous.doubtAt !== undefined && minute(previous.doubtAt) === minute(at)) return;
      snapshot = { ...snapshot, [domain]: { ...previous, doubtAt: at } };
      emit();
      return;
    }
    const flipped = previous !== null && previous.state !== outcome;
    // Same state and wording within the displayed minute need no new rendering.
    if (previous && !flipped && previous.doubtAt === undefined && minute(previous.at) === minute(at) && JSON.stringify(previous.status) === JSON.stringify(status)) return;
    snapshot = { ...snapshot, [domain]: { state: outcome, at, ...(status ? { status } : {}) } };
    emit();
    // First observation after load is silent; only a real change between reachable and unreachable is news.
    if (!flipped || visible(domain)) return;
    const name = DOMAIN_NAMES[domain];
    if (outcome === 'unreachable') toast.warning(`${name} service unreachable`, { id: toastId(domain), description: 'The last request could not reach it. What is on screen is kept.' });
    else toast.success(`${name} is reachable again · checked ${formatClock(at)}`, { id: toastId(domain) });
  }

  return {
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: () => snapshot,
    record,
    recordResponse(domain, answer) { try { record(domain, outcomeOf(answer)); } catch { /* observation is best effort */ } },
    recordWiki(states) {
      const previous = snapshot.wiki;
      const copy = states ? [...states] : undefined;
      if (previous && JSON.stringify(previous.states) === JSON.stringify(copy)) return;
      snapshot = { ...snapshot, wiki: { states: copy, at: now() } };
      emit();
    },
    reset() { snapshot = EMPTY; emit(); },
    now,
  };
}

let statusInView: (domain: ServiceDomain) => boolean = () => false;
/** The shell says which domain's status line is on screen, so a change there is not announced a second time as a toast. */
export function registerStatusInView(inView: (domain: ServiceDomain) => boolean): () => void {
  statusInView = inView;
  return () => { if (statusInView === inView) statusInView = () => false; };
}

/** The renderer's store. Live transports, explicit checks and Wiki status reads write to it; surfaces read `describe`. */
export const observedStatus = createObservedStatusStore({ visible: domain => statusInView(domain) });

export function useObservedStatus(domain: ServiceDomain, store: ObservedStatusStore = observedStatus): Observation | null {
  return useSyncExternalStore(store.subscribe, () => store.getSnapshot()[domain], () => null);
}
export function useObservedSnapshot(store: ObservedStatusStore = observedStatus): ObservedSnapshot {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY);
}

/** Same calls, same answers, same errors: the answer is only read on its way past. */
export function observeWork(transport: WorkServiceTransport, store: ObservedStatusStore = observedStatus): WorkServiceTransport {
  return { async call(route, params) { const answer = await transport.call(route, params); store.recordResponse('work', answer); return answer; } };
}
export function observeSocial(transport: SocialServiceTransport, store: ObservedStatusStore = observedStatus): SocialServiceTransport {
  return { async call(route, params) { const answer = await transport.call(route, params); store.recordResponse('social', answer); return answer; } };
}

// ---------------------------------------------------------------------------------------------------------------
// One clock for every status surface, so an answer ages into "Last reachable" at the same moment everywhere.

const CLOCK_TICK_MS = 30_000;
let clockNow = Date.now();
const clockListeners = new Set<() => void>();
let clockTimer: ReturnType<typeof setInterval> | undefined;
/** Re-reads the time now and tells every status surface. Also runs when the window regains focus: a sleeping laptop pauses the timer. */
export function refreshStatusClock(): void {
  clockNow = Date.now();
  for (const notify of [...clockListeners]) notify();
}
const onWake = () => { if (typeof document === 'undefined' || document.visibilityState !== 'hidden') refreshStatusClock(); };
function subscribeClock(listener: () => void): () => void {
  clockListeners.add(listener);
  if (clockListeners.size === 1) {
    clockNow = Date.now();
    clockTimer = setInterval(refreshStatusClock, CLOCK_TICK_MS);
    if (typeof window !== 'undefined') { window.addEventListener('focus', onWake); document.addEventListener('visibilitychange', onWake); }
  }
  return () => {
    clockListeners.delete(listener);
    if (clockListeners.size === 0 && clockTimer !== undefined) {
      clearInterval(clockTimer); clockTimer = undefined;
      if (typeof window !== 'undefined') { window.removeEventListener('focus', onWake); document.removeEventListener('visibilitychange', onWake); }
    }
  };
}
function currentClock(): number {
  // Before anything subscribes the stored time can be hours old; refresh it, but keep it fixed within a tick.
  if (clockListeners.size === 0) { const time = Date.now(); if (time - clockNow >= CLOCK_TICK_MS) clockNow = time; }
  return clockNow;
}
/** The time to describe statuses at: it changes every 30 s, and only while something is showing a status. */
export function useStatusNow(store: Pick<ObservedStatusStore, 'now'> = observedStatus): number {
  // The shared tick makes surfaces re-describe; the store's own clock says what time it is, so a store built with a fixed time stays fixed.
  const tick = useSyncExternalStore(subscribeClock, currentClock, currentClock);
  return store === observedStatus ? tick : store.now();
}
