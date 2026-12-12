import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { constants } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { parseSize } from '../../../tools/dev-preview/config.mjs';
import { scratchDir } from '../../../tools/dev-preview/files.mjs';
import { desktopRenderer } from '../../../tools/dev-preview/prereq.mjs';
import { buildFreshness, startSession, TOOL_REPO } from '../../../tools/dev-preview/session.mjs';
import { contains } from '../../../tools/storage/admission.mjs';
import { collectBuildInventory, inventoryDigest } from '../build-inventory.mjs';
import { openRunnerEvidence } from '../evidence-runner.mjs';
import { journey } from './journey.mjs';

const usage = 'node tests/acceptance/studio-layout/run.mjs --run HEAD_SHA --evidence PRIVATE_DIR '
  + '[--repo BUILT_CHECKOUT] [--timing | --detail] [--profiles desktop,narrow,reflow] [--desktop 1440x900] [--narrow 760x560] [--reduced-motion]';

function options(args) {
  const string = { type: 'string' };
  const { values, tokens } = parseArgs({ args, tokens: true, options: {
    run: string, evidence: string, repo: string, profiles: string, desktop: string, narrow: string,
    'reduced-motion': { type: 'boolean' }, timing: { type: 'boolean' }, detail: { type: 'boolean' },
  } });
  const { run: head, evidence: parent, repo = TOOL_REPO, profiles = 'desktop,narrow,reflow' } = values;
  const desktop = parseSize(values.desktop ?? '1440x900');
  const narrow = parseSize(values.narrow ?? '760x560');
  const names = profiles.split(',');
  assert(tokens.length === Object.keys(values).length && /^[\da-f]{40}$/.test(head)
    && !(values.timing && values.detail)
    && parent && isAbsolute(parent) && resolve(parent) === parent && resolve(repo) === repo
    && [TOOL_REPO, repo].every(root => !contains(root, parent) && !contains(parent, root))
    && desktop.width >= 1000 && narrow.width < 1000 && names.length === new Set(names).size
    && names.every(name => ['desktop', 'narrow', 'reflow'].includes(name)), usage);
  return { repo, head, parent, timing: values.timing, detail: values.detail, cases: names.map(name => ({
    name, size: name === 'desktop' ? desktop : narrow, theme: name === 'desktop' ? 'light' : 'dark',
    reduced: name !== 'desktop' || Boolean(values['reduced-motion']), textScale: name === 'reflow' ? 2 : 1,
  })) };
}

function source(cwd) {
  const git = (...args) => execFileSync('git', ['--no-optional-locks', ...args], {
    cwd, encoding: 'utf8', timeout: 10_000,
  }).trim();
  assert.equal(git('rev-parse', '--show-toplevel'), cwd);
  const branch = git('symbolic-ref', '--short', 'HEAD');
  assert.doesNotMatch(branch, /^(main|master)$/);
  assert.equal(git('status', '--porcelain'), '', 'Use a clean HQ task checkout');
  return { head: git('rev-parse', 'HEAD'), branch, dirty: false };
}

// startSession can reap stale scratch. This manual run requires exclusive use of an idle checkout.
async function idle(path) {
  try { assert.deepEqual(await readdir(path), [], 'Dev preview scratch is occupied'); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
}

async function profileIdentity(root) {
  const path = join(root, 'profile');
  const st = await lstat(path, { bigint: true });
  assert(st.isDirectory() && st.uid === BigInt(process.getuid()) && !(st.mode & 0o077n));
  await assert.rejects(lstat(join(path, 'service-config.json')), { code: 'ENOENT' });
  return [st.dev, st.ino, st.birthtimeNs].join('/');
}

function summary(report) {
  const lines = [];
  for (const run of report.runs) {
    lines.push([run.name, run.outcome, 'launch', run.launchMs ?? '?', 'ms'].join(' '));
    for (const item of run.views) {
      const times = item.visit
        ? [item.visit, 'invocation to click/usable/stable ms', item.invocationToDispatchMs?.toFixed(1) ?? '-',
          item.firstMs?.toFixed(1) ?? '-', item.stableMs?.toFixed(1) ?? '-', 'click to usable ms', item.dispatchToUsableMs?.toFixed(1) ?? '-']
        : [item.png ?? '-', 'ready/stable ms', item.firstMs ?? '-', item.stableMs ?? '-'];
      lines.push([item.id, ...times, ...(item.notes ?? []), item.error ?? ''].join(' ').trim());
    }
    for (const block of run.blocked) lines.push('Blocked ' + block.group + ' ' + block.reason);
    if (run.console?.length) lines.push('Renderer diagnostics in report.json');
  }
  if (report.error) lines.push(report.error.split('\n')[0]);
  if (report.cleanupError) lines.push(report.cleanupError);
  if (report.verificationError) lines.push(report.verificationError);
  return lines.join('\n') + '\n';
}

async function runMatrix({ repo, head, parent, cases, timing, detail }) {
  assert.equal(process.version, 'v24.19.0');
  process.umask(0o077);
  // Only the CLI process and its children inherit this environment. Dev preview supplies the private home and profile.
  for (const key of Object.keys(process.env)) if (key !== 'PATH') delete process.env[key];
  process.env.GIT_CONFIG_GLOBAL = '/dev/null';
  process.env.GIT_OPTIONAL_LOCKS = '0';
  process.env.LANG = 'en_US.UTF-8';
  process.env.TZ = 'UTC';
  const candidate = source(repo);
  assert.equal(candidate.head, head);
  assert.equal(JSON.parse(await readFile(join(repo, 'package.json'), 'utf8')).name, 'hq');
  const driver = repo === TOOL_REPO ? candidate : source(TOOL_REPO);
  const scratchParent = scratchDir(repo);
  const renderer = pathToFileURL(desktopRenderer(repo)).href;
  const started = performance.now();
  const report = {
    schema: timing ? 'hq.studio-entry-timing/v1' : 'hq.studio-layout/v1', startedAt: new Date().toISOString(), candidate, driver, cases, detail,
    platform: process.platform, node: process.version, outcome: 'failed', runs: [],
  };
  const controller = new AbortController();
  let interrupted;
  const cancel = name => {
    interrupted ??= name;
    controller.abort(new Error('Cancelled by ' + name));
  };
  const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'];
  for (const name of signals) process.on(name, cancel);
  const deadline = setTimeout(() => controller.abort(new Error('Matrix time limit reached')), 240_000);
  const guard = () => controller.signal.throwIfAborted();
  let session, launchPending = false;
  async function close(run) {
    if (!session) {
      if (launchPending) await idle(scratchParent);
      return;
    }
    run.cleanup = await session.close();
    session = undefined;
    assert(run.cleanup.rootAbsent && run.cleanup.capturedChildrenClosed && !run.cleanup.remainingChildren);
    await idle(scratchParent);
  }

  try {
    const owner = await lstat(parent);
    assert(owner.isDirectory() && owner.uid === process.getuid() && !(owner.mode & 0o077), 'Use a private evidence parent');
    guard();
    const evidence = await openRunnerEvidence({ worktree: repo, parent, scratchParent });
    console.log('Evidence', evidence.directory);
    try {
      const lock = JSON.parse(await readFile(join(repo, 'package-lock.json'), 'utf8'));
      report.electron = lock.packages['node_modules/electron'].version;
      const inventory = await collectBuildInventory(repo);
      report.buildDigest = inventoryDigest(inventory);
      await evidence.write('build-inventory.json', JSON.stringify(inventory) + '\n');
      assert.equal((await buildFreshness(repo)).stale, false, 'Rebuild the candidate first');

      for (const spec of cases) {
        guard();
        const run = { ...spec, outcome: 'failed', views: [], keyboard: [], blocked: [], findings: [] };
        report.runs.push(run);
        await idle(scratchParent);
        assert.deepEqual(source(repo), candidate);
        guard();
        const launch = performance.now();
        launchPending = true;
        session = await startSession({ repo, size: spec.size, mode: 'example', wiki: false, launchTimeoutMs: 15_000 });
        launchPending = false;
        run.launchMs = Math.round(performance.now() - launch);
        assert.equal(dirname(session.runtimeRoot), scratchParent);
        const identity = await profileIdentity(session.runtimeRoot);
        const { mode, wiki, electron, build, services, fontFace } = session.info;
        run.session = { mode, wiki, electron, build, services, fontFace };
        assert.deepEqual(session.info.repo, candidate);
        assert.deepEqual([mode, wiki, electron, build.stale], ['example', false, report.electron, false]);
        guard();
        await session.media({ features: {
          'prefers-color-scheme': spec.theme, 'prefers-reduced-motion': spec.reduced ? 'reduce' : 'no-preference',
        } });
        async function capture(item) {
          guard();
          const { file, width, height } = await session.shot('frame', {
            dir: session.runtimeRoot, prefix: false, settle: false,
          });
          assert.deepEqual({ width, height }, spec.size);
          const bytes = await readFile(file);
          const name = spec.name + '-' + item.id + '.png';
          await evidence.write(name, bytes);
          item.png = name;
          item.sha256 = createHash('sha256').update(bytes).digest('hex');
        }
        await journey({ session, run, renderer, capture, guard, timing, detail });
        assert.equal(await profileIdentity(session.runtimeRoot), identity);
        assert.deepEqual(await session.ledger(), { work: [], social: [] });
        run.console = (await session.errors()).entries;
        if (run.console.some(entry => !entry.level.includes('warn'))) run.findings.push('Renderer error');
        guard();
        await close(run);
        run.elapsedMs = Math.round(performance.now() - launch);
        run.outcome = run.blocked.length || run.views.some(item => !item.stable) ? 'incomplete'
          : run.findings.length ? 'review' : 'observed';
        console.log(run.name, run.outcome, run.elapsedMs + 'ms');
      }
      report.outcome = report.runs.some(run => run.outcome === 'incomplete') ? 'incomplete'
        : report.runs.some(run => run.outcome === 'review') ? 'review' : 'observed';
    } catch (error) {
      report.error = String(error.stack ?? error).slice(0, 4096);
      if (session) report.runs.at(-1).console = (await session.errors()).entries;
      console.error(report.error);
    } finally {
      const result = await evidence.finalize({
        report, log: () => summary(report),
        cleanup: () => close(report.runs.at(-1)),
        async verify() {
          assert.deepEqual(source(repo), candidate);
          if (repo !== TOOL_REPO) assert.deepEqual(source(TOOL_REPO), driver);
          if (report.buildDigest) assert.equal(inventoryDigest(await collectBuildInventory(repo)), report.buildDigest);
          report.elapsedMs = Math.round(performance.now() - started);
          if (interrupted) report.outcome = 'cancelled';
          else guard();
        },
        primary: () => interrupted ? { code: null, signal: interrupted }
          : { code: report.outcome === 'observed' ? 0 : 1, signal: null },
      });
      if (result.incomplete) console.error(result.diagnostics);
      if (report.cleanupError || report.verificationError) console.error(report.cleanupError, report.verificationError);
      process.exitCode = interrupted ? 128 + constants.signals[interrupted] : result.incomplete ? 1 : result.code;
      console.log(summary(report), 'Matrix', report.outcome, 'exit', process.exitCode);
    }
  } finally {
    clearTimeout(deadline);
    for (const name of signals) process.off(name, cancel);
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else {
    try { await runMatrix(options(args)); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  }
}
