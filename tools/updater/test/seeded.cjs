'use strict';

// Deterministic, dependency-free randomness for the updater's seeded property tests: sfc32 seeded through
// splitmix32 uses only 32-bit integer arithmetic, so a seed replays the same cases on every platform and Node.
function splitmix32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x9e3779b9) >>> 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b) >>> 0;
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35) >>> 0;
    return (z ^ (z >>> 16)) >>> 0;
  };
}

function createRandom(seed) {
  if (!Number.isSafeInteger(seed) || seed < 0 || seed > 0xffffffff) throw new TypeError('A 32-bit unsigned seed is required.');
  const initial = splitmix32(seed);
  let a = initial(), b = initial(), c = initial(), d = initial();
  function uint32() {
    const t = (((a + b) | 0) + d) | 0;
    d = (d + 1) | 0;
    a = b ^ (b >>> 9);
    b = (c + (c << 3)) | 0;
    c = (c << 21) | (c >>> 11);
    c = (c + t) | 0;
    return t >>> 0;
  }
  for (let round = 0; round < 12; round++) uint32();
  const random = {
    seed,
    uint32,
    float: () => uint32() / 4294967296,
    int: (minimum, maximum) => minimum + Math.floor(random.float() * (maximum - minimum + 1)),
    chance: probability => random.float() < probability,
    pick: items => {
      if (!items.length) throw new RangeError('Cannot pick from an empty list.');
      return items[random.int(0, items.length - 1)];
    },
    // Entries are [weight, value]; zero-weight entries are never chosen.
    weighted: entries => {
      const live = entries.filter(([weight]) => weight > 0);
      if (!live.length) throw new RangeError('No weighted choice is available.');
      let remaining = random.float() * live.reduce((sum, [weight]) => sum + weight, 0);
      for (const [weight, value] of live) if ((remaining -= weight) < 0) return value;
      return live[live.length - 1][1];
    },
    shuffle: items => {
      const copy = [...items];
      for (let index = copy.length - 1; index > 0; index--) {
        const other = random.int(0, index);
        [copy[index], copy[other]] = [copy[other], copy[index]];
      }
      return copy;
    },
    hex: length => Array.from({ length }, () => '0123456789abcdef'[random.int(0, 15)]).join(''),
  };
  return random;
}

// Records which named classes a seeded run reached, so a fixed seed list cannot silently stop exercising a branch.
function createCoverage(required) {
  const hits = new Map();
  return {
    hits,
    hit(key) { hits.set(key, (hits.get(key) ?? 0) + 1); },
    missing() { return required.filter(key => !hits.has(key)); },
  };
}

module.exports = { createRandom, createCoverage };
