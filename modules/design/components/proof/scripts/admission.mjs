// Fresh local resource admission before any Electron launch. The shared check lock is taken by the
// caller (scripts/run-locked.sh -> nonblocking flock); this only samples capacity.
import { cpus, loadavg } from 'node:os';
import { readFileSync } from 'node:fs';

export function sampleCapacity() {
  const cores = cpus().length;
  const load1 = loadavg()[0];
  const memAvailableKiB = Number(/MemAvailable:\s+(\d+)/u.exec(readFileSync('/proc/meminfo', 'utf8'))?.[1] ?? 0);
  return { at: new Date().toISOString(), cores, load1, loadPerCore: Number((load1 / cores).toFixed(2)), memAvailableGiB: Number((memAvailableKiB / 1048576).toFixed(1)) };
}

export function admit(sample = sampleCapacity()) {
  const admitted = sample.loadPerCore <= 0.75 && sample.memAvailableGiB >= 4;
  return { admitted, sample, rule: 'load1/cores <= 0.75 and MemAvailable >= 4 GiB' };
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const verdict = admit();
  console.log(JSON.stringify(verdict));
  process.exit(verdict.admitted ? 0 : 6);
}
