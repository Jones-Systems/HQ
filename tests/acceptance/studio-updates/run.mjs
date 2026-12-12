import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { lstat } from 'node:fs/promises';
import { constants } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { checkPrerequisites, PrerequisiteError } from '../../../tools/dev-preview/prereq.mjs';
import { buildFreshness, TOOL_REPO as repo } from '../../../tools/dev-preview/session.mjs';
import { contains } from '../../../tools/storage/admission.mjs';
import { collectBuildInventory, inventoryDigest } from '../build-inventory.mjs';
import { openRunnerEvidence } from '../evidence-runner.mjs';
import { createRuntime } from '../runtime.mjs';
import { desktop } from '../studio-board/native.mjs';
import { journey } from './journey.mjs';

function source(head) {
  const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], {
    cwd: repo, encoding: 'utf8', timeout: 10_000,
  }).trim();
  assert.equal(git('rev-parse', '--show-toplevel'), repo);
  const branch = git('symbolic-ref', '--short', 'HEAD');
  assert.doesNotMatch(branch, /^(main|master)$/);
  assert.equal(git('rev-parse', 'HEAD'), head);
  assert.equal(git('status', '--porcelain'), '', 'Use a clean, built HQ checkout');
  return { head, branch };
}

async function run([flag, head, output, parent, ...extra]) {
  const rotate = extra.length === 1 && extra[0] === '--rotate';
  assert(flag === '--run' && /^[a-f0-9]{40}$/.test(head) && output === '--evidence' && (!extra.length || rotate)
    && parent && isAbsolute(parent) && resolve(parent) === parent && !contains(repo, parent) && !contains(parent, repo),
    'Usage: node tests/acceptance/studio-updates/run.mjs --run HEAD_SHA --evidence PRIVATE_ABSOLUTE_DIR [--rotate]');
  assert.equal(process.version, 'v24.19.0');
  const directory = await lstat(parent);
  assert(directory.isDirectory() && directory.uid === process.getuid() && !(directory.mode & 0o077),
    'Use a dedicated private evidence directory');
  process.umask(0o077);
  for (const key of Object.keys(process.env)) if (key !== 'PATH') delete process.env[key];
  process.env.GIT_CONFIG_GLOBAL = '/dev/null';
  const problems = await checkPrerequisites(repo, { mode: 'example' });
  if (problems.length) throw new PrerequisiteError(problems);
  const report = {
    schema: 'hq.studio-updates/v1', source: source(head), rotate, node: process.version, platform: process.platform,
    startedAt: new Date().toISOString(), outcome: 'failed', steps: [], launches: [], shots: [], decoded: [],
  };
  const scratchParent = join(repo, '.t3/acceptance-scratch');
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(150_000)]);
  const interrupts = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const cancel = name => controller.abort(name);
  for (const name of interrupts) process.on(name, cancel);
  try {
    const evidence = await openRunnerEvidence({ worktree: repo, parent, scratchParent });
    console.log('Evidence', evidence.directory);
    let runtime, ui;
    try {
      report.freshness = await buildFreshness(repo);
      assert.equal(report.freshness.stale, false, 'Desktop build stale or unknown');
      const inventory = await collectBuildInventory(repo);
      report.buildDigest = inventoryDigest(inventory);
      await evidence.write('build-inventory.json', JSON.stringify(inventory) + '\n');
      signal.throwIfAborted();
      runtime = await createRuntime(scratchParent);
      ui = await desktop({ repo, runtime, size: { width: 1440, height: 900 }, theme: 'light', evidence, report, signal });
      await journey({ ui, root: runtime.root, report, evidence, signal, rotate });
      signal.throwIfAborted();
      report.outcome = 'passed';
    } catch (error) {
      report.error = String(error.stack ?? error).slice(0, 8192);
      console.error(report.error);
      try { if (!signal.aborted) await ui?.shot('failure', { failure: true }); }
      catch (capture) { report.captureError = capture.message; }
    } finally {
      const result = await evidence.finalize({
        report, log: () => report.steps.map(step => step.at + ' ' + step.name).join('\n') + '\n',
        async cleanup() {
          if (!runtime) return;
          report.cleanup = await runtime.close();
          const { rootAbsent, capturedChildrenClosed, remainingChildren } = report.cleanup;
          assert(rootAbsent && capturedChildrenClosed && remainingChildren === 0, 'Incomplete runtime cleanup');
        },
        async verify() {
          assert.deepEqual(source(head), report.source);
          if (report.buildDigest) {
            report.finalBuildDigest = inventoryDigest(await collectBuildInventory(repo));
            assert.equal(report.finalBuildDigest, report.buildDigest, 'Desktop build changed');
          }
          if (controller.signal.aborted) report.outcome = 'cancelled';
          else signal.throwIfAborted();
        },
        primary: () => controller.signal.aborted ? { signal: controller.signal.reason }
          : { code: report.outcome === 'passed' && !signal.aborted ? 0 : 1 },
      });
      if (result.incomplete) console.error(result.diagnostics);
      if (report.cleanupError || report.verificationError) console.error(report.cleanupError, report.verificationError);
      process.exitCode = controller.signal.aborted ? 128 + constants.signals[controller.signal.reason]
        : result.incomplete || signal.aborted ? 1 : result.code;
      console.log('Studio updates', report.outcome, 'exit', process.exitCode);
    }
  } finally {
    for (const name of interrupts) process.off(name, cancel);
  }
}

if (import.meta.main) await run(process.argv.slice(2));
