/**
 * Automatic refresh of enrolled project sources, driven from the renderer composition root.
 *
 * It reads `status` and calls the registry's own `refresh` route for sources that are due, one at a time. Those are
 * the routes Settings already uses; it never enrolls, chooses, removes or touches credentials or the network itself.
 * The registry keeps the last snapshot when a refresh fails (state `stale` or `unavailable`), so last-good data and
 * its freshness stay visible. The registry serializes its own calls, so a manual refresh and an automatic one cannot
 * interleave.
 *
 * An unknown outcome (a refresh that threw or answered `unavailable`) is never resent: the cycle ends, the source
 * backs off, and the next cycle begins by reading `status`, which is how the outcome is reconciled.
 *
 * Back-off also ends when `status` shows the source healthy (`ready` or `partial`) with a `lastSuccessAt` at or after
 * the start of its last failed attempt: a manual refresh from Settings, or an unknown refresh that actually landed,
 * then counts as recovery instead of leaving the source skipped and escalating its next failure.
 *
 * Galleries use the same loop with `route: 'check'`. A check asks the gallery whether anything was published, so it can
 * run every minute while HQ is on screen. `paused` stops the timer while HQ is hidden and wake() starts it again at
 * once. An unchanged gallery is not reported as a change: `onConfirmed` tells readers now and then that their copy is
 * still current, before it would look old.
 *
 * Each start() begins a new run. A cycle from an earlier run makes no further request once stopped, and never stands
 * in for the current run's cycle, so a restarted scheduler keeps its own timing.
 */
import type { SourceResult, SourceStatus, SourceTransport } from '@hq/contracts/catalog';

export type SourceKind = SourceStatus['kind'];

export interface SourceAutoRefreshClock {
  now(): number;
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
}

export interface SourceAutoRefreshOptions {
  /** Only `status` and the chosen route are ever called. Missing means no native bridge: nothing is scheduled. */
  readonly sources: Pick<SourceTransport, 'call'> | null | undefined;
  readonly clock?: SourceAutoRefreshClock;
  /** `refresh` reads a source in full. `check` reads it only if its published manifest changed (galleries only). */
  readonly route?: 'refresh' | 'check';
  /** Time between cycles, and the age after which a source is due. Default 15 min, clamped to 5 min – 6 h; a check
   * can run every minute. */
  readonly intervalMs?: number;
  /** Delay before the first cycle. Default 60 s. */
  readonly initialDelayMs?: number;
  /** Enrolled kinds to refresh. Default: all three. */
  readonly kinds?: readonly SourceKind[];
  /** True while nothing should run, for example while the window is hidden. Call wake() when that ends. */
  readonly paused?: () => boolean;
  /** Called once after a cycle that attempted a refresh, or whose checks changed what a source shows. */
  readonly onChanged?: () => void;
  /** Called after a check that found nothing new, at most every `SOURCE_CHECK.noticeMs`. */
  readonly onConfirmed?: () => void;
}

export interface SourceAutoRefresh {
  start(): void;
  stop(): void;
  /** Runs one cycle now. While a cycle of the current run is already running it returns that cycle and starts no second one. */
  cycle(): Promise<void>;
  /** Runs a cycle now instead of waiting for the timer. Sources that are not due yet are still left alone. */
  wake(): void;
  readonly running: boolean;
}

export const SOURCE_AUTO_REFRESH = {
  intervalMs: 15 * 60_000, minIntervalMs: 5 * 60_000, maxIntervalMs: 6 * 60 * 60_000, initialDelayMs: 60_000, maxBackoffCycles: 8,
} as const;

/** An unchanged gallery costs one empty reply per interval. Readers show a copy as old after 15 minutes. */
export const SOURCE_CHECK = { intervalMs: 60_000, initialDelayMs: 5_000, noticeMs: 10 * 60_000 } as const;

const ALL_KINDS: readonly SourceKind[] = ['local', 'gallery', 'jones'];
const systemClock: SourceAutoRefreshClock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => globalThis.setTimeout(callback, ms),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof globalThis.setTimeout>),
};

/** Cycles to skip after the nth consecutive failure: 1, 2, 4, then 8 (the cap). */
const skipAfter = (failures: number) => Math.min(SOURCE_AUTO_REFRESH.maxBackoffCycles, 2 ** (failures - 1));

/** `attemptedAt` is the clock time when the most recent failed attempt began. */
interface Tracking { failures: number; skip: number; attemptedAt: number }

export function createSourceAutoRefresh(options: SourceAutoRefreshOptions): SourceAutoRefresh {
  const clock = options.clock ?? systemClock;
  const requested = options.intervalMs;
  const route = options.route ?? 'refresh', checking = route === 'check';
  const intervalMs = Math.min(SOURCE_AUTO_REFRESH.maxIntervalMs, Math.max(checking ? SOURCE_CHECK.intervalMs : SOURCE_AUTO_REFRESH.minIntervalMs,
    typeof requested === 'number' && Number.isFinite(requested) ? requested : checking ? SOURCE_CHECK.intervalMs : SOURCE_AUTO_REFRESH.intervalMs));
  // Half an interval keeps a check from being skipped when a timer fires a moment early, or repeated on every focus.
  const dueAfterMs = checking ? intervalMs / 2 : intervalMs;
  const initialDelay = typeof options.initialDelayMs === 'number' && Number.isFinite(options.initialDelayMs) && options.initialDelayMs >= 0
    ? options.initialDelayMs : checking ? SOURCE_CHECK.initialDelayMs : SOURCE_AUTO_REFRESH.initialDelayMs;
  const kinds = new Set(options.kinds ?? ALL_KINDS);
  const tracking = new Map<string, Tracking>();

  let started = false;
  let timer: unknown = null;
  // The current run's cycle; a cycle from an older epoch is never reused.
  let inFlight: { epoch: number; run: Promise<void> } | null = null;
  // Changes on stop(); a cycle that began under an older epoch makes no further request.
  let epoch = 0;
  let statusFailures = 0;
  let noticedAt = clock.now();

  const clearTimer = () => { if (timer !== null) { clock.clearTimeout(timer); timer = null; } };
  const schedule = (delay: number) => {
    clearTimer();
    if (!started || options.paused?.()) return;
    timer = clock.setTimeout(() => { timer = null; if (!options.paused?.()) run(false); }, delay);
  };
  /** One cycle, then the timer again. */
  const run = (waking: boolean) => {
    const mine = epoch;
    void runCycle(waking).finally(() => { if (started && mine === epoch && timer === null) schedule(nextDelay()); });
  };
  /** After a failed `status` the loop backs off too: one interval plus 1, 2, 4, then 8 skipped cycles. */
  const nextDelay = () => statusFailures === 0 ? intervalMs : intervalMs * (1 + skipAfter(statusFailures));

  const failed = (id: string, attemptedAt: number) => {
    const entry = tracking.get(id) ?? { failures: 0, skip: 0, attemptedAt };
    entry.failures += 1;
    entry.skip = skipAfter(entry.failures);
    entry.attemptedAt = attemptedAt;
    tracking.set(id, entry);
  };

  /** A healthy row whose last success is no older than the failed attempt shows the source recovered elsewhere. */
  const recoveredSince = (row: SourceStatus, entry: Tracking) => {
    if ((row.state !== 'ready' && row.state !== 'partial') || row.lastSuccessAt === null) return false;
    const at = Date.parse(row.lastSuccessAt);
    return Number.isFinite(at) && at >= entry.attemptedAt;
  };

  const isDue = (row: SourceStatus, now: number) => {
    if (row.lastSuccessAt === null) return true;
    const at = Date.parse(row.lastSuccessAt);
    return !Number.isFinite(at) || now - at >= dueAfterMs;
  };

  /** What a reader shows about a source, apart from when it was last confirmed. */
  const shown = (row: SourceStatus) => JSON.stringify([row.state, row.generation, row.publishedAt]);

  async function cycleOnce(mine: number, waking: boolean): Promise<void> {
    const sources = options.sources;
    if (!sources) return;
    let rows: readonly SourceStatus[];
    try {
      const status = await sources.call('status', {});
      if (!status.ok || !Array.isArray(status.value)) throw new Error('status unavailable');
      rows = status.value;
    } catch {
      if (mine === epoch) statusFailures += 1;
      return;
    }
    if (mine !== epoch) return;
    statusFailures = 0;
    const present = new Set(rows.map((row) => row.sourceId));
    for (const id of [...tracking.keys()]) if (!present.has(id)) tracking.delete(id);
    const now = clock.now();
    const due: SourceStatus[] = [];
    for (const row of [...rows].sort((a, b) => a.sourceId < b.sourceId ? -1 : a.sourceId > b.sourceId ? 1 : 0)) {
      if (!kinds.has(row.kind)) continue;
      let entry = tracking.get(row.sourceId);
      if (entry && recoveredSince(row, entry)) { tracking.delete(row.sourceId); entry = undefined; }
      // Coming back to HQ is a good moment to try an unreachable source again, whatever its back-off.
      if (entry && entry.skip > 0 && !(waking && now - entry.attemptedAt >= dueAfterMs)) { entry.skip -= 1; continue; }
      if (isDue(row, now)) due.push(row);
    }
    let attempts = 0, unchanged = 0, confirmed = false;
    try {
      for (const row of due) {
        if (mine !== epoch) return;
        attempts += 1;
        const attemptedAt = clock.now();
        let result: SourceResult<readonly SourceStatus[]>;
        try {
          result = await sources.call(route, { sourceId: row.sourceId });
        } catch {
          // Unknown effect: back the source off, end the cycle and never resend. The next cycle reads `status`.
          failed(row.sourceId, attemptedAt);
          return;
        }
        if (!result.ok) {
          if (result.kind === 'stale') { tracking.delete(row.sourceId); continue; }   // the source no longer exists
          failed(row.sourceId, attemptedAt);
          if (result.kind === 'unavailable') return;                                   // outcome unknown
          continue;                                                                    // 'invalid': refused, nothing happened
        }
        const after = result.value.find((item) => item.sourceId === row.sourceId);
        if (!after) { tracking.delete(row.sourceId); continue; }                       // removed meanwhile
        const healthy = after.state === 'ready' || after.state === 'partial';
        if (healthy) tracking.delete(row.sourceId);
        else failed(row.sourceId, attemptedAt);                                        // the registry kept the last snapshot
        // Only a check can leave a source as it was. A refresh always stores a new snapshot or a failed attempt.
        if (checking && shown(after) === shown(row)) { unchanged += 1; confirmed ||= healthy; }
      }
    } finally {
      const changed = attempts > unchanged;
      if (mine === epoch && (changed || (confirmed && clock.now() - noticedAt >= SOURCE_CHECK.noticeMs))) {
        noticedAt = clock.now();
        if (changed) options.onChanged?.(); else options.onConfirmed?.();
      }
    }
  }

  function runCycle(waking = false): Promise<void> {
    if (inFlight && inFlight.epoch === epoch) return inFlight.run;
    const mine = epoch;
    const current = {
      epoch: mine,
      run: cycleOnce(mine, waking).catch(() => { /* a cycle never rejects into the timer */ }).finally(() => { if (inFlight === current) inFlight = null; }),
    };
    inFlight = current;
    return current.run;
  }

  return {
    start() {
      if (started || !options.sources) return;
      started = true;
      schedule(initialDelay);
    },
    stop() {
      started = false;
      epoch += 1;
      clearTimer();
    },
    cycle: () => runCycle(),
    wake() {
      if (!started || options.paused?.()) return;
      clearTimer();
      run(true);
    },
    get running() { return started || inFlight !== null; },
  };
}
