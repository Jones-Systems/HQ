import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { constants } from 'node:os';
import { scratchDir } from '../../../tools/dev-preview/files.mjs';
import { buildFreshness, startSession, TOOL_REPO as repo } from '../../../tools/dev-preview/session.mjs';
import { contains } from '../../../tools/storage/admission.mjs';
import { collectBuildInventory, inventoryDigest } from '../build-inventory.mjs';
import { openRunnerEvidence } from '../evidence-runner.mjs';
import { sha256 } from '../studio-board/fixture.mjs';
import { journey } from './journey.mjs';

const scratchParent = scratchDir(repo);
const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args],
  { cwd: repo, encoding: 'utf8', timeout: 10_000 }).trim();

function source(head) {
  const branch = git('symbolic-ref', '--short', 'HEAD');
  assert.doesNotMatch(branch, /^(main|master)$/);
  assert.equal(git('rev-parse', '--show-toplevel'), repo);
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal(git('status', '--porcelain'), '', 'Use a clean checkout');
  return { head, branch, dirty: false };
}

// As in studio-inspiration, refuse occupied scratch before dev-preview can reap stale runs.
async function idle() {
  try { assert.deepEqual(await readdir(scratchParent), [], 'Use an idle preview checkout'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

async function run([flag, head, parent, ...rest]) {
  assert.ok(flag === '--run' && /^[a-f0-9]{40}$/.test(head) && parent && !rest.length,
    'Usage: node tests/acceptance/studio-media/run.mjs --run HEAD_SHA PRIVATE_EVIDENCE_PARENT');
  assert.equal(process.version, 'v24.19.0');
  assert.equal(process.cwd(), repo);
  process.umask(0o077);
  for (const key of Object.keys(process.env)) {
    if (!['PATH', 'LANG', 'LC_CTYPE', 'LC_ALL', 'TZ'].includes(key)) delete process.env[key];
  }
  process.env.GIT_CONFIG_GLOBAL = '/dev/null';
  process.env.GIT_OPTIONAL_LOCKS = '0';
  assert.equal(await realpath(parent), parent);
  assert.ok(!contains(repo, parent) && !contains(parent, repo), 'Keep evidence separate from HQ');
  const dir = await lstat(parent);
  assert.ok(dir.isDirectory() && dir.uid === process.getuid() && !(dir.mode & 0o077), 'Expected private evidence parent');
  const report = { schema: 'hq.studio-media/v1', source: source(head), node: process.version, platform: process.platform,
    started: new Date().toISOString(), outcome: 'failed', checks: [], captures: [], decoded: [] };
  const start = performance.now();
  let signal, session;
  for (const name of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(name, () => { signal ??= name; });
  function guard() {
    if (signal) throw Error(signal);
    if (performance.now() - start >= 120_000) throw Error('Media journey exceeded two minutes');
  }
  const evidence = await openRunnerEvidence({ worktree: repo, parent, scratchParent });
  console.log('Evidence', evidence.directory);
  async function capture(label) {
    const shot = await session.shot(label, { dir: join(session.runtimeRoot, 'shots'), settle: false });
    const bytes = await readFile(shot.file);
    const name = label + '.png';
    await evidence.write(name, bytes);
    const frame = { name, width: shot.width, height: shot.height, sha256: sha256(bytes) };
    report.captures.push(frame);
    return frame;
  }
  try {
    const inventory = await collectBuildInventory(repo);
    report.buildDigest = inventoryDigest(inventory);
    await evidence.write('build-inventory.json', JSON.stringify(inventory) + '\n');
    assert.equal((await buildFreshness(repo)).stale, false, 'Rebuild this candidate first');
    await idle();
    guard();
    session = await startSession({ repo, mode: 'example', wiki: false, size: '1440x900', launchTimeoutMs: 15_000 });
    assert.equal(dirname(session.runtimeRoot), scratchParent);
    const { mode, wiki, services, electron, build } = session.info;
    report.session = { mode, wiki, services, electron, build };
    assert.deepEqual(session.info.repo, report.source);
    assert.equal(build.stale, false);
    const lock = JSON.parse(await readFile(join(repo, 'package-lock.json'), 'utf8'));
    assert.equal(electron, lock.packages['node_modules/electron'].version);
    await journey(session, report, capture, guard);
    assert.deepEqual(await session.ledger(), { work: [], social: [] });
    report.console = (await session.errors()).entries;
    assert.deepEqual(report.console.filter(entry => !entry.level.includes('warn')), []);
    guard();
    report.outcome = 'passed';
  } catch (error) {
    report.failure = error.stack;
    console.error(error);
    if (session && !signal) {
      try {
        report.console = (await session.errors()).entries;
        await capture('failure');
      } catch (diagnostic) { report.captureError = diagnostic.message; }
    }
  } finally {
    const result = await evidence.finalize({
      report, log: () => JSON.stringify(report.console ?? []) + '\n',
      async cleanup() {
        if (session) {
          report.cleanup = await session.close();
          assert.ok(report.cleanup.rootAbsent && report.cleanup.capturedChildrenClosed && report.cleanup.remainingChildren === 0);
          await assert.rejects(lstat(session.runtimeRoot), { code: 'ENOENT' });
        }
        await idle();
      },
      async verify() {
        assert.deepEqual(source(head), report.source);
        assert.equal(inventoryDigest(await collectBuildInventory(repo)), report.buildDigest, 'Desktop build changed');
        report.elapsedMs = Math.round(performance.now() - start);
        if (signal) report.outcome = 'cancelled';
      },
      primary: () => signal ? { code: null, signal } : { code: report.outcome === 'passed' ? 0 : 1 },
    });
    process.exitCode = signal ? 128 + constants.signals[signal] : result.incomplete ? 1 : result.code;
    console.log(JSON.stringify({ outcome: report.outcome, checks: report.checks, result }));
  }
}

if (import.meta.main) await run(process.argv.slice(2));
