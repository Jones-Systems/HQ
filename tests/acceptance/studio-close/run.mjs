import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { constants } from 'node:os';
import { join } from 'node:path';
import { checkPrerequisites, formatProblems } from '../../../tools/dev-preview/prereq.mjs';
import { buildFreshness, TOOL_REPO as repo } from '../../../tools/dev-preview/session.mjs';
import { contains } from '../../../tools/storage/admission.mjs';
import { collectBuildInventory, inventoryDigest } from '../build-inventory.mjs';
import { openRunnerEvidence } from '../evidence-runner.mjs';
import { createRuntime } from '../runtime.mjs';
import { desktop } from '../studio-board/native.mjs';
import { journey } from './journey.mjs';

function source(head) {
  const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], {
    cwd: repo, encoding: 'utf8', timeout: 10_000, env: { PATH: process.env.PATH, GIT_CONFIG_GLOBAL: '/dev/null' },
  }).trim();
  assert.equal(git('rev-parse', '--show-toplevel'), repo);
  assert.equal(git('rev-parse', 'HEAD'), head);
  const branch = git('symbolic-ref', '--short', 'HEAD');
  assert.doesNotMatch(branch, /^(main|master)$/);
  assert.equal(git('status', '--porcelain'), '', 'Use a clean HQ task checkout');
  return { head, branch };
}

async function run([flag, head, parent, option, ...extra]) {
  const annotation = option === '--annotation';
  const visual = option === '--visual';
  assert.ok(flag === '--run' && /^[a-f0-9]{40}$/.test(head) && parent && !extra.length
    && (option === undefined || annotation || visual),
    'Usage: node tests/acceptance/studio-close/run.mjs --run HEAD_SHA PRIVATE_EVIDENCE_PARENT [--annotation|--visual]');
  assert.equal(process.cwd(), repo);
  assert.equal(process.version, 'v24.19.0');
  process.umask(0o077);
  assert.equal(await realpath(parent), parent);
  assert.ok(!contains(repo, parent) && !contains(parent, repo), 'Keep evidence separate from HQ');
  const dir = await lstat(parent);
  assert.ok(dir.isDirectory() && dir.uid === process.getuid() && !(dir.mode & 0o077), 'Expected a private evidence parent');
  const report = {
    schema: visual ? 'hq.studio-close-visual/v1' : annotation ? 'hq.studio-close-annotation/v1' : 'hq.studio-close/v1',
    source: source(head), started: new Date().toISOString(),
    node: process.version, platform: process.platform, size: { width: 1440, height: 900 }, theme: 'light',
    outcome: 'failed', steps: [], launches: [], fits: [], decoded: [], shots: [],
  };
  const scratchParent = join(repo, '.t3/acceptance-scratch');
  const controller = new AbortController();
  const { signal } = controller;
  let runtime, interrupted, ui;
  const cancel = name => {
    interrupted ??= name;
    controller.abort(Error('Interrupted by ' + name));
  };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const deadline = setTimeout(() => controller.abort(Error('Studio close exceeded three minutes')), 180_000);
  for (const name of signals) process.on(name, cancel);
  async function step(name, action) {
    signal.throwIfAborted();
    const started = performance.now();
    const entry = { name, outcome: 'failed' };
    report.steps.push(entry);
    try {
      const value = await action();
      signal.throwIfAborted();
      entry.outcome = 'passed';
      return value;
    } finally {
      entry.ms = Math.round(performance.now() - started);
      console.log(entry.outcome, name, entry.ms + 'ms');
    }
  }

  try {
    const evidence = await openRunnerEvidence({ worktree: repo, parent, scratchParent });
    console.log('Evidence', evidence.directory);
    try {
      await step('Check desktop prerequisites and record built files', async () => {
        const problems = await checkPrerequisites(repo);
        if (problems.length) throw Error(formatProblems(problems));
        report.freshness = await buildFreshness(repo);
        assert.equal(report.freshness.stale, false, 'Rebuild this candidate first');
        const lock = JSON.parse(await readFile(join(repo, 'package-lock.json'), 'utf8'));
        report.electron = lock.packages['node_modules/electron'].version;
        const inventory = await collectBuildInventory(repo);
        report.buildDigest = inventoryDigest(inventory);
        await evidence.write('build-inventory.json', JSON.stringify(inventory) + '\n');
      });
      runtime = await createRuntime(scratchParent);
      ui = await desktop({ repo, runtime, evidence, report, signal, size: report.size, theme: report.theme });
      const selected = visual ? (await import('./visual.mjs')).visualJourney
        : annotation ? (await import('./annotation.mjs')).annotationJourney : journey;
      await selected({ ui, report, step, root: runtime.root, evidence });
      assert.equal(report.launches.length, 3);
      for (const launch of report.launches) {
        assert.equal(launch.electron, report.electron);
        assert.equal(launch.exitCode, 0);
      }
      report.outcome = 'passed';
    } catch (error) {
      report.error = String(error.stack ?? error).slice(0, 8192);
      console.error(report.error);
      if (!signal.aborted) {
        try { await ui?.shot('failure', { failure: true }); }
        catch (capture) { report.captureError = capture.message; }
      }
    }
    const result = await evidence.finalize({
      report, log: () => report.steps.map(s => [s.outcome, s.ms + 'ms', s.name].join(' ')).join('\n') + '\n',
      async cleanup() {
        if (!runtime) return;
        report.cleanup = await runtime.close();
        assert.ok(report.cleanup.rootAbsent && report.cleanup.capturedChildrenClosed && report.cleanup.remainingChildren === 0);
      },
      async verify() {
        assert.deepEqual(source(head), report.source);
        if (report.buildDigest) {
          report.finalBuildDigest = inventoryDigest(await collectBuildInventory(repo));
          assert.equal(report.finalBuildDigest, report.buildDigest, 'Desktop build changed');
        }
        if (interrupted) report.outcome = 'cancelled';
        else signal.throwIfAborted();
      },
      primary: () => interrupted ? { code: null, signal: interrupted }
        : { code: report.outcome === 'passed' && !signal.aborted ? 0 : 1 },
    });
    if (result.incomplete) console.error('Incomplete evidence', result.diagnostics);
    process.exitCode = interrupted ? 128 + constants.signals[interrupted] : result.incomplete || signal.aborted ? 1 : result.code;
    console.log('Studio close', report.outcome, 'exit', process.exitCode);
  } finally {
    clearTimeout(deadline);
    for (const name of signals) process.off(name, cancel);
  }
}

if (import.meta.main) await run(process.argv.slice(2));
