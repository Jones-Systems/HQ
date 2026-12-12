import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readdir, readFile, realpath } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scratchDir } from '../../../tools/dev-preview/files.mjs';
import { startSession, TOOL_REPO as repo } from '../../../tools/dev-preview/session.mjs';
import { collectBuildInventory, inventoryDigest } from '../build-inventory.mjs';
import { openRunnerEvidence } from '../evidence-runner.mjs';
import { journey } from './journey.mjs';

const scratchParent = scratchDir(repo);
const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], { encoding: 'utf8', timeout: 10_000 }).trim();

function checkSource(head, branch) {
  assert.equal(process.cwd(), repo);
  assert.equal(git('rev-parse', '--show-toplevel'), repo);
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal(git('symbolic-ref', '--short', 'HEAD'), branch);
  assert.doesNotMatch(branch, /^(main|master)$/);
  assert.equal(git('status', '--porcelain'), '', 'Use a clean, isolated checkout');
}

// startSession reaps stale runs. Never offer it a directory containing another run.
async function checkScratch() {
  try { assert.deepEqual(await readdir(scratchParent), [], 'Use an idle dev-preview checkout'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

async function main([flag, head, parent, option, ...extra]) {
  assert.ok(flag === '--run' && /^[a-f0-9]{40}$/.test(head) && parent && !extra.length
    && (option === undefined || option === '--project'),
    'Usage: node tests/acceptance/studio-inspiration/run.mjs --run HEAD_SHA PRIVATE_EVIDENCE_PARENT [--project]');
  assert.equal(process.version, 'v24.19.0');
  process.umask(0o077);
  const branch = git('symbolic-ref', '--short', 'HEAD');
  checkSource(head, branch);
  assert.equal(await realpath(parent), parent);
  assert.ok(parent !== repo && !parent.startsWith(repo + '/'), 'Keep evidence outside the checkout');
  const owner = await lstat(parent);
  assert.ok(owner.isDirectory() && owner.uid === process.getuid() && !(owner.mode & 0o077), 'Expected a private directory');

  let signal, session, inventory;
  for (const name of ['SIGINT', 'SIGTERM']) process.on(name, () => { signal ??= name; });
  const started = performance.now();
  const report = { head, branch, node: process.version, platform: process.platform, started: new Date().toISOString(),
    outcome: 'failed', checks: [], captures: [] };
  function guard() {
    if (signal) throw new Error(signal);
    if (performance.now() - started >= 90_000) throw new Error('Inspiration journey exceeded 90 seconds');
  }
  const evidence = await openRunnerEvidence({ worktree: repo, parent, scratchParent });
  console.log('Evidence', evidence.directory);

  async function capture(label) {
    const { file, width, height } = await session.shot(label, { dir: join(session.runtimeRoot, 'shots'), settle: false });
    const bytes = await readFile(file);
    const name = label + '.png';
    await evidence.write(name, bytes);
    report.captures.push({ name, width, height, sha256: createHash('sha256').update(bytes).digest('hex') });
    return { width, height };
  }

  try {
    inventory = await collectBuildInventory(repo);
    await evidence.write('build-inventory.json', JSON.stringify(inventory) + '\n');
    await checkScratch();
    guard();
    session = await startSession({ repo, mode: 'example', wiki: false, size: '1440x900', launchTimeoutMs: 15_000 });
    assert.equal(dirname(session.runtimeRoot), scratchParent);
    const { mode, wiki, services, electron, build } = session.info;
    report.session = { mode, wiki, services, electron, build };
    assert.deepEqual(session.info.repo, { head, branch, dirty: false });
    assert.equal(build.stale, false, 'Rebuild this candidate first');
    const lock = JSON.parse(await readFile(join(repo, 'package-lock.json'), 'utf8'));
    assert.equal(electron, lock.packages['node_modules/electron'].version);
    await journey(session, report, capture, guard, option === '--project');
    assert.deepEqual(await session.ledger(), { work: [], social: [] });
    report.console = (await session.errors()).entries;
    assert.deepEqual(report.console.filter(entry => !entry.level.includes('warn')), []);
    guard();
    report.outcome = 'passed';
  } catch (error) {
    report.failure = error.stack;
    console.error(error);
    if (session && !signal) {
      report.console = (await session.errors()).entries;
      try { await capture('failure'); } catch (diagnostic) { report.captureError = diagnostic.message; }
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
        await checkScratch();
      },
      async verify() {
        checkSource(head, branch);
        if (inventory) {
          const sha256 = inventoryDigest(inventory);
          assert.equal(inventoryDigest(await collectBuildInventory(repo)), sha256, 'Desktop build changed');
          report.buildIdentity = { schema: inventory.schema, sha256 };
        }
        report.elapsedMs = Math.round(performance.now() - started);
        if (signal) report.outcome = 'cancelled';
      },
      primary: () => signal ? { code: null, signal } : { code: report.outcome === 'passed' ? 0 : 1 },
    });
    process.exitCode = signal ? (signal === 'SIGINT' ? 130 : 143) : result.incomplete ? 1 : result.code;
    console.log(JSON.stringify({ outcome: report.outcome, checks: report.checks, result }));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main(process.argv.slice(2));
