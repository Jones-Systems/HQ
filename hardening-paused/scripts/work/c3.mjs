for (const n of [300, 1000, 3000]) {
  const ids = Array.from({ length: n }, (_, i) => `item-${String(i).padStart(8, '0')}`);
  const run = () => { const current = [...ids.map((i) => `inbox/${i}`), ...ids.map((i) => `unsorted/${i}`)]; const all = [...new Set([...current.map((k) => k.slice()), ...current])];
    const t = performance.now(); const r = all.filter((k) => !current.includes(k)).length; const seen = [...ids]; seen.filter((i) => !ids.includes(i)).length; return performance.now() - t + r * 0; };
  run(); run(); console.log(n, run().toFixed(1), 'ms');
}
