import { open } from 'node:fs/promises';
import { performance } from 'node:perf_hooks';

// Serial tests only. Charge each real lock sync without counting runner scheduling
// against the short deadline. Restore the real clock before launching any leaves.
export async function simulateSlowLockSync(t) {
  const probe = await open(new URL(import.meta.url), 'r');
  const prototype = Object.getPrototypeOf(probe);
  await probe.close();
  const realSync = prototype.sync;
  let elapsed = 0;
  const clock = t.mock.method(performance, 'now', () => elapsed);
  const sync = t.mock.method(prototype, 'sync', async function (...args) {
    const result = await realSync.apply(this, args);
    elapsed += 200;
    return result;
  });
  return {
    count: () => sync.mock.callCount(),
    restore() {
      sync.mock.restore();
      clock.mock.restore();
    },
  };
}
