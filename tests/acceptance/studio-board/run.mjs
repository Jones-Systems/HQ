import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { constants } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parseSize, THEMES } from '../../../tools/dev-preview/config.mjs';
import { checkPrerequisites, formatProblems } from '../../../tools/dev-preview/prereq.mjs';
import { buildFreshness } from '../../../tools/dev-preview/session.mjs';
import { contains } from '../../../tools/storage/admission.mjs';
import { collectBuildInventory, inventoryDigest } from '../build-inventory.mjs';
import { openRunnerEvidence } from '../evidence-runner.mjs';
import { createRuntime } from '../runtime.mjs';
import { journey } from './journey.mjs';
import { desktop } from './native.mjs';

const usage = 'node tests/acceptance/studio-board/run.mjs --evidence ABSOLUTE_DIR '
  + '[--size 1440x900|760x560] [--theme light|dark] [--edit|--review|--visual|--direct]';
const repo = resolve(fileURLToPath(new URL('../../../', import.meta.url)));

function options(args) {
  const string = { type: 'string' };
  const flag = { type: 'boolean' };
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    evidence: string, size: string, theme: string, edit: flag, review: flag, visual: flag, direct: flag,
  } });
  const { evidence: parent, size = '1440x900', theme = 'light' } = values;
  const modes = ['edit', 'review', 'visual', 'direct'].filter(mode => values[mode]);
  if (!parent || !isAbsolute(parent) || resolve(parent) !== parent || contains(repo, parent)
    || contains(parent, repo) || tokens.length !== Object.keys(values).length || modes.length > 1
    || !['1440x900', '760x560'].includes(size) || !THEMES.includes(theme)) throw new Error(usage);
  return { parent, size: parseSize(size), theme, mode: modes[0] ?? 'acceptance' };
}

function source() {
  const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], {
    cwd: repo, encoding: 'utf8', timeout: 15_000,
  }).trim();
  assert.equal(git('rev-parse', '--show-toplevel'), repo);
  assert(!git('status', '--porcelain'), 'Use a clean built checkout');
  return { head: git('rev-parse', 'HEAD'), branch: git('rev-parse', '--abbrev-ref', 'HEAD') };
}

async function run({ parent, size, theme, mode }) {
  const review = mode === 'review';
  const report = {
    schema: `hq.studio-board-${mode}/v1`,
    startedAt: new Date().toISOString(),
    platform: process.platform, node: process.version, size, theme,
    steps: [], launches: [], fits: [], decoded: [], shots: [], outcome: 'failed',
  };
  const started = performance.now();
  const scratchParent = join(repo, '.t3/acceptance-scratch');
  const controller = new AbortController();
  const { signal } = controller;
  let runtime, ui, interrupted, reviewTrial;
  const cancel = name => {
    interrupted ??= name;
    controller.abort(new Error('Interrupted by ' + name));
  };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  const deadline = setTimeout(() => controller.abort(new Error('Journey exceeded three minutes')), 180_000);
  for (const name of signals) process.on(name, cancel);

  async function step(name, action) {
    signal.throwIfAborted();
    const start = performance.now();
    const entry = { name, outcome: 'failed' };
    report.steps.push(entry);
    try {
      const value = await action();
      signal.throwIfAborted();
      entry.outcome = 'passed';
      return value;
    } finally {
      entry.ms = Math.round(performance.now() - start);
      console.log(entry.outcome, name, entry.ms + 'ms');
    }
  }

  try {
    // Admission precedes scratch. Preserve the writer for diagnostics even
    // when an interrupt has stopped the journey.
    const evidence = await openRunnerEvidence({ worktree: repo, parent, scratchParent });
    console.log('Evidence', evidence.directory);
    try {
      await step('Check clean source and built desktop', async () => {
        report.source = source();
        const problems = await checkPrerequisites(repo, { mode: review ? 'live' : 'example' });
        if (problems.length) throw new Error(formatProblems(problems));
        report.freshness = await buildFreshness(repo);
        assert.equal(report.freshness.stale, false, 'Desktop build freshness is stale or unknown');
        const inventory = await collectBuildInventory(repo);
        report.buildDigest = inventoryDigest(inventory);
        await evidence.write('build-inventory.json', JSON.stringify(inventory, null, 2) + '\n');
      });
      runtime = await createRuntime(scratchParent);
      if (review) {
        const { startReview } = await import('./review.mjs');
        reviewTrial = await step('Start an empty, isolated Planner', () => startReview(runtime, repo, report, signal));
      }
      ui = await desktop({ repo, runtime, size, theme, evidence, report, signal, plannerOrigin: reviewTrial?.origin });
      let selected = reviewTrial?.journey ?? journey;
      if (mode === 'edit') selected = (await import('./edit.mjs')).editJourney;
      if (mode === 'visual') selected = (await import('./visual.mjs')).visualJourney;
      if (mode === 'direct') selected = (await import('./direct.mjs')).directJourney;
      await selected({ ui, root: runtime.root, report, step, evidence });
      signal.throwIfAborted();
      report.outcome = 'passed';
    } catch (error) {
      report.error = String(error.stack ?? error).slice(0, 8192);
      console.error(report.error);
      try { await ui?.shot('failure', { failure: true }); }
      catch (capture) { report.failureScreenshotError = capture.message; }
    }
    reviewTrial?.record();
    const result = await evidence.finalize({
      report,
      log: () => report.steps.map(s => [s.outcome, s.ms + 'ms', s.name].join(' ')).join('\n') + '\n',
      cleanup: async () => {
        if (!runtime) return;
        const receipt = report.cleanup = await runtime.close();
        assert(receipt.rootAbsent && receipt.capturedChildrenClosed && receipt.remainingChildren === 0);
      },
      verify: async () => {
        // Capture late and rejected attempts through shutdown, even on interruption.
        reviewTrial?.record();
        if (report.source) assert.deepEqual(source(), report.source);
        if (report.buildDigest) {
          report.finalBuildDigest = inventoryDigest(await collectBuildInventory(repo));
          assert.equal(report.finalBuildDigest, report.buildDigest, 'Desktop build changed during the journey');
        }
        report.elapsedMs = Math.round(performance.now() - started);
        if (interrupted) report.outcome = 'cancelled';
        else signal.throwIfAborted();
        reviewTrial?.verify();
      },
      primary: () => interrupted ? { code: null, signal: interrupted }
        : { code: report.outcome === 'passed' && !signal.aborted ? 0 : 1, signal: null },
    });
    if (result.incomplete) console.error('Incomplete evidence', result.diagnostics);
    if (report.cleanupError || report.verificationError) console.error(report.cleanupError, report.verificationError);
    process.exitCode = interrupted ? 128 + constants.signals[interrupted]
      : result.incomplete || signal.aborted ? 1 : result.code;
    console.log('Studio board', report.outcome, 'exit', process.exitCode);
  } finally {
    clearTimeout(deadline);
    for (const name of signals) process.off(name, cancel);
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else {
    try { await run(options(args)); }
    catch (error) {
      console.error(error.message);
      process.exitCode = 1;
    }
  }
}
