import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readdir, realpath, stat } from 'node:fs/promises';
import { constants } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { scratchDir, stateDir } from '../../../tools/dev-preview/files.mjs';
import { desktopRenderer } from '../../../tools/dev-preview/prereq.mjs';
import { buildFreshness, startSession, TOOL_REPO as repo } from '../../../tools/dev-preview/session.mjs';
import { contains, identity, resolveDestination } from '../../../tools/storage/admission.mjs';
import { collectBuildInventory, inventoryDigest } from '../build-inventory.mjs';
import { openRunnerEvidence } from '../evidence-runner.mjs';
import { createRuntime } from '../runtime.mjs';
import { controls, diagnosticView, ProductGate } from './browser.mjs';
import { startSite } from './fixture.mjs';
import { journey } from './journey.mjs';
import { completedOutcome, sizes } from './native-checks.mjs';
import { nativeWindow } from './native-window.mjs';
import { connections, verifyDisconnected, workspace } from './readback.mjs';

function options() {
  const { values } = parseArgs({ options: {
    run: { type: 'boolean' }, head: { type: 'string' }, evidence: { type: 'string' },
    theme: { type: 'string', default: 'light' }, width: { type: 'string', default: '1440' },
    'diagnose-occlusion': { type: 'boolean', default: false },
  } });
  assert.ok(values.run && /^[0-9a-f]{40}$/.test(values.head) && values.evidence && isAbsolute(values.evidence)
    && Object.hasOwn(sizes, values.width) && ['light', 'dark'].includes(values.theme),
  'Expected --run --head FULL_SHA --evidence ABSOLUTE_PRIVATE_PARENT [--theme light|dark] [--width 1440|760] [--diagnose-occlusion]');
  assert.equal(process.version, 'v24.19.0', 'Use the pinned Node version');
  assert.equal(process.cwd(), repo, 'Run from this HQ checkout');
  const parent = resolve(values.evidence);
  assert.ok(!contains(repo, parent) && !contains(parent, repo), 'Keep private evidence outside HQ');
  return { head: values.head, parent, theme: values.theme, viewport: sizes[values.width], diagnostic: values['diagnose-occlusion'] };
}

function candidate(head) {
  const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], { cwd: repo, encoding: 'utf8', timeout: 10_000 }).trim();
  assert.equal(git('rev-parse', '--show-toplevel'), repo);
  assert.equal(git('rev-parse', 'HEAD'), head, 'Candidate changed');
  assert.ok(!git('status', '--porcelain'), 'Expected a clean candidate');
  return { head, branch: git('rev-parse', '--abbrev-ref', 'HEAD'), dirty: false };
}

async function privateDirectory(path) {
  assert.equal(await realpath(path), path, 'Expected a canonical directory');
  const info = await stat(path, { bigint: true });
  assert.ok(info.isDirectory() && info.uid === BigInt(process.getuid()) && !(info.mode & 0o077n), 'Expected private, owned directory');
  return identity(info);
}

function detail(error) {
  return String(error?.message ?? error).replace(/wss?:\/\/[^\s"']+/g, '<debugger>').replaceAll(repo, '<HQ>').slice(0, 1600);
}

async function run({ head, parent, theme, viewport, diagnostic }) {
  process.umask(0o077);
  // dev-preview owns userData, HOME and TMPDIR for its child. Do not pass any
  // inherited application settings, proxy overrides, tokens or agent sockets.
  for (const key of Object.keys(process.env)) {
    if (!['PATH', 'LANG', 'LC_ALL', 'LC_CTYPE', 'TZ'].includes(key)) delete process.env[key];
  }
  const started = performance.now();
  const report = {
    schema: 'hq.studio-live/v1', startedAt: new Date().toISOString(), platform: process.platform, node: process.version,
    mode: diagnostic ? 'occlusion-diagnostic-only' : 'native-acceptance',
    head, theme, requestedViewport: viewport, viewport, outcome: 'incomplete', steps: [], actions: [], frames: [], screenshots: [], isolation: [],
  };
  let runtime, session, site, ui, profileId, signal, launchAttempted;
  for (const name of ['SIGINT', 'SIGTERM']) process.on(name, () => { signal ??= name; report.signal = signal; });
  const check = () => {
    if (signal) throw Error('Cancelled by ' + signal);
    if (performance.now() - started > 180_000) throw Error('Journey time budget exceeded');
  };
  const step = async (label, operation) => {
    check();
    const entry = { label, at: new Date().toISOString(), ok: false };
    report.steps.push(entry);
    const start = performance.now();
    try {
      const result = await operation();
      check();
      entry.ok = true;
      return result;
    } finally {
      entry.elapsedMs = Math.round(performance.now() - start);
      console.log(`${entry.ok ? 'OK' : 'STOP'} ${label} (${entry.elapsedMs} ms)`);
    }
  };
  const scratch = scratchDir(repo);
  if ((await resolveDestination(parent)).exists) await privateDirectory(parent);
  const evidence = await openRunnerEvidence({ worktree: repo, parent, scratchParent: stateDir(repo) });
  async function emptyScratch() {
    if ((await resolveDestination(scratch)).exists) {
      assert.deepEqual(await readdir(scratch), [], 'Expected empty dev-preview scratch. No concurrent sessions or stale runs.');
    }
  }
  async function snapshot() {
    const profile = join(session.runtimeRoot, 'profile');
    const current = await privateDirectory(profile);
    profileId ??= current;
    assert.equal(current, profileId, 'Profile changed');
    for (const name of ['service-config.json', 'design-screen-folders.json', 'jones-code/profiles.json']) {
      assert.ok(!existsSync(join(profile, name)), 'Unexpected profile configuration: ' + name);
    }
    assert.equal(await session.eval('location.href.split("#")[0]'), pathToFileURL(desktopRenderer(repo)).href);
    assert.ok(!await session.eval('!!document.querySelector("[data-hqd-sample]")'), 'Unexpected sample workspace');
    const records = await ui.probe(workspace);
    const status = await ui.probe(connections);
    const ledger = await session.ledger();
    report.isolation.push({ step: report.steps.at(-1).label, status, ledger, requests: records.requests,
      outbox: records.outbox, deliveries: records.deliveries });
    verifyDisconnected(status, records, ledger);
    return records;
  }
  async function cleanup() {
    const errors = [];
    report.resources = {};
    for (const [name, handle, root] of [['electron', session, session?.runtimeRoot], ['fixture', runtime, runtime?.root]]) {
      if (!handle) continue;
      try {
        const result = await handle.close();
        report.resources[name] = result;
        assert.ok(result.rootAbsent && result.capturedChildrenClosed && result.remainingChildren === 0 && !existsSync(root),
          'Incomplete runtime cleanup');
      } catch (error) { errors.push(name + ' — ' + detail(error)); }
    }
    if (launchAttempted) await emptyScratch();
    if (errors.length) throw Error(errors.join(' / '));
    report.cleanup = 'complete';
  }
  async function verify() {
    report.elapsedMs = Math.round(performance.now() - started);
    report.finishedAt = new Date().toISOString();
    site?.verify(report.outcome === 'pending-cleanup');
    if (report.buildDigest) assert.equal(inventoryDigest(await collectBuildInventory(repo)), report.buildDigest, 'Build changed');
    if (report.repo) assert.deepEqual(candidate(head), report.repo);
    if (report.outcome === 'pending-cleanup') report.outcome = signal ? 'cancelled' : completedOutcome(report);
  }
  const primary = () => signal ? { code: null, signal } : { code: report.outcome === 'passed' ? 0 : 1, signal: null };
  try {
    console.log('Private evidence', evidence.directory);
    if (diagnostic) console.log('Occlusion diagnostic only. This run cannot qualify native visibility.');
    await step('Check source, build and scratch', async () => {
      if (process.platform !== 'darwin') throw new ProductGate('HQ enables the production native preview only on macOS');
      await privateDirectory(parent);
      report.repo = candidate(head);
      const build = await buildFreshness(repo);
      assert.equal(build.stale, false, 'Missing, stale or unverifiable desktop build');
      report.buildDigest = inventoryDigest(await collectBuildInventory(repo));
      await emptyScratch();
    });
    runtime = await createRuntime(stateDir(repo));
    process.env.HOME = join(runtime.root, 'home');
    await mkdir(process.env.HOME);
    site = await startSite(runtime);
    report.site = { revision: site.revision, requests: site.requests };
    const observer = nativeWindow(report, site, diagnostic);
    await step('Launch isolated unpackaged Electron', async () => {
      await emptyScratch();
      check();
      launchAttempted = true;
      session = await startSession({ repo, mode: 'example', wiki: false, size: viewport, evidenceDir: runtime.root, nativeWindow: observer });
      assert.equal(dirname(session.runtimeRoot), scratch);
      await privateDirectory(session.runtimeRoot);
      assert.deepEqual(session.info.repo, report.repo);
      assert.equal(session.info.build.stale, false);
      assert.equal(session.info.mode, 'example');
      assert.equal(session.info.wiki, false);
      report.electron = session.info.electron;
      assert.ok(report.electron);
      ui = await controls(session, report, evidence, check);
    });
    await journey({ session, ui, runtime, site, report, step, check, snapshot, evidence, observer });
    report.console = await session.errors();
    assert.ok(!report.console.entries.some(e => e.level === 'exception'), 'Unhandled renderer exception');
    report.outcome = 'pending-cleanup';
  } catch (error) {
    report.outcome = signal ? 'cancelled' : error instanceof ProductGate ? 'blocked' : 'failed';
    report.failure = { step: report.steps.at(-1)?.label, message: detail(error) };
    if (ui && !signal) {
      report.diagnostics = {};
      for (const [key, read] of Object.entries({
        view: () => ui.probe(diagnosticView), console: () => session.errors(), records: snapshot,
        screenshot: () => ui.shot('diagnostic', true),
      })) {
        try { report.diagnostics[key] = await read(); }
        catch (problem) { report.diagnostics[key] = { error: detail(problem).slice(0, 300) }; }
      }
    }
    console.error(report.outcome, report.failure, report.diagnostics?.view?.alerts);
  } finally {
    const result = await evidence.finalize({
      report, cleanup, verify, primary,
      log: () => JSON.stringify({ steps: report.steps, console: report.console ?? report.diagnostics?.console }) + '\n',
    });
    if (result.incomplete || result.diagnostics.length) console.error('Evidence incomplete', result.diagnostics);
    console.log(JSON.stringify({ outcome: report.outcome, cleanup: report.cleanup, cleanupError: report.cleanupError,
      verificationError: report.verificationError, evidence: evidence.directory, elapsedMs: report.elapsedMs }));
    process.exitCode = signal ? 128 + constants.signals[signal] : result.incomplete ? 1 : result.code;
  }
}

if (import.meta.main) await run(options());
