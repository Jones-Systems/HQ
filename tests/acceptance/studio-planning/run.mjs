// Manual native check after building HQ. Run from the checkout with
// node tests/acceptance/studio-planning/run.mjs --run <absolute-private-evidence-parent>
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { constants } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { buildFreshness } from '../../../tools/dev-preview/session.mjs';
import { checkPrerequisites, PrerequisiteError } from '../../../tools/dev-preview/prereq.mjs';
import { contains } from '../../../tools/storage/admission.mjs';
import { collectBuildInventory, inventoryDigest } from '../build-inventory.mjs';
import { openRunnerEvidence } from '../evidence-runner.mjs';
import { setupFixtures } from '../fixtures/setup.mjs';
import { createRuntime, isolatedEnvironment } from '../runtime.mjs';
import { launchDesktop } from './desktop.mjs';
import { journey, verifyRequests } from './journey.mjs';

const repo = resolve(import.meta.dirname, '../../..');
const [flag, output, ...extra] = process.argv.slice(2);
if (flag !== '--run' || !output || !isAbsolute(output) || extra.length || contains(repo, resolve(output))) {
  throw Error('Pass --run and a private absolute evidence parent outside the HQ checkout');
}
const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], {
  cwd: repo, encoding: 'utf8', timeout: 10_000,
}).trim();
const source = () => ({
  head: git('rev-parse', 'HEAD'), branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
  dirty: Boolean(git('status', '--porcelain')),
});
const scratchParent = join(repo, '.t3/acceptance-scratch');
const report = {
  schema: 'hq.studio-planning/v1', startedAt: new Date().toISOString(), platform: process.platform,
  node: process.version, outcome: 'failed', steps: [], captures: [], observations: {},
  timing: 'Driver wall time per step, including target lookup, CDP input and waits for UI or service confirmation. Polling interval 100 ms. Captures are separate.',
};
const start = performance.now();
let runtime, fixtures, desktop, signal;
let log = '';
const onSignal = name => { signal ??= name; };
process.on('SIGINT', onSignal);
process.on('SIGTERM', onSignal);
const evidence = await openRunnerEvidence({ worktree: repo, parent: join(output, 'studio-planning'), scratchParent });
console.log('Studio planning evidence', evidence.directory);
function checkRunning() {
  if (signal) throw Error(`Cancelled by ${signal}`);
}
async function step(name, action) {
  checkRunning();
  const entry = { name, at: new Date().toISOString(), ok: false };
  report.steps.push(entry);
  const before = performance.now();
  try {
    const result = await action();
    checkRunning();
    entry.ok = true;
    return result;
  } finally {
    entry.elapsedMs = performance.now() - before;
    console.log(name, entry.ok ? 'passed' : 'failed', Math.round(entry.elapsedMs), 'ms');
  }
}

async function cleanup() {
  if (!runtime) { report.cleanup = 'not-started'; return; }
  try {
    await desktop?.stop();
  } finally {
    const result = report.cleanupReadback = await runtime.close();
    assert.ok(result.rootAbsent && result.capturedChildrenClosed && result.remainingChildren === 0,
      'Expected the owned scratch root and all owned processes to be gone');
  }
  report.cleanup = 'passed';
}

function requests() {
  return Object.fromEntries(['work', 'social', 'gallery'].map(key => [key,
    fixtures?.[key]?.ledger.map(({ method, path, status, error }) => ({ method, path, status, error })) ?? [],
  ]));
}

async function verify() {
  report.requests = requests();
  try {
    if (report.outcome === 'passed') verifyRequests(report.requests, report.itemId);
    if (report.buildSha256) {
      assert.equal(inventoryDigest(await collectBuildInventory(repo)), report.buildSha256, 'Compiled app changed');
      assert.deepEqual(source(), report.source, 'Checkout changed');
    }
  } finally {
    report.totalMs = performance.now() - start;
    if (signal) report.outcome = 'cancelled';
  }
}

try {
  await step('Check native prerequisites and fingerprint the build', async () => {
    const problems = await checkPrerequisites(repo, { mode: 'live' });
    if (problems.length) throw new PrerequisiteError(problems);
    report.source = source();
    report.build = await buildFreshness(repo);
    assert.equal(report.build.stale, false, 'Build freshness unknown or source newer than the app');
    const inventory = await collectBuildInventory(repo);
    report.buildSha256 = inventoryDigest(inventory);
    await evidence.write('build-inventory.json', JSON.stringify(inventory, null, 2) + '\n');
  });
  runtime = await createRuntime(scratchParent);
  report.scratch = runtime.root;
  const env = isolatedEnvironment(runtime.root, { PATH: process.env.PATH });
  await step('Start synthetic Wiki, Planner and Social fixtures', async () => {
    for (const dir of ['home', 'config', 'cache', 'tmp', 'profile']) await mkdir(join(runtime.root, dir));
    await setupFixtures(runtime, repo, env.HQ_USER_DATA_DIR, {
      scenarios: true, recovery: true, localFolders: false, observe: value => { fixtures = value; },
    });
    report.wikiCommits = fixtures.wiki.commits;
    for (const fixture of [fixtures.work, fixtures.social]) assert.match(fixture.origin, /^http:\/\/127\.0\.0\.1:\d+$/);
  });
  await step('Launch built HQ and wait for the shell', async () => {
    desktop = await launchDesktop({
      repo, runtime, env, report, evidence, checkRunning,
      appendLog: chunk => { log = (log + chunk).slice(-16_000); },
    });
  });
  await journey(desktop, fixtures, report, step);
  report.outcome = 'passed';
} catch (error) {
  report.error = error.stack;
  console.error(report.error);
  if (desktop && !signal) {
    try { report.lastView = await desktop.diagnostics(); }
    catch (failure) { report.viewError = failure.message; }
    try { await desktop.capture('failure'); }
    catch (failure) { report.captureError = failure.message; }
  }
} finally {
  report.requests = requests();
  const primary = () => signal ? { code: null, signal } : { code: report.outcome === 'passed' ? 0 : 1, signal: null };
  try {
    const result = await evidence.finalize({
      report, cleanup, verify, primary, log: () => log + '\n' + (fixtures?.work?.log ?? ''),
    });
    console.log(JSON.stringify({
      outcome: report.outcome, cleanup: report.cleanup, cleanupError: report.cleanupError,
      verificationError: report.verificationError, evidence: evidence.directory, result,
    }));
    process.exitCode = signal ? 128 + constants.signals[signal] : result.code;
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
  }
}
