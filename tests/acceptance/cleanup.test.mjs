import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { access, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { connect } from 'node:net';
import { once } from 'node:events';
import { test } from 'node:test';
import { createRuntime } from './runtime.mjs';

const directory = dirname(fileURLToPath(import.meta.url));
test('owned profiles and child processes disappear on success, failure and signals; peers survive', async () => {
  const parent = resolve(directory, '../../.t3/acceptance-self-test');
  await mkdir(parent, { recursive: true });
  const root = await mkdtemp(join(parent, 'test-'));
  const active = new Set();
  async function fixture(mode) {
    const child = spawn(process.execPath, [join(directory, 'cleanup-fixture.mjs'), root, mode], { stdio: ['ignore', 'pipe', 'pipe'] });
    active.add(child);
    let stderr = '';
    child.stderr.on('data', data => { stderr += data; });
    const done = new Promise((resolve, reject) => { child.once('error', reject); child.once('exit', code => resolve(code)); });
    let output = '';
    const identity = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('fixture readiness timeout')), 10000);
      child.stdout.on('data', data => {
        output += data;
        if (output.includes('\n')) { clearTimeout(timer); resolve(JSON.parse(output.split('\n')[0])); }
      });
    });
    return { child, done, stderr: () => stderr, ...identity };
  }
  async function gone(instance, code) {
    assert.equal(await instance.done, code);
    active.delete(instance.child);
    await assert.rejects(access(instance.root), { code: 'ENOENT' });
    assert.throws(() => process.kill(instance.pid, 0), { code: 'ESRCH' });
    await assert.rejects(fetch(instance.origin, { signal: AbortSignal.timeout(1000) }));
  }
  try {
    const peer = await fixture('signal');
    await gone(await fixture('success'), 0);
    await access(peer.root);
    process.kill(peer.pid, 0);
    await gone(await fixture('failure'), 7);
    await gone(await fixture('partial'), 7);
    await gone(await fixture('cleanup-only'), 8);
    const failedCleanup = await fixture('cleanup-failure');
    await gone(failedCleanup, 7);
    assert.match(failedCleanup.stderr(), /deliberate fixture failure/);
    assert.match(failedCleanup.stderr(), /Owned resource cleanup failed/);
    const interrupted = await fixture('signal');
    const socket = connect({ host: '127.0.0.1', port: Number(new URL(interrupted.origin).port) });
    await once(socket, 'connect');
    const socketClosed = once(socket, 'close');
    interrupted.child.kill('SIGINT');
    await gone(interrupted, 0);
    await socketClosed;
    assert.equal(socket.destroyed, true);
    peer.child.kill('SIGTERM');
    await gone(peer, 0);
  } finally {
    for (const child of active) child.kill('SIGTERM');
    await Promise.all([...active].map(child => child.exitCode !== null ? undefined : new Promise(resolve => child.once('exit', resolve))));
    await rm(root, { recursive: true, force: true });
  }
});

test('a ready child that ignores SIGTERM is closed by SIGKILL after the TERM grace', async t => {
  const parent = resolve(directory, '../../.t3/acceptance-self-test');
  const runtime = await createRuntime(parent);
  t.after(() => runtime.close());

  const child = runtime.spawn(process.execPath, ['-e', `
    process.on('SIGTERM', () => {});
    process.on('disconnect', () => process.exit(1));
    setTimeout(() => process.exit(1), 30_000);
    process.send('ready');
  `], { stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
  let closed;
  child.once('close', (code, signal) => {
    closed = { code, signal, at: performance.now() };
  });
  const [message] = await once(child, 'message', { signal: AbortSignal.timeout(10_000) });
  assert.equal(message, 'ready');

  const started = performance.now();
  const cleanup = await runtime.close();
  assert.equal(closed?.signal, 'SIGKILL');
  assert.equal(closed.code, null);
  const graceMs = closed.at - started;
  // Allow timer rounding when checking the two-second lower bound.
  assert.ok(graceMs >= 1990, `expected a two-second TERM grace, got ${graceMs.toFixed(1)} ms`);
  assert.equal(cleanup.capturedChildrenClosed, true);
  assert.equal(cleanup.remainingChildren, 0);
  assert.throws(() => process.kill(child.pid, 0), { code: 'ESRCH' });
  await assert.rejects(access(runtime.root), { code: 'ENOENT' });
});
