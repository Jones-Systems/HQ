// Deterministic support for the CLI property suites: a seeded generator
// (mulberry32, the same one the Planner property suites use), an
// operation-class coverage tally and the fixed seed list. Nothing here is random
// at run time: every sequence is a pure function of its seed, so a failure names
// the seed and step that reproduce it.
//
// HQ_CLI_PROPERTY_SEEDS (comma-separated non-negative integers) adds exploratory
// seeds for a local run only; the fixed list is what CI runs.
export const PROPERTY_SEEDS = [1, 7, 42, 1337, 20261211];
export function seedsUnderTest() {
  const extra = (process.env.HQ_CLI_PROPERTY_SEEDS ?? '').split(',').map(part => part.trim()).filter(part => /^\d+$/.test(part)).map(Number);
  return [...PROPERTY_SEEDS, ...extra];
}
export class Rng {
  #a;
  constructor(seed) { this.#a = seed >>> 0; }
  /** A float in [0, 1). */
  next() {
    this.#a = (this.#a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(this.#a ^ (this.#a >>> 15), this.#a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  /** An integer in [0, n). */
  int(n) { return Math.floor(this.next() * n); }
  /** An integer in [low, high]. */
  between(low, high) { return low + this.int(high - low + 1); }
  chance(p) { return this.next() < p; }
  pick(options) { if (!options.length) throw new RangeError('pick from an empty sequence'); return options[this.int(options.length)]; }
  /** A key chosen in proportion to its weight. */
  weighted(weights) {
    const entries = Object.entries(weights);
    let roll = this.next() * entries.reduce((sum, [, weight]) => sum + weight, 0);
    for (const [key, weight] of entries) { roll -= weight; if (roll < 0) return key; }
    return entries.at(-1)[0];
  }
  shuffled(options) {
    const out = [...options];
    for (let i = out.length - 1; i > 0; i--) { const j = this.int(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  }
  sample(options, count) { return this.shuffled(options).slice(0, count); }
}
/** Counts how often each operation class and outcome path ran, across seeds. */
export class Coverage {
  counts = {};
  hit(key) { this.counts[key] = (this.counts[key] ?? 0) + 1; }
  missing(required) { return required.filter(key => !this.counts[key]); }
}
/** Failure prefix naming the seed, the step and the most recent operations. */
export const context = (seed, step, trace) => `seed ${seed}, step ${step}\nlast operations:\n  ${trace.slice(-12).join('\n  ')}\n`;
