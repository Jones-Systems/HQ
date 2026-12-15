import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, globSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  commandSlotPlan, commandsFor, executeAsync, main, orderSectionsForExecution, planBatches, resolveConcurrency, runSections, runSectionsAsync, waitForProcessGroupGone,
} from './design-sections.mjs';

const workflow = readFileSync(new URL('../../.github/workflows/design-sections.yml', import.meta.url), 'utf8');
const inventory = workflow.split('  HQD_INVENTORY: |\n')[1].split('\njobs:')[0].trim().split('\n').map(line => line.trim().split('|'));
const sections = inventory.map(([id, dir, cwd, node, config, , , build]) => ({
  id, dir, nodeCwd: node === '-' ? '' : cwd === 'root' ? '.' : dir,
  nodeGlob: node === '-' ? '' : cwd === 'root' ? `${dir}/${node}` : node,
  vitestConfig: config === '-' ? '' : `${dir}/${config}`,
  viteBuild: build === '-' ? '' : build,
}));

test('each supported batch count assigns the complete inventory exactly once, deterministically', () => {
  for (const count of [1, 2, 4, 20]) {
    const planned = planBatches(sections, count);
    assert.equal(planned.length, count);
    assert.ok(planned.every(batch => batch.sections.length > 0));
    assert.deepEqual(planned, planBatches(sections, count));
    const ids = planned.flatMap(batch => batch.sections.map(section => section.id));
    assert.equal(new Set(ids).size, sections.length);
    assert.deepEqual(ids.sort(), sections.map(section => section.id).sort());
  }
});

test('invalid, empty and duplicate selections and invalid batch counts fail closed', () => {
  for (const count of [0, -1, 1.5, NaN, Infinity, 21, '2']) assert.throws(() => planBatches(sections, count));
  for (const selection of [[], null, [sections[0], sections[0]], [{ ...sections[0], nodeCwd: '/tmp' }], [{ ...sections[0], dir: '../escape' }]]) {
    assert.throws(() => planBatches(selection));
  }
  assert.throws(() => main(['unknown'], { HQD_SECTIONS: JSON.stringify(sections) }));
  assert.throws(() => main(['plan'], { HQD_SECTIONS: JSON.stringify(sections), HQD_BATCH_COUNT: '2x' }));
});

test('inventory retains complete disjoint file coverage including nested discovery and build', () => {
  const claimed = inventory.flatMap(([, dir, , node, , , vitest]) => [node, vitest].filter(glob => glob !== '-').flatMap(glob => globSync(`${dir}/${glob}`)));
  const disk = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).trim().split('\n')
    .filter(path => /^(modules\/design\/|packages\/design-)/.test(path) && /\.(test|spec)\.[cm]?[jt]sx?$/.test(path));
  assert.equal(new Set(claimed).size, claimed.length);
  assert.deepEqual(claimed.sort(), [...new Set(disk)].sort());
  assert.equal(sections.find(section => section.id === 'discovery').nodeGlob, 'modules/design/discovery/test/**/*.test.ts');
  const builds = sections.flatMap(commandsFor).filter(command => command.command === 'node_modules/.bin/vite');
  assert.deepEqual(builds, [{ command: 'node_modules/.bin/vite', args: ['build', '--config', 'modules/design/preview/vite.config.ts'] }]);
});

test('commands preserve per-section tsconfig, cwd, shell glob, Vitest configs and serial Node semantics', () => {
  for (const section of sections) {
    const commands = commandsFor(section);
    assert.deepEqual(commands[0], { command: 'node_modules/.bin/tsc', args: ['-p', `${section.dir}/tsconfig.json`] });
    if (section.nodeGlob) {
      assert.deepEqual(commands[1].env, { NODE_CWD: section.nodeCwd, NODE_GLOB: section.nodeGlob });
      assert.match(commands[1].args[1], /shopt -s globstar nullglob/);
      assert.match(commands[1].args[1], /node --test --test-concurrency=1 "\$\{files\[@\]\}"/);
      assert.match(commands[1].args[1], /no files match/);
    }
    if (section.vitestConfig) assert.ok(commands.some(command => command.command === 'node_modules/.bin/vitest' && command.args.join(' ') === `run --config ${section.vitestConfig}`));
  }
});

test('section failure skips its later commands but other sections still execute and batch fails', () => {
  const selected = [sections.find(section => section.id === 'annotations'), sections.find(section => section.id === 'preview')];
  const calls = [];
  const status = runSections(selected, command => {
    calls.push(command);
    return { status: calls.length === 2 ? 7 : 0 };
  }, () => {});
  assert.equal(status, 1);
  assert.deepEqual(calls, [...commandsFor(selected[0]).slice(0, 2), ...commandsFor(selected[1])]);
  assert.equal(runSections(selected, () => ({ status: 0 }), () => {}), 0);
  assert.equal(runSections(selected, () => ({ error: new Error('spawn failed'), status: null }), () => {}), 1);
  assert.throws(() => runSections(selected, () => ({ signal: 'SIGTERM' }), () => {}), /SIGTERM/);
});

test('CLI planner writes usable batches and rejects bad input with nonzero exit', () => {
  const scratch = mkdtempSync(join(tmpdir(), 'hqd-planner-test-'));
  try {
    const output = join(scratch, 'output');
    writeFileSync(output, '');
    const runner = new URL('./design-sections.mjs', import.meta.url);
    const invoke = (selection, count) => spawnSync(process.execPath, [runner.pathname, 'plan'], {
      encoding: 'utf8', env: { ...process.env, HQD_SECTIONS: JSON.stringify(selection), HQD_BATCH_COUNT: count, GITHUB_OUTPUT: output },
    });
    assert.equal(invoke(sections, '4').status, 0);
    assert.deepEqual(JSON.parse(readFileSync(output, 'utf8').trim().slice('batches='.length)), planBatches(sections, 4));
    assert.equal(invoke(sections, '0').status, 1);
    assert.equal(invoke([], '1').status, 1);
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});

test('concurrency resolution, execution ordering and Vitest slot budgeting fail closed and avoid oversubscription', () => {
  assert.equal(resolveConcurrency({}, 1), 1);
  assert.equal(resolveConcurrency({}, 4), 4);
  assert.equal(resolveConcurrency({}, 12), 4);
  assert.equal(resolveConcurrency({ HQD_CONCURRENCY: '2' }, 12), 2);
  for (const bad of ['0', '-1', '2x', '1.5']) {
    assert.throws(() => resolveConcurrency({ HQD_CONCURRENCY: bad }, 4), /invalid concurrency/);
  }
  const ordered = orderSectionsForExecution(sections);
  assert.equal(ordered[0].id, 'app');
  assert.deepEqual(ordered.map(s => s.id).sort(), sections.map(s => s.id).sort());

  const app = sections.find(s => s.id === 'app');
  const canvas = sections.find(s => s.id === 'canvas');
  const appVitest = commandsFor(app).find(c => c.command === 'node_modules/.bin/vitest');
  const canvasVitest = commandsFor(canvas).find(c => c.command === 'node_modules/.bin/vitest');
  assert.deepEqual(commandSlotPlan(app, appVitest, 1), { slots: 1, command: appVitest });
  const appPlan4 = commandSlotPlan(app, appVitest, 4);
  assert.equal(appPlan4.slots, 2);
  assert.deepEqual(appPlan4.command.args.slice(-2), ['--maxWorkers', '2']);
  const canvasPlan4 = commandSlotPlan(canvas, canvasVitest, 4);
  assert.equal(canvasPlan4.slots, 2);
  assert.deepEqual(canvasPlan4.command.args.slice(-2), ['--maxWorkers', '2']);
  // Original commandsFor args stay untouched.
  assert.equal(appVitest.args.includes('--maxWorkers'), false);
});

test('async batch execution bounds total slots, isolates scratch dirs, groups output cleanly and handles failures/signals', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'hqd-async-test-'));
  try {
    const selected = ['app', 'canvas', 'annotations', 'preview'].map(id => sections.find(s => s.id === id));
    let activeSlots = 0;
    let peakSlots = 0;
    const seenTmps = new Set();
    const events = [];
    const status = await runSectionsAsync(selected, {
      concurrency: 4,
      baseTempDir: scratch,
      log: line => events.push(line),
      write: text => events.push(text),
      run: async (command, env, { section, slots }) => {
        activeSlots += slots;
        peakSlots = Math.max(peakSlots, activeSlots);
        assert.equal(env.TMPDIR, env.TMP);
        assert.equal(env.TMPDIR, env.TEMP);
        assert.ok(existsSync(env.TMPDIR));
        seenTmps.add(env.TMPDIR);
        await new Promise(resolve => setTimeout(resolve, 5));
        activeSlots -= slots;
        if (section.id === 'annotations' && command.command === 'bash') {
          return { status: 9, signal: null, output: 'annotations-node-fail\n' };
        }
        return { status: 0, signal: null, output: `${section.id}:${command.command}\n` };
      },
    });
    assert.equal(status, 1);
    assert.ok(peakSlots > 1 && peakSlots <= 4, `expected bounded parallelism <= 4, got ${peakSlots}`);
    assert.equal(seenTmps.size, selected.length, 'each section gets one distinct scratch dir');
    assert.deepEqual(readdirSync(scratch), [], 'all per-section scratch dirs cleaned up');
    // Output groups must be non-interleaved (every ::group:: immediately balanced by ::endgroup:: before next group).
    let openGroup = null;
    for (const line of events) {
      if (line.startsWith('::group::')) {
        assert.equal(openGroup, null, `interleaved group: ${line} while ${openGroup} open`);
        openGroup = line;
      } else if (line === '::endgroup::') {
        assert.notEqual(openGroup, null);
        openGroup = null;
      }
    }
    assert.equal(openGroup, null);
    assert.ok(events.some(line => line.includes('::error::annotations: bash failed (9)')));
    assert.ok(events.every(line => !line.includes('annotations:node_modules/.bin/vitest')), 'failed section skipped later commands');
    assert.ok(events.some(line => line.includes('preview:node_modules/.bin/vite')), 'other sections still ran to completion');

    // Signal termination aborts peers cleanly and leaves zero scratch dirs.
    await assert.rejects(runSectionsAsync(selected, {
      concurrency: 4,
      baseTempDir: scratch,
      log: () => {},
      write: () => {},
      run: async (_command, _env, { section, signal }) => {
        if (section.id === 'app') return { status: null, signal: 'SIGTERM', output: '' };
        await new Promise(resolve => {
          if (signal.aborted) return resolve();
          signal.addEventListener('abort', resolve, { once: true });
        });
        return { status: 0, signal: null, output: '' };
      },
    }), /app: terminated by SIGTERM/);
    assert.deepEqual(readdirSync(scratch), [], 'scratch dirs cleaned up after signal abort');

    // Parent SIGTERM terminates a leader that exits promptly AND its surviving SIGTERM-ignoring grandchild (inheriting stdout/stderr) via SIGKILL escalation, then cleans scratch.
    const signals = new EventEmitter();
    const pidFile = join(scratch, 'grandchild.pid');
    const readyFile = join(scratch, 'grandchild.ready');
    const grandScript = `
      const { writeFileSync } = require('node:fs');
      process.on('SIGTERM', () => {});
      writeFileSync(${JSON.stringify(pidFile)}, String(process.pid));
      writeFileSync(${JSON.stringify(readyFile)}, 'ready');
      setTimeout(() => {}, 60000);
    `;
    const spawnTreeScript = `
      const { spawn } = require('node:child_process');
      spawn(process.execPath, ['-e', ${JSON.stringify(grandScript)}], { stdio: 'inherit' });
      process.on('SIGTERM', () => process.exit(0));
      setTimeout(() => {}, 60000);
    `;
    const runPromise = runSectionsAsync(selected.slice(0, 2), {
      concurrency: 2,
      baseTempDir: scratch,
      signalTarget: signals,
      killGraceMs: 120,
      log: () => {},
      write: () => {},
      run: (command, env, opts) => {
        if (opts.section.id === selected[0].id && command.command === 'node_modules/.bin/tsc') {
          return executeAsync({ command: process.execPath, args: ['-e', spawnTreeScript] }, env, opts);
        }
        return Promise.resolve({ status: 0, signal: null, output: '' });
      },
    });
    const deadline = Date.now() + 5000;
    while (!existsSync(readyFile) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 10));
    assert.ok(existsSync(readyFile), 'grandchild installed SIGTERM handler and became ready');
    const grandPid = Number(readFileSync(pidFile, 'utf8').trim());
    assert.ok(grandPid > 0);
    signals.emit('SIGTERM');
    await assert.rejects(runPromise, /batch terminated by SIGTERM/);
    // Grandchild must already be gone by the time runSectionsAsync rejects (before scratch removal).
    assert.throws(() => process.kill(grandPid, 0), { code: 'ESRCH' }, 'grandchild must not survive runSectionsAsync settlement');
    assert.equal(signals.listenerCount('SIGTERM'), 0, 'parent signal listeners removed');
    assert.equal(signals.listenerCount('SIGINT'), 0, 'parent signal listeners removed');
    rmSync(pidFile, { force: true });
    rmSync(readyFile, { force: true });
    assert.deepEqual(readdirSync(scratch), [], 'all section scratch dirs removed after parent signal');

    // Independent leader exit (without parent abort) must terminate a surviving grandchild holding inherited stdout/stderr open rather than waiting for close.
    const orphanPidFile = join(scratch, 'orphan.pid');
    const orphanReadyFile = join(scratch, 'orphan.ready');
    const orphanGrandScript = `
      const { writeFileSync } = require('node:fs');
      process.on('SIGTERM', () => {});
      writeFileSync(${JSON.stringify(orphanPidFile)}, String(process.pid));
      writeFileSync(${JSON.stringify(orphanReadyFile)}, 'ready');
      setTimeout(() => {}, 60000);
    `;
    const independentLeaderScript = `
      const { spawn } = require('node:child_process');
      const { existsSync } = require('node:fs');
      spawn(process.execPath, ['-e', ${JSON.stringify(orphanGrandScript)}], { stdio: 'inherit' });
      const wait = () => {
        if (existsSync(${JSON.stringify(orphanReadyFile)})) process.exit(1);
        setTimeout(wait, 10);
      };
      wait();
    `;
    const startedOrphan = Date.now();
    const orphanResult = await executeAsync(
      { command: process.execPath, args: ['-e', independentLeaderScript] },
      {},
      { killGraceMs: 80, killVerifyMs: 500 },
    );
    const orphanElapsed = Date.now() - startedOrphan;
    assert.equal(orphanResult.status, 1);
    assert.equal(orphanResult.error, undefined);
    assert.ok(orphanElapsed < 4000, `independent leader exit should terminate inherited-stdio grandchild promptly, took ${orphanElapsed}ms`);
    const orphanPid = Number(readFileSync(orphanPidFile, 'utf8').trim());
    assert.ok(orphanPid > 0);
    assert.throws(() => process.kill(orphanPid, 0), { code: 'ESRCH' }, 'inherited-stdio grandchild must be gone on settlement');
    rmSync(orphanPidFile, { force: true });
    rmSync(orphanReadyFile, { force: true });

    // Post-KILL verification must stay bounded and fail explicitly when cessation cannot be established (surviving group or EPERM).
    let sigkills = 0;
    const stuckCheck = await waitForProcessGroupGone(
      { pid: 999999 },
      Date.now(),
      {
        killVerifyMs: 40,
        pollIntervalMs: 10,
        probeGroup: () => ({ state: 'alive' }),
        terminate: (_child, sig) => { if (sig === 'SIGKILL') sigkills++; return true; },
      },
    );
    assert.equal(stuckCheck.ok, false);
    assert.equal(sigkills, 1);
    assert.match(stuckCheck.error.message, /survived SIGKILL verification window/);

    let epermPolls = 0;
    const epermCheck = await waitForProcessGroupGone(
      { pid: 999999 },
      Date.now() + 1000,
      {
        killVerifyMs: 100,
        pollIntervalMs: 10,
        probeGroup: () => { epermPolls++; return { state: 'error', code: 'EPERM' }; },
        terminate: () => true,
      },
    );
    assert.equal(epermCheck.ok, false);
    assert.equal(epermPolls, 1, 'EPERM must fail immediately without spinning');
    assert.match(epermCheck.error.message, /EPERM/);

    // Live-leader cancellation with unkillable/unverified termination settles within killGraceMs + killVerifyMs without waiting for exit.
    const stuckController = new AbortController();
    let capturedChild = null;
    const stuckStarted = Date.now();
    const stuckRun = executeAsync(
      { command: process.execPath, args: ['-e', 'process.on("SIGTERM", () => {}); setTimeout(() => {}, 60000);'] },
      {},
      {
        signal: stuckController.signal,
        killGraceMs: 40,
        killVerifyMs: 40,
        probeGroup: () => ({ state: 'alive' }),
        terminate: child => { capturedChild = child; return true; },
      },
    );
    await new Promise(resolve => setTimeout(resolve, 25));
    stuckController.abort();
    const stuckResult = await stuckRun;
    const stuckElapsed = Date.now() - stuckStarted;
    if (capturedChild?.pid) {
      try { process.kill(-capturedChild.pid, 'SIGKILL'); } catch { /* already gone */ }
    }
    assert.ok(stuckResult.error, 'stuck live leader must surface explicit cleanup error');
    assert.match(stuckResult.error.message, /survived SIGKILL verification window/);
    assert.ok(stuckElapsed < 2000, `live-leader cancellation should settle within bounded deadlines, took ${stuckElapsed}ms`);

    // Worker exception (e.g. ENOSPC or thrown runner error) must abort peer workers and await their settlement before rejecting or removing signal listeners.
    const crashSignals = new EventEmitter();
    let peerAborted = false;
    let peerSettled = false;
    let startedAfterCrash = 0;
    let crashTriggered = false;
    await assert.rejects(runSectionsAsync(selected, {
      concurrency: 2,
      baseTempDir: scratch,
      signalTarget: crashSignals,
      log: () => {},
      write: () => {},
      run: async (_command, _env, { section, signal }) => {
        if (crashTriggered) { startedAfterCrash++; }
        if (section.id === selected[0].id) {
          await new Promise(resolve => {
            if (signal.aborted) { peerAborted = true; return resolve(); }
            signal.addEventListener('abort', () => {
              peerAborted = true;
              setTimeout(() => { peerSettled = true; resolve(); }, 30);
            }, { once: true });
          });
          // Returning SIGTERM from an aborted peer must not mask the originating worker exception.
          return { status: null, signal: 'SIGTERM', output: '' };
        }
        crashTriggered = true;
        throw new Error('simulated ENOSPC');
      },
    }), /simulated ENOSPC/);
    assert.equal(peerAborted, true, 'peer worker must be aborted on sibling exception');
    assert.equal(peerSettled, true, 'peer worker must finish settling before runSectionsAsync rejects');
    assert.equal(startedAfterCrash, 0, 'no further commands should start after worker exception');
    assert.equal(crashSignals.listenerCount('SIGTERM'), 0, 'parent signal listeners removed after settlement');
    assert.deepEqual(readdirSync(scratch), [], 'all section scratch dirs cleaned up after worker exception');
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
