import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, utimesSync, writeFileSync } from 'node:fs';
import { uptime } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { isStoreError } from '../src/errors.ts';
import { documentKey } from '../src/ids.ts';
import { canonicalize } from '../src/jcs.ts';
import { defaultBootId } from '../src/lock.ts';
import { open, scratch, WORKSPACE } from './helpers.ts';

function deadPid(): number {
  const child = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
  return Number(child.stdout);
}

describe('single-writer lock', () => {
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
    writeFileSync(join(root, 'LOCK'), canonicalize({ format: 'hq.design.store.lock/v1', pid: process.ppid, nonce: 'before-power-cut', boot: 'earlier-start' }));
    await (await open(root, { bootId: async () => 'this-start' })).store.close();
  });

  it('keeps a running writer although the clock was corrected, and whenever the start of the computer is not known', async (t) => {
    const root = join(scratch(t), 'store');
    await (await open(root)).store.close();
    const lock = join(root, 'LOCK');
    const long = Date.now() / 1000 - uptime() - 3600;
    for (const [boot, now] of [['this-start', 'this-start'], [undefined, 'this-start'], ['earlier-start', null], [null, null]] as const) {
      const text = canonicalize({ format: 'hq.design.store.lock/v1', pid: process.ppid, nonce: 'running', ...(boot === undefined ? {} : { boot }) });
      writeFileSync(lock, text);
      // A clock that was slow until just now leaves a lock that looks older than the start of the computer.
      utimesSync(lock, long, long);
      await assert.rejects(open(root, { bootId: async () => now }), (error) => isStoreError(error, 'locked'));
      assert.equal(readFileSync(lock, 'utf8'), text);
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
