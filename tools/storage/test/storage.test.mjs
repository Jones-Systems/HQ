import test from 'node:test';
import assert from 'node:assert/strict';
import promises, * as fs from 'node:fs/promises';
import { syncBuiltinESMExports } from 'node:module';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { POLICY, MiB, GiB, decideStorage } from '../policy.mjs';
import {
  LOCK_NAME, createTestContext, inspectStorage, measureFilesystemNative, measureTrees, resolveDestination,
} from '../admission.mjs';
import { withStorageInvocation } from '../launcher.mjs';
import { simulateSlowLockSync } from './lock-clock.mjs';

const ok = () => ({ code: 0, signal: null, diagnostics: [] });
const policy = { reserveBytes: 64 * MiB, peakBytes: 2 * MiB };
const testContext = createTestContext({ policy });
const deadlineContext = createTestContext({ policy: { ...policy, lockTimeoutMs: 100 } });
// Tests that spawn processes get a finite budget so a hung child fails instead of blocking the CI job.
const SPAWN = { timeout: 20_000 };
const producer = (code = 'process.exit(0)') => ({ command: process.execPath, args: ['-e', code], bytes: MiB, stdio: 'ignore' });

async function fixture(t) {
  const parent = await fs.realpath(os.tmpdir());
  const stat = await fs.statfs(parent, { bigint: true });
  assert.ok(stat.bavail * stat.bsize >= BigInt(66 * MiB), 'tiny test fixture needs 64 MiB reserve + 2 MiB peak');
  const root = await fs.mkdtemp(path.join(parent, 'hq-storage-unit-'));
  t.after(() => fs.rm(root, { recursive: true }));
  const worktree = path.join(root, 'worktree');
  const scratch = path.join(worktree, 'scratch');
  const evidence = path.join(root, 'evidence');
  await fs.mkdir(worktree);
  await fs.mkdir(scratch);
  await fs.mkdir(evidence);
  const plan = { worktree, roots: [{ kind: 'compiled', path: path.join(worktree, 'dist') }, { kind: 'scratch', path: scratch }] };
  return { root, worktree, scratch, evidence, plan };
}

function observation(overrides = {}) {
  return { filesystems: [{ id: '1', availableBytes: 40 * GiB }], compiledBytes: 0, generatedBytes: 0, evidenceParents: [], ...overrides };
}

test('production limits and exact prospective capacity/retention boundaries', () => {
  assert.equal(POLICY.reserveBytes, 30 * GiB);
  assert.equal(POLICY.peakBytes, 10 * GiB);
  assert.equal(POLICY.compiledBytes, 256 * MiB);
  assert.equal(POLICY.generatedBytes, 512 * MiB);
  assert.equal(POLICY.evidenceOrdinaryBytes + POLICY.evidenceClosureBytes, 128 * MiB);
  assert.equal(POLICY.artifactBytes, 32 * MiB);
  assert.equal(decideStorage(observation()).allowed, true);
  assert.equal(decideStorage(observation({ filesystems: [{ id: '1', availableBytes: 40 * GiB - 1 }] })).allowed, false);
  assert.equal(decideStorage(observation({ compiledBytes: 256 * MiB, generatedBytes: 512 * MiB })).allowed, true);
  for (const excess of [{ compiledBytes: 256 * MiB + 1 }, { generatedBytes: 512 * MiB + 1 }]) {
    assert.equal(decideStorage(observation(excess)).allowed, false);
  }
  const parent = { path: '/synthetic/evidence', bytes: 2 * GiB - 128 * MiB, runs: 15 };
  assert.equal(decideStorage(observation({ evidenceParents: [parent] })).allowed, true);
  for (const excess of [{ bytes: parent.bytes + 1 }, { runs: 16 }]) {
    assert.equal(decideStorage(observation({ evidenceParents: [{ ...parent, ...excess }] })).allowed, false);
  }
  assert.equal(decideStorage(observation({ evidenceParents: [{ ...parent, bytes: 2 * GiB, runs: 16 }] }), POLICY, { prospective: false }).allowed, true);
});

test('unknown measurements and separately insufficient filesystems refuse', () => {
  for (const availableBytes of [undefined, NaN, Infinity, -1, 1.1, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => decideStorage(observation({ filesystems: [{ id: '1', availableBytes }] })), /invalid|Unknown/);
  }
  assert.throws(() => decideStorage(observation({ filesystems: [] })), /Unknown/);
  assert.throws(() => decideStorage(observation({ filesystems: [{ id: '1', availableBytes: 40 * GiB }, { id: '1', availableBytes: 40 * GiB }] })), /grouping/);
  assert.equal(decideStorage(observation({ filesystems: [{ id: '1', availableBytes: 80 * GiB }, { id: '2', availableBytes: 8 * GiB }] })).allowed, false);
});

test('nearest ancestor, identical roots, nested roots and hardlinks count once', async t => {
  const { plan, worktree } = await fixture(t);
  const dist = path.join(worktree, 'dist');
  const missing = await resolveDestination(path.join(dist, 'nested'));
  assert.equal(missing.ancestor, worktree);
  assert.equal(missing.exists, false);
  await fs.mkdir(dist);
  await fs.mkdir(path.join(dist, 'nested'));
  await fs.writeFile(path.join(dist, 'a'), 'one byte beyond nothing');
  const before = await inspectStorage(plan, { testContext });
  await fs.link(path.join(dist, 'a'), path.join(dist, 'nested', 'b'));
  const linked = await inspectStorage(plan, { testContext });
  const root = linked.roots.find(root => root.kind === 'compiled');
  const nested = { ...root, path: path.join(dist, 'nested') };
  assert.equal(await measureTrees([root, nested, root]), await measureTrees([root]));
  // Directory metadata can grow when a link is added; the file itself is still one identity.
  assert.ok(linked.compiledBytes - before.compiledBytes <= root.blockBytes);
  const aliases = await inspectStorage({ ...plan, roots: [...plan.roots, { kind: 'compiled', path: `${dist}/.` }, { kind: 'cache', path: dist }] }, { testContext });
  assert.equal(aliases.generatedBytes, aliases.compiledBytes);
  assert.equal(aliases.filesystems.length, 1);
  const native = await measureFilesystemNative(root);
  assert.ok(native.availableBytes > 0);
});

test('path traversal, symlinks, writable ownership, and ambiguous evidence overlap refuse', async t => {
  const { root, plan, worktree, evidence } = await fixture(t);
  await assert.rejects(resolveDestination(`${worktree}/../escape`), /traversal/);
  await fs.symlink(evidence, path.join(worktree, 'alias'));
  await assert.rejects(resolveDestination(path.join(worktree, 'alias', 'new')), /Unsafe/);
  await fs.chmod(root, 0o755); // a non-private parent keeps this refusal independent of private-boundary shielding
  await fs.chmod(evidence, 0o777);
  await assert.rejects(resolveDestination(evidence), /Writable|ownership/);
  await fs.chmod(evidence, 0o700);
  await fs.chmod(root, 0o700);
  await assert.rejects(inspectStorage({ ...plan, roots: [{ kind: 'evidence', path: evidence }, { kind: 'scratch', path: evidence }] }), /disjoint/);
  await fs.mkdir(path.join(evidence, 'nested'));
  await assert.rejects(inspectStorage({ ...plan, roots: [{ kind: 'evidence', path: evidence }, { kind: 'evidence', path: path.join(evidence, 'nested') }] }), /Nested evidence/);
  await assert.rejects(inspectStorage({ ...plan, roots: [{ kind: 'evidence', path: path.join(evidence, 'missing') }] }), /absent/);
});

test('group-writable paths below a private root are admitted and measured on Linux', SPAWN, async t => {
  const { root, worktree, scratch, plan } = await fixture(t);
  const dist = path.join(worktree, 'dist');
  const nested = path.join(dist, 'nested');
  const artifact = path.join(nested, 'artifact');
  await fs.mkdir(nested, { recursive: true });
  await fs.writeFile(artifact, 'group-writable output');
  // Explicit modes: nothing here depends on the ambient umask.
  await fs.chmod(root, 0o700);
  for (const directory of [worktree, scratch, dist, nested]) await fs.chmod(directory, 0o775);
  await fs.chmod(artifact, 0o664);
  assert.equal((await fs.stat(nested)).mode & 0o777, 0o775);
  assert.equal((await fs.stat(artifact)).mode & 0o777, 0o664);
  if (process.platform !== 'linux') {
    await assert.rejects(resolveDestination(worktree, { mustExist: true }), /Writable ancestor/);
    return;
  }
  const resolved = await resolveDestination(worktree, { mustExist: true });
  assert.equal(resolved.shielded, true);
  assert.equal((await resolveDestination(dist, { mustExist: true })).shielded, true);
  const snapshot = await inspectStorage(plan, { testContext });
  const compiled = snapshot.roots.find(entry => entry.kind === 'compiled');
  assert.equal(compiled.shielded, true);
  // dist, nested and artifact are each at least one filesystem block.
  assert.ok(snapshot.compiledBytes >= 3 * compiled.blockBytes);
  assert.equal(await measureTrees([compiled]), snapshot.compiledBytes);
  const result = await withStorageInvocation(plan, context => context.launch(producer()), { testContext });
  assert.equal(result.code, 0);
  await assert.rejects(fs.stat(path.join(worktree, LOCK_NAME)), { code: 'ENOENT' });
});

test('a group-writable worktree below a non-private parent refuses', async t => {
  const { root, worktree, plan } = await fixture(t);
  await fs.mkdir(path.join(worktree, 'dist'));
  await fs.chmod(worktree, 0o775);
  // Any group or other permission bit, readable or not, makes the parent non-private.
  for (const mode of [0o755, 0o750, 0o710, 0o705, 0o701]) {
    await fs.chmod(root, mode);
    await assert.rejects(resolveDestination(worktree, { mustExist: true }), { message: `Writable ancestor: ${worktree}` });
    await assert.rejects(inspectStorage(plan, { testContext }), { message: `Writable ancestor: ${worktree}` });
    await assert.rejects(withStorageInvocation(plan, () => assert.fail('must not start'), { testContext }), { message: `Writable ancestor: ${worktree}` });
  }
  await fs.chmod(root, 0o700);
  await fs.chmod(worktree, 0o755);
  assert.equal((await resolveDestination(worktree, { mustExist: true })).shielded, process.platform === 'linux');
});

test('other-writable paths still refuse below a private root', async t => {
  const { root, worktree } = await fixture(t);
  const dist = path.join(worktree, 'dist');
  const inner = path.join(dist, 'inner');
  const plan = { worktree, roots: [{ kind: 'compiled', path: dist }] };
  await fs.mkdir(inner, { recursive: true });
  await fs.writeFile(path.join(dist, 'file'), 'output');
  await fs.chmod(root, 0o700);
  for (const directory of [worktree, dist, inner]) await fs.chmod(directory, 0o755);
  await fs.chmod(path.join(dist, 'file'), 0o644);
  await inspectStorage(plan, { testContext });
  for (const mode of [0o777, 0o757, 0o707]) {
    await fs.chmod(worktree, mode);
    await assert.rejects(resolveDestination(worktree, { mustExist: true }), { message: `Writable ancestor: ${worktree}` });
    await assert.rejects(inspectStorage(plan, { testContext }), { message: `Writable ancestor: ${worktree}` });
    await fs.chmod(worktree, 0o755);
    await fs.chmod(inner, mode);
    await assert.rejects(inspectStorage(plan, { testContext }), { message: `Ambiguous ownership: ${inner}` });
    await fs.chmod(inner, 0o755);
    for (const fileMode of [0o666, 0o646, 0o606]) {
      await fs.chmod(path.join(dist, 'file'), fileMode);
      await assert.rejects(inspectStorage(plan, { testContext }), { message: `Ambiguous ownership: ${path.join(dist, 'file')}` });
    }
    await fs.chmod(path.join(dist, 'file'), 0o644);
  }
  // A sticky bit lets the walk pass but never makes an other-writable directory an owned entry.
  await fs.chmod(worktree, 0o1777);
  await assert.rejects(resolveDestination(worktree, { mustExist: true }), { message: `Ambiguous ownership: ${worktree}` });
  await fs.chmod(worktree, 0o755);
  await inspectStorage(plan, { testContext });
});

test('retained symlinks and directory identity changes fail closed', async t => {
  const { plan, worktree, evidence } = await fixture(t);
  const dist = path.join(worktree, 'dist');
  await fs.mkdir(dist);
  const before = await inspectStorage(plan, { testContext });
  await fs.rename(dist, `${dist}-old`);
  await fs.mkdir(dist);
  await assert.rejects(inspectStorage(plan, { testContext, previous: before }), /identity|mount/);
  await fs.symlink(evidence, path.join(dist, 'unsafe'));
  await assert.rejects(inspectStorage(plan, { testContext }), error => {
    assert.match(error.message, /^(?:Unsafe retained entry|Ambiguous ownership): /);
    assert.ok(error.message.endsWith(path.join(dist, 'unsafe')));
    return true;
  });
});

test('generated output that a build removes while it is measured is not counted; evidence still fails closed', async t => {
  const f = await fixture(t);
  const lstat = promises.lstat;
  t.after(() => { promises.lstat = lstat; syncBuiltinESMExports(); });
  for (const kind of ['compiled', 'cache', 'evidence']) {
    const output = path.join(f.worktree, kind);
    await fs.mkdir(output);
    await fs.writeFile(path.join(output, 'old.js'), 'x');
    const root = { ...await resolveDestination(output), kind, blockBytes: 4096 };
    // The build empties its output folder after the listing and before the look-up.
    promises.lstat = async (name, options) => {
      if (path.basename(String(name)) === 'old.js') await fs.rm(name, { force: true });
      return lstat(name, options);
    };
    syncBuiltinESMExports();
    if (kind === 'evidence') await assert.rejects(measureTrees([root]), { code: 'ENOENT' });
    else assert.equal(await measureTrees([root]), await measureTrees([root]));
    promises.lstat = lstat;
    syncBuiltinESMExports();
  }
});

test('filesystem unknowns and changed mount measurements refuse before callback', async t => {
  const { plan } = await fixture(t);
  for (const measured of [undefined, { id: 'wrong', type: 'fixture', blockBytes: 4096, availableBytes: 100 * MiB }]) {
    const context = createTestContext({ policy, measureFilesystem: async () => measured });
    await assert.rejects(withStorageInvocation(plan, () => assert.fail('must not start'), { testContext: context }), /filesystem/i);
  }
  let calls = 0;
  const context = createTestContext({ policy, measureFilesystem: async root => ({ id: root.dev, type: ++calls <= 2 ? 'before' : 'after', blockBytes: 4096, availableBytes: 100 * MiB }) });
  await assert.rejects(withStorageInvocation(plan, () => assert.fail('mount changed'), { testContext: context }), /identity changed/);
});

test('low disk refusal creates no locks, scratch or producer effects', async t => {
  const { plan, worktree, scratch } = await fixture(t);
  const context = createTestContext({ measureFilesystem: async root => ({ id: root.dev, type: 'fixture', blockBytes: 4096, availableBytes: 8 * GiB }) });
  const before = await fs.readdir(worktree);
  await assert.rejects(withStorageInvocation(plan, () => assert.fail('producer started'), { testContext: context }), /Storage refused/);
  assert.deepEqual(await fs.readdir(worktree), before);
  assert.deepEqual(await fs.readdir(scratch), []);
  await assert.rejects(inspectStorage(plan, { testContext: { fixture: true } }), /Invalid test/);
});

test('all existing evidence directories count, including failed and incomplete runs', async t => {
  const { plan, evidence } = await fixture(t);
  for (let i = 0; i < 16; i++) await fs.mkdir(path.join(evidence, `incomplete-${i}`));
  const expanded = { ...plan, roots: [...plan.roots, { kind: 'evidence', path: evidence }] };
  const snapshot = await inspectStorage(expanded, { testContext });
  assert.equal(snapshot.evidenceParents[0].runs, 16);
  await assert.rejects(withStorageInvocation(expanded, () => assert.fail('count exceeded'), { testContext }), /run limit/);
  assert.equal((await fs.readdir(evidence)).length, 16);
});

test('success and failure preserve evidence before exact owned scratch cleanup', SPAWN, async t => {
  await Promise.all([0, 7].map(async exit => {
    const { plan, scratch, evidence, worktree } = await fixture(t);
    const historical = path.join(scratch, 'historical');
    await fs.mkdir(historical);
    await fs.writeFile(path.join(historical, 'keep'), 'keep');
    let owned;
    const result = await withStorageInvocation(plan, async context => {
      owned = await context.scratch(scratch);
      await fs.writeFile(path.join(owned, 'report'), 'bounded evidence');
      return context.launch(producer(`process.exit(${exit})`));
    }, { testContext, preserveEvidence: async () => {
      assert.equal(await fs.readFile(path.join(owned, 'report'), 'utf8'), 'bounded evidence');
      await fs.copyFile(path.join(owned, 'report'), path.join(evidence, 'kept'));
    } });
    assert.equal(result.code, exit);
    assert.equal(result.signal, null);
    assert.deepEqual(result.diagnostics, []);
    await assert.rejects(fs.stat(owned), { code: 'ENOENT' });
    await assert.rejects(fs.stat(path.join(worktree, LOCK_NAME)), { code: 'ENOENT' });
    assert.equal(await fs.readFile(path.join(historical, 'keep'), 'utf8'), 'keep');
    assert.equal(await fs.readFile(path.join(evidence, 'kept'), 'utf8'), 'bounded evidence');
  }));
});

test('failed evidence preservation retains exact scratch and original child outcomes', SPAWN, async t => {
  await Promise.all([
    ['process.exit(9)', 9, null],
    ["process.kill(process.pid, 'SIGTERM')", null, 'SIGTERM'],
    ['process.exit(0)', 1, null],
  ].map(async ([script, code, signal]) => {
    const { plan, scratch, worktree, evidence } = await fixture(t);
    plan.roots.push({ kind: 'evidence', path: evidence });
    let owned;
    const bytes = Buffer.from('unique required evidence\0\xff', 'latin1');
    const result = await withStorageInvocation(plan, async context => {
      owned = await context.scratch(scratch);
      await fs.writeFile(path.join(owned, 'required'), bytes);
      return context.launch(producer(script));
    }, { testContext, preserveEvidence: async (_result, paths) => {
      assert.deepEqual(paths, [owned]);
      assert.deepEqual(await fs.readFile(path.join(owned, 'required')), bytes);
      throw new Error('evidence fault');
    } });
    assert.equal(result.code, code);
    assert.equal(result.signal, signal);
    assert.match(result.diagnostics.join(), /Evidence preservation failed: evidence fault/);
    assert.deepEqual(await fs.readFile(path.join(owned, 'required')), bytes);
    assert.ok(result.diagnostics.some(message => message.includes(owned)));
    for (const root of [worktree, evidence]) {
      await assert.rejects(fs.stat(path.join(root, LOCK_NAME)), { code: 'ENOENT' });
    }
    let next;
    const subsequent = await withStorageInvocation(plan, async context => {
      next = await context.scratch(scratch);
      return ok();
    }, { testContext, preserveEvidence: () => {} });
    assert.equal(subsequent.code, 0);
    await assert.rejects(fs.stat(next), { code: 'ENOENT' });
    assert.deepEqual(await fs.readFile(path.join(owned, 'required')), bytes);
  }));
});

test('nested preservation failure holds containing scratch but cleans unrelated scratch', async t => {
  const { plan, scratch, worktree } = await fixture(t);
  let outer, nested, unrelated, sibling;
  const result = await withStorageInvocation(plan, async parent => {
    outer = await parent.scratch(scratch);
    unrelated = await parent.scratch(scratch);
    const childPlan = { worktree, roots: [{ kind: 'scratch', path: outer }] };
    await withStorageInvocation(childPlan, async child => {
      nested = await child.scratch(outer);
      await fs.writeFile(path.join(nested, 'required'), 'nested evidence');
      return { code: 7, signal: null, diagnostics: [] };
    }, { parent, allowanceBytes: MiB, preserveEvidence: () => { throw new Error('nested evidence fault'); } });
    await withStorageInvocation(childPlan, async child => {
      sibling = await child.scratch(outer);
      return ok();
    }, { parent, allowanceBytes: MiB, preserveEvidence: () => {} });
    return ok();
  }, { testContext, preserveEvidence: () => {} });
  assert.equal(result.code, 7);
  assert.match(result.diagnostics.join(), /nested evidence fault/);
  assert.deepEqual(await fs.readdir(outer), [path.basename(nested)]);
  assert.equal(await fs.readFile(path.join(nested, 'required'), 'utf8'), 'nested evidence');
  for (const removed of [unrelated, sibling, path.join(worktree, LOCK_NAME)]) {
    await assert.rejects(fs.stat(removed), { code: 'ENOENT' });
  }
});

test('callback failures without preservation failure still clean scratch', async t => {
  const { plan, scratch } = await fixture(t);
  let owned;
  const failed = await withStorageInvocation(plan, async context => {
    owned = await context.scratch(scratch);
    throw new Error('callback fault');
  }, { testContext });
  assert.equal(failed.code, 1);
  await assert.rejects(fs.stat(owned), { code: 'ENOENT' });
});

test('unsafe scratch and changed lock ownership are preserved without masking child failure', async t => {
  const { plan, scratch, worktree, evidence } = await fixture(t);
  let owned;
  const result = await withStorageInvocation(plan, async context => {
    owned = await context.scratch(scratch);
    await fs.symlink(evidence, path.join(owned, 'foreign'));
    await fs.writeFile(path.join(worktree, LOCK_NAME), 'changed-owner');
    return { code: 8, signal: null, diagnostics: [] };
  }, { testContext });
  assert.equal(result.code, 8);
  assert.match(result.diagnostics.join(), /Cleanup failed/);
  assert.match(result.diagnostics.join(), /Lock ownership changed/);
  assert.equal(await fs.readFile(path.join(worktree, LOCK_NAME), 'utf8'), 'changed-owner');
  assert.equal((await fs.lstat(path.join(owned, 'foreign'))).isSymbolicLink(), true);
});

test('delayed lock sync respects explicit deadlines while shared lifecycle context acquires both locks', { concurrency: false }, async t => {
  const { plan, worktree, scratch, evidence } = await fixture(t);
  plan.roots.push({ kind: 'evidence', path: evidence });
  const lockSync = await simulateSlowLockSync(t);
  try {
    await assert.rejects(withStorageInvocation(plan, () => assert.fail('deadline must prevent callback'), { testContext: deadlineContext }), {
      message: `Lock deadline exceeded: ${path.join(evidence, LOCK_NAME)}`,
    });
    assert.equal(lockSync.count(), 1);
    for (const directory of [worktree, evidence]) {
      await assert.rejects(fs.stat(path.join(directory, LOCK_NAME)), { code: 'ENOENT' });
    }
    assert.deepEqual(await fs.readdir(scratch), []);

    let entered = false;
    let owned;
    const result = await withStorageInvocation(plan, async context => {
      entered = true;
      for (const directory of [worktree, evidence]) {
        assert.equal((await fs.stat(path.join(directory, LOCK_NAME))).isFile(), true);
      }
      owned = await context.scratch(scratch);
      return ok();
    }, { testContext });
    assert.deepEqual(result, ok());
    assert.equal(entered, true);
    assert.equal(lockSync.count(), 3);
    await assert.rejects(fs.stat(owned), { code: 'ENOENT' });
    assert.deepEqual(await fs.readdir(scratch), []);
    for (const directory of [worktree, evidence]) {
      await assert.rejects(fs.stat(path.join(directory, LOCK_NAME)), { code: 'ENOENT' });
    }
  } finally {
    lockSync.restore();
  }
});

test('stale, malformed and live locks time out without eviction', async t => {
  await Promise.all(['unreadable metadata', JSON.stringify({ nonce: 'stale', pid: 2147483647 }), JSON.stringify({ nonce: 'live', pid: process.pid })].map(async owner => {
    const { plan, worktree } = await fixture(t);
    const lock = path.join(worktree, LOCK_NAME);
    await fs.writeFile(lock, owner, { mode: 0o600 });
    const start = performance.now();
    await assert.rejects(withStorageInvocation(plan, () => assert.fail('contended'), { testContext: deadlineContext }), /Lock deadline/);
    assert.ok(performance.now() - start < 2000);
    assert.equal(await fs.readFile(lock, 'utf8'), owner);
  }));
});

test('shared evidence lock contention releases only the losing invocation worktree lock', async t => {
  const one = await fixture(t);
  const two = await fixture(t);
  const firstPlan = { ...one.plan, roots: [...one.plan.roots, { kind: 'evidence', path: one.evidence }] };
  const nextPlan = { ...two.plan, roots: [...two.plan.roots, { kind: 'evidence', path: one.evidence }] };
  let entered;
  const ready = new Promise(resolve => { entered = resolve; });
  let finish;
  const waiting = new Promise(resolve => { finish = resolve; });
  const first = withStorageInvocation(firstPlan, async () => { entered(); await waiting; return ok(); }, { testContext });
  await ready;
  const metadata = await fs.readFile(path.join(one.evidence, LOCK_NAME), 'utf8');
  try {
    await assert.rejects(withStorageInvocation(nextPlan, () => assert.fail('shared parent'), { testContext: deadlineContext }), /Lock deadline/);
    assert.equal(await fs.readFile(path.join(one.evidence, LOCK_NAME), 'utf8'), metadata);
    await assert.rejects(fs.stat(path.join(two.worktree, LOCK_NAME)), { code: 'ENOENT' });
  } finally { finish(); }
  assert.equal((await first).code, 0);
});

test('live nested invocation reuses locks and limits its scope and remaining allowance', SPAWN, async t => {
  const { plan, worktree } = await fixture(t);
  let captured;
  const result = await withStorageInvocation(plan, async parent => {
    captured = parent;
    const lock = await fs.readFile(path.join(worktree, LOCK_NAME), 'utf8');
    const nested = await withStorageInvocation(plan, async child => {
      assert.equal(await fs.readFile(path.join(worktree, LOCK_NAME), 'utf8'), lock);
      return child.launch(producer());
    }, { parent, allowanceBytes: MiB });
    assert.equal(nested.code, 0);
    await assert.rejects(withStorageInvocation(plan, () => assert.fail('exhausted'), { parent, allowanceBytes: 2 * MiB }), /Remaining/);
    const escaped = { ...plan, roots: [{ kind: 'scratch', path: path.join(worktree, 'undeclared') }] };
    await assert.rejects(withStorageInvocation(escaped, () => assert.fail('escaped'), { parent, allowanceBytes: 1 }), /scope/);
    return ok();
  }, { testContext });
  // A deliberately rejected last nested operation is also observed by finalization.
  assert.equal(result.code, 1);
  assert.throws(() => withStorageInvocation(plan, ok, { parent: captured, allowanceBytes: 1 }), /expired/);
  for (const fake of [{}, JSON.parse(JSON.stringify(captured)), 'environment-token']) {
    assert.throws(() => withStorageInvocation(plan, ok, { parent: fake, allowanceBytes: 1 }), /Invalid/);
  }
});

test('unawaited producer is drained and its failure is retained before cleanup', SPAWN, async t => {
  const { plan, scratch } = await fixture(t);
  let owned;
  const result = await withStorageInvocation(plan, async context => {
    owned = await context.scratch(scratch);
    context.launch(producer('setTimeout(() => process.exit(6), 40)'));
    return ok();
  }, { testContext });
  assert.equal(result.code, 6);
  await assert.rejects(fs.stat(owned), { code: 'ENOENT' });
});

test('later successful work cannot erase a producer failure or a refused operation', SPAWN, async t => {
  const { plan } = await fixture(t);
  const result = await withStorageInvocation(plan, async context => {
    await context.launch(producer('process.exit(12)'));
    await context.launch(producer());
    return ok();
  }, { testContext });
  assert.equal(result.code, 12);
  const refused = await withStorageInvocation(plan, async context => {
    await assert.rejects(context.launch({ ...producer(), bytes: 3 * MiB }), /Remaining/);
    await context.launch(producer());
    return ok();
  }, { testContext });
  assert.equal(refused.code, 1);
  assert.match(refused.diagnostics.join(), /Remaining/);
});

test('capacity is remeasured immediately before launch and after preservation', SPAWN, async t => {
  const { plan, worktree } = await fixture(t);
  let availableBytes = 100 * MiB;
  const context = createTestContext({ policy, measureFilesystem: async root => ({ id: root.dev, type: 'fixture', blockBytes: 4096, availableBytes }) });
  const marker = path.join(worktree, 'must-not-exist');
  const result = await withStorageInvocation(plan, async invocation => {
    availableBytes = 64 * MiB;
    return invocation.launch(producer(`require('node:fs').writeFileSync(${JSON.stringify(marker)}, 'started')`));
  }, { testContext: context });
  assert.equal(result.code, 1);
  await assert.rejects(fs.stat(marker), { code: 'ENOENT' });
  availableBytes = 100 * MiB;
  const final = await withStorageInvocation(plan, ok, { testContext: context, preserveEvidence: () => { availableBytes = 1; } });
  assert.equal(final.code, 1);
  assert.match(final.diagnostics.join(), /Storage refused/);
});

test('caller mutation cannot change the declaration after lock planning', async t => {
  const { plan, evidence } = await fixture(t);
  const context = createTestContext({ policy, measureFilesystem: async root => {
    if (plan.roots.length === 2) plan.roots.push({ kind: 'evidence', path: evidence });
    return measureFilesystemNative(root);
  } });
  const result = await withStorageInvocation(plan, async () => {
    await assert.rejects(fs.stat(path.join(evidence, LOCK_NAME)), { code: 'ENOENT' });
    return ok();
  }, { testContext: context });
  assert.equal(result.code, 0);
});

test('one total deadline covers all locks and cancellation preserves another owner', { concurrency: false }, async t => {
  const { plan, evidence, worktree } = await fixture(t);
  plan.roots.push({ kind: 'evidence', path: evidence });
  const firstLock = path.join(evidence, LOCK_NAME);
  const secondLock = path.join(worktree, LOCK_NAME);
  await fs.writeFile(secondLock, 'other-owner', { mode: 0o600 });

  const { default: filePromises } = await import('node:fs/promises');
  const { syncBuiltinESMExports } = await import('node:module');
  const { performance } = await import('node:perf_hooks');
  const controller = new AbortController();
  let now = 0;
  let cancelOnContention = false;
  const realOpen = fs.open;
  const clock = t.mock.method(performance, 'now', () => now);
  const open = t.mock.method(filePromises, 'open', async (filename, ...args) => {
    if (filename === firstLock) {
      const handle = await realOpen(filename, ...args);
      // Charge the first acquisition 65 ms of the shared 100 ms.
      now = 65;
      return handle;
    }
    if (filename !== secondLock) return realOpen(filename, ...args);

    assert.ok(now <= 100, 'second lock was retried after the shared deadline');
    assert.equal(JSON.parse(await fs.readFile(firstLock, 'utf8')).pid, process.pid);
    try {
      return await realOpen(filename, ...args);
    } catch (error) {
      if (error.code === 'EEXIST') {
        if (cancelOnContention) controller.abort();
        else now = 101;
      }
      throw error;
    }
  });
  syncBuiltinESMExports();
  try {
    const unexpected = () => assert.fail('contention must prevent the callback');
    await assert.rejects(withStorageInvocation(plan, unexpected, { testContext: deadlineContext }), {
      message: `Lock deadline; existing owner requires disposition: ${secondLock}`,
    });
    assert.equal(now, 101, 'the second lock was contended');
    await assert.rejects(fs.stat(firstLock), { code: 'ENOENT' });
    assert.equal(await fs.readFile(secondLock, 'utf8'), 'other-owner');

    now = 0;
    cancelOnContention = true;
    const result = await withStorageInvocation(plan, unexpected, { testContext: deadlineContext, signal: controller.signal });
    assert.equal(result.signal, 'SIGTERM');
    assert.equal(controller.signal.aborted, true);
    await assert.rejects(fs.stat(firstLock), { code: 'ENOENT' });
    assert.equal(await fs.readFile(secondLock, 'utf8'), 'other-owner');
  } finally {
    open.mock.restore();
    syncBuiltinESMExports();
    clock.mock.restore();
  }
});

test('spawn errors, child signals and cancellation retain outcomes and clean scratch', SPAWN, async t => {
  await Promise.all([
    (async () => {
      const { plan, worktree } = await fixture(t);
      const missing = await withStorageInvocation(plan, context => context.launch({ ...producer(), command: path.join(worktree, 'missing') }), { testContext });
      assert.notEqual(missing.code, 0);
      await assert.rejects(fs.lstat(path.join(worktree, LOCK_NAME)), { code: 'ENOENT' });
    })(),
    (async () => {
      const { plan, worktree } = await fixture(t);
      const signalled = await withStorageInvocation(plan, context => context.launch(producer("process.kill(process.pid, 'SIGTERM')")), { testContext });
      assert.equal(signalled.signal, 'SIGTERM');
      await assert.rejects(fs.lstat(path.join(worktree, LOCK_NAME)), { code: 'ENOENT' });
    })(),
    (async () => {
      const { plan, scratch, worktree } = await fixture(t);
      const controller = new AbortController();
      let owned;
      const cancelled = await withStorageInvocation(plan, async context => {
        owned = await context.scratch(scratch);
        const timer = setTimeout(() => controller.abort(), 60);
        try { return await context.launch(producer('setInterval(() => {}, 1000)')); }
        finally { clearTimeout(timer); }
      }, { testContext, signal: controller.signal });
      assert.equal(cancelled.signal, 'SIGTERM');
      await assert.rejects(fs.stat(owned), { code: 'ENOENT' });
      await assert.rejects(fs.lstat(path.join(worktree, LOCK_NAME)), { code: 'ENOENT' });
    })(),
  ]);
});

test('periodic capacity breach stops the owned producer and remains nonzero', SPAWN, async t => {
  const { plan } = await fixture(t);
  let launched = false;
  let postLaunchChecks = 0;
  const context = createTestContext({
    policy,
    measureFilesystem: async root => {
      const availableBytes = launched && ++postLaunchChecks > plan.roots.length ? 1 : 100 * MiB;
      return { id: root.dev, type: 'fixture', blockBytes: 4096, availableBytes };
    },
  });
  const result = await withStorageInvocation(plan, invocation => {
    launched = true;
    return invocation.launch({ ...producer('setInterval(() => {}, 1000)'), monitorMs: 10 });
  }, { testContext: context });
  assert.equal(result.signal, 'SIGTERM');
  assert.match(result.diagnostics.join(), /Storage refused/);
});

test('actual launcher process forwards SIGINT and cleans before its caller propagates the signal', SPAWN, async t => {
  const { plan, scratch, worktree } = await fixture(t);
  const launcher = fileURLToPath(new URL('../launcher.mjs', import.meta.url));
  const admission = fileURLToPath(new URL('../admission.mjs', import.meta.url));
  const script = `
    import { withStorageInvocation } from ${JSON.stringify(launcher)};
    import { createTestContext } from ${JSON.stringify(admission)};
    const result = await withStorageInvocation(${JSON.stringify(plan)}, async context => {
      await context.scratch(${JSON.stringify(scratch)});
      process.send('ready');
      return context.launch({ command: process.execPath, args: ['-e', 'setInterval(() => {}, 1000)'], bytes: ${MiB}, stdio: 'ignore' });
    }, { testContext: createTestContext({ policy: ${JSON.stringify(policy)} }) });
    if (result.signal) process.kill(process.pid, result.signal);
    else process.exitCode = result.code;
  `;
  const child = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  t.after(() => { if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL'); });
  let stderr = '';
  child.stderr.on('data', chunk => { stderr = `${stderr}${chunk}`.slice(-2000); });
  const closed = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
  // A child that exits before reporting ready must fail the test with its status instead of hanging it.
  await new Promise((resolve, reject) => {
    child.once('message', resolve);
    child.once('error', reject);
    child.once('close', (code, signal) => reject(new Error(`Launcher child exited before ready (code ${code}, signal ${signal}): ${stderr.trim().slice(-500)}`)));
  });
  await new Promise(resolve => setTimeout(resolve, 60));
  child.kill('SIGINT');
  assert.equal((await closed).signal, 'SIGINT');
  assert.deepEqual(await fs.readdir(scratch), []);
  await assert.rejects(fs.stat(path.join(worktree, LOCK_NAME)), { code: 'ENOENT' });
});
