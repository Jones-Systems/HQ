// Deterministic support for the Work store property suites: a small seeded PRNG (mulberry32), an operation-class
// coverage tally, and the fixed seed list. Nothing here is random at run time: every sequence is a pure function of
// its seed, so a failure names the seed and step that reproduce it.

/**
 * The fixed seeds. The last four are kept because, before the fix, they reached the stale-snapshot revision regression
 * in the store within 25 steps (store-property-regressions.test.ts names it). `HQ_WORK_PROPERTY_SEEDS`
 * (comma-separated integers) adds exploratory seeds for a local run only.
 */
export const PROPERTY_SEEDS: readonly number[] = [1, 7, 42, 1_337, 20_261_211, 119, 145, 337, 379];

export function seedsUnderTest(): number[] {
  const extra = (process.env.HQ_WORK_PROPERTY_SEEDS ?? '')
    .split(',').map((s) => s.trim()).filter(Boolean).map(Number).filter((n) => Number.isSafeInteger(n));
  return [...PROPERTY_SEEDS, ...extra];
}

export interface Rng {
  /** A float in [0, 1). */
  next(): number;
  /** An integer in [0, n). */
  int(n: number): number;
  chance(p: number): boolean;
  pick<T>(list: readonly T[]): T;
  /** A key chosen in proportion to its weight. */
  weighted<K extends string>(weights: Readonly<Record<K, number>>): K;
}

export function rng(seed: number): Rng {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
  const int = (n: number) => Math.floor(next() * n);
  return {
    next,
    int,
    chance: (p) => next() < p,
    pick: <T>(list: readonly T[]): T => {
      if (!list.length) throw new Error('pick from an empty list');
      return list[int(list.length)]!;
    },
    weighted<K extends string>(weights: Readonly<Record<K, number>>): K {
      const entries = Object.entries(weights) as [K, number][];
      const total = entries.reduce((sum, [, w]) => sum + w, 0);
      let roll = next() * total;
      for (const [key, w] of entries) {
        roll -= w;
        if (roll < 0) return key;
      }
      return entries[entries.length - 1]![0];
    },
  };
}

/** Counts how often each operation class and outcome path ran, across seeds. */
export class Coverage {
  readonly counts = new Map<string, number>();
  hit(key: string): void {
    this.counts.set(key, (this.counts.get(key) ?? 0) + 1);
  }
  missing(required: readonly string[]): string[] {
    return required.filter((key) => !this.counts.get(key));
  }
}

/** Wraps a step so a failure names its seed, step and recent operations. */
export function withContext(seed: number, step: number, trace: readonly string[], error: unknown): Error {
  const message = error instanceof Error ? error.message : String(error);
  const wrapped = new Error(`seed ${seed}, step ${step}\nlast operations:\n  ${trace.slice(-12).join('\n  ')}\n${message}`);
  if (error instanceof Error && error.stack) wrapped.stack = `${wrapped.message}\n${error.stack}`;
  return wrapped;
}

/** Lets every queued promise callback run, then one macrotask turn. */
export const tick = () => new Promise<void>((resolve) => setImmediate(resolve));
