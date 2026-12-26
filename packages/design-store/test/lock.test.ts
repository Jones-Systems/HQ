import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { uptime } from 'node:os';
import { basename, join } from 'node:path';
import { describe, it } from 'node:test';
import { isStoreError } from '../src/errors.ts';
import { nodeFs, type StoreFs } from '../src/fs.ts';
import { documentKey } from '../src/ids.ts';
import { canonicalize } from '../src/jcs.ts';
import { acquireLock, defaultBootId } from '../src/lock.ts';
import { open, scratch, WORKSPACE } from './helpers.ts';

function deadPid(): number {
  const child = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
  return Number(child.stdout);
}

const EARLIER = '11111111-2222-4333-8444-555555555555', NOW = '99999999-8888-4777-a666-555555555555';

/** `before` runs ahead of each file operation. */
function hooked(before: (operation: string) => Promise<void>): StoreFs {
  return new Proxy(nodeFs, { get: (target, name) => async (...args: unknown[]) => {
    await before(String(name));
    return (target[name as keyof StoreFs] as (...args: unknown[]) => unknown)(...args);
  } });
}

describe('single-writer lock', () => {
  for (const pause of ['writeNew', 'fsyncFile'] as const) {
    it(`keeps a contender's lock temp while it is paused in ${pause}`, async (t) => {
      const root = scratch(t);
      let winner: Awaited<ReturnType<typeof open>> | undefined;
      async function overtake(path: string) {
        if (basename(path).startsWith('.tmp-lock-')) winner = await open(root);
      }
      const fs: StoreFs = {
        ...nodeFs,
        async writeNew(path, data) {
          await nodeFs.writeNew(path, data);
          if (pause === 'writeNew') await overtake(path);
        },
        async fsyncFile(path) {
          if (pause === 'fsyncFile') await overtake(path);
          await nodeFs.fsyncFile(path);
        },
      };
      try {
        await assert.rejects(open(root, { fs }), (error) => isStoreError(error, 'locked'));
        assert.ok(winner);
        assert.deepEqual(readdirSync(root).filter((name) => name.startsWith('.tmp-lock-')), []);
      } finally {
        await winner?.store.close();
      }
    });
  }

  it('sweeps only confirmed dead lock attempts and ordinary root temps', async (t) => {
    const root = scratch(t);
    const payload = (pid: number, boot: string) => canonicalize({ format: 'hq.design.store.lock/v1', pid, nonce: 'attempt', boot });
    writeFileSync(join(root, '.tmp-lock-empty'), '');
    writeFileSync(join(root, '.tmp-lock-partial'), '{"format":');
    writeFileSync(join(root, '.tmp-lock-after-live'), payload(20, NOW));
    writeFileSync(join(root, '.tmp-lock-dead'), payload(30, NOW));
    writeFileSync(join(root, '.tmp-lock-after-old'), payload(20, EARLIER));
    writeFileSync(join(root, '.tmp-ordinary'), '');
    const { store } = await open(root, { processId: 10, isProcessAlive: (pid) => pid === 20, bootId: async () => NOW });
    await store.close();
    assert.deepEqual(readdirSync(root).filter((name) => name.startsWith('.tmp-')).sort(),
      ['.tmp-lock-after-live', '.tmp-lock-empty', '.tmp-lock-partial']);
  });

  it('refuses a second writer in the same process until the first closes', async (t) => {
    const root = join(scratch(t), 'store');
    const first = await open(root);
    await assert.rejects(open(root), (error) => isStoreError(error, 'locked'));
    const reader = await open(root, { readOnly: true });
    assert.equal(reader.store.health().mode, 'read-only');
    await reader.store.close();
    await first.store.close();
    const second = await open(root);
    await second.store.putDocument(WORKSPACE, documentKey('doc'), 1);
    await second.store.close();
  });

  it('reclaims a lock left by a process that no longer exists, and honours a live one', async (t) => {
    const root = join(scratch(t), 'store');
    await (await open(root)).store.close();
    writeFileSync(join(root, 'LOCK'), canonicalize({ format: 'hq.design.store.lock/v1', pid: deadPid(), nonce: 'stale' }));
    const reclaimed = await open(root);
    await reclaimed.store.close();

    writeFileSync(join(root, 'LOCK'), canonicalize({ format: 'hq.design.store.lock/v1', pid: 424242, nonce: 'other' }));
    await assert.rejects(open(root, { isProcessAlive: () => true }), (error) => isStoreError(error, 'locked'));
  });

  it('reclaims a lock from before the computer last started, although another process now has its number', async (t) => {
    const root = join(scratch(t), 'store');
    await (await open(root)).store.close();
    // The parent of this test is certainly running, and never opened the store.
    writeFileSync(join(root, 'LOCK'), canonicalize({ format: 'hq.design.store.lock/v1', pid: process.ppid, nonce: 'before-power-cut', boot: EARLIER }));
    await (await open(root, { bootId: async () => NOW })).store.close();
  });

  it('keeps a running writer although the clock was corrected, and whenever the start of the computer is not known', async (t) => {
    const root = join(scratch(t), 'store');
    await (await open(root)).store.close();
    const lock = join(root, 'LOCK');
    const long = Date.now() / 1000 - uptime() - 3600;
    for (const [boot, now] of [[NOW, NOW], [undefined, NOW], [EARLIER, null], [null, null], ['', NOW], [EARLIER.slice(0, 20), NOW], ['\0'.repeat(36), NOW], [EARLIER, '']] as const) {
      const text = canonicalize({ format: 'hq.design.store.lock/v1', pid: process.ppid, nonce: 'running', ...(boot === undefined ? {} : { boot }) });
      writeFileSync(lock, text);
      // A clock that was slow until just now leaves a lock that looks older than the start of the computer.
      utimesSync(lock, long, long);
      await assert.rejects(open(root, { bootId: async () => now }), (error) => isStoreError(error, 'locked'));
      assert.equal(readFileSync(lock, 'utf8'), text);
    }
  });

  /** A folder whose lock was left by process 1, and openers with their own process numbers. */
  function left(t: Parameters<typeof scratch>[0]) {
    const root = scratch(t), lockPath = join(root, 'LOCK'), dead = new Set([1]);
    mkdirSync(root, { recursive: true });
    writeFileSync(lockPath, canonicalize({ format: 'hq.design.store.lock/v1', pid: 1, nonce: 'left-behind', boot: null }));
    const acquire = (pid: number, fs: StoreFs = nodeFs) => acquireLock({ fs, root, lockPath, pid, isProcessAlive: (other) => !dead.has(other), bootId: async () => NOW });
    const holder = () => (JSON.parse(readFileSync(lockPath, 'utf8')) as { pid: number }).pid;
    return { root, dead, acquire, holder };
  }
  const refused = (error: unknown) => { assert.ok(isStoreError(error, 'locked'), String(error)); return null; };

  it('is never held by two processes, wherever the first one is overtaken while it takes over a left lock', async (t) => {
    for (let pause = 0, paused = true; paused; pause += 1) {
      const { root, acquire, holder } = left(t);
      let step = 0, second: (() => Promise<void>) | null = null;
      paused = false;
      const first = await acquire(2, hooked(async () => {
        if (step++ !== pause) return;
        paused = true;
        second = await acquire(3).catch(refused);
      })).catch(refused);
      const holders = [first && 2, second && 3].filter(Boolean);
      assert.ok(holders.length < 2, `both hold it after a pause before step ${pause}`);
      if (holders.length) {
        assert.equal(holder(), holders[0]);
        await assert.rejects(acquire(4), (error) => isStoreError(error, 'locked'));
        await (first ?? second!)();
      }
      await (await acquire(5))();
      assert.deepEqual(readdirSync(root), []);
    }
  });

  it('can be taken over again when the process that was taking it over stopped, wherever that was', async (t) => {
    for (let stop = 0, stopped = true; stopped; stop += 1) {
      const { dead, acquire, holder } = left(t);
      let step = 0;
      stopped = false;
      // From this step on the first process does nothing more.
      const first = acquire(2, hooked(async () => { if (step++ >= stop) { stopped = true; dead.add(2); throw new Error('stopped'); } }));
      await first.then(() => {}, () => {});
      if (!stopped) break;
      const release = await acquire(3);
      assert.equal(holder(), 3);
      await assert.rejects(acquire(4), (error) => isStoreError(error, 'locked'));
      await release();
    }
  });

  it('writes down which start of the computer it belongs to', async (t) => {
    const root = join(scratch(t), 'store');
    const { store } = await open(root);
    const { boot } = JSON.parse(readFileSync(join(root, 'LOCK'), 'utf8')) as { boot: string | null };
    await store.close();
    assert.equal(boot, await defaultBootId());
    if (process.platform === 'linux' || process.platform === 'darwin') assert.match(boot ?? '', /^[0-9A-Fa-f-]{36}$/);
  });

  it('rejects operations after close', async (t) => {
    const { store } = await open(join(scratch(t), 'store'));
    await store.close();
    await assert.rejects(store.getDocument(WORKSPACE, documentKey('doc')), (error) => isStoreError(error, 'closed'));
    await assert.rejects(store.putDocument(WORKSPACE, documentKey('doc'), 1), (error) => isStoreError(error, 'closed'));
  });
});
