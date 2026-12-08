import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { globSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  commandsFor, DEFAULT_SECTION_SECONDS, main, planBatches, runSections, runSectionsConcurrently, SECTION_SECONDS, sectionConcurrency,
  spawnToFile, startOrder,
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

test('the hosted batch job runs sections in a bounded pool of two', () => {
  const job = workflow.split('\n  section:\n')[1].split('\n  sections:\n')[0];
  assert.match(job, /\n      HQD_SECTION_CONCURRENCY: '2'\n/);
  assert.equal(sectionConcurrency({}), 1);
  assert.equal(sectionConcurrency({ HQD_SECTION_CONCURRENCY: '2' }), 2);
  for (const raw of ['0', '-1', '1.5', '2x', '', '9']) assert.throws(() => sectionConcurrency({ HQD_SECTION_CONCURRENCY: raw }));
});

test('start order is a deterministic longest-first permutation with a default for unknown sections', () => {
  const order = startOrder(sections);
  assert.deepEqual(order, startOrder(sections));
  assert.deepEqual(order.map(section => section.id).sort(), sections.map(section => section.id).sort());
  const weights = order.map(section => SECTION_SECONDS[section.id] ?? DEFAULT_SECTION_SECONDS);
  assert.deepEqual(weights, [...weights].sort((a, b) => b - a));
  assert.deepEqual(order.slice(0, 3).map(section => section.id), ['design-store', 'app-storage', 'app']);
  const unknown = { ...sections.find(section => section.id === 'flows'), id: 'zz-new' };
  const withUnknown = startOrder([...sections, unknown]).map(section => section.id);
  assert.ok(withUnknown.includes('zz-new'));
  assert.ok(Object.values(SECTION_SECONDS).some(seconds => seconds < DEFAULT_SECTION_SECONDS));
});

function fakePool(fail = () => false) {
  let inFlight = 0;
  const state = { maxInFlight: 0, calls: [] };
  state.run = async (command, file) => {
    inFlight += 1;
    state.maxInFlight = Math.max(state.maxInFlight, inFlight);
    const count = state.calls.push({ command, file });
    await new Promise(resolve => setTimeout(resolve, 2));
    inFlight -= 1;
    return fail(command, count) || { status: 0 };
  };
  return state;
}

test('pooled sections keep each exact serial command sequence, the bound and complete coverage', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'hqd-pool-test-'));
  try {
    for (const concurrency of [1, 2, 3]) {
      const pool = fakePool();
      const lines = [];
      assert.equal(await runSectionsConcurrently(sections, concurrency, { run: pool.run, log: line => lines.push(line), scratch }), 0);
      assert.ok(pool.maxInFlight <= concurrency);
      if (concurrency > 1) assert.ok(pool.maxInFlight > 1);
      for (const section of sections) {
        const own = pool.calls.filter(call => call.file.endsWith(`/${section.id}.log`)).map(call => call.command);
        assert.deepEqual(own, commandsFor(section));
        assert.equal(lines.filter(line => line === `::group::Design section (${section.id})`).length, 1);
      }
      assert.equal(lines.filter(line => line === '::endgroup::').length, sections.length);
    }
    assert.deepEqual(globSync(join(scratch, '*')), [], 'per-run log directories are removed');
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});

test('a pooled section failure skips only its later commands and fails the batch; signals fail closed', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'hqd-pool-test-'));
  try {
    const failing = sections.find(section => section.id === 'annotations');
    const pool = fakePool(command => command.env?.NODE_GLOB === failing.nodeGlob && { status: 7 });
    const lines = [];
    assert.equal(await runSectionsConcurrently(sections, 2, { run: pool.run, log: line => lines.push(line), scratch }), 1);
    for (const section of sections) {
      const own = pool.calls.filter(call => call.file.endsWith(`/${section.id}.log`)).map(call => call.command);
      assert.deepEqual(own, section === failing ? commandsFor(section).slice(0, 2) : commandsFor(section));
    }
    assert.ok(lines.includes('::error::annotations: bash failed (7)'));
    const spawnError = fakePool(() => ({ error: new Error('spawn failed'), status: null }));
    assert.equal(await runSectionsConcurrently(sections.slice(0, 2), 2, { run: spawnError.run, log: () => {}, scratch }), 1);
    const signalled = fakePool((command, count) => count === 1 && { signal: 'SIGTERM', status: null });
    await assert.rejects(runSectionsConcurrently(sections, 2, { run: signalled.run, log: () => {}, scratch }), /SIGTERM/);
    assert.equal(new Set(signalled.calls.map(call => call.file)).size, 2, 'no new section starts after a signal');
    await assert.rejects(runSectionsConcurrently(sections, 0, { run: pool.run, log: () => {}, scratch }));
    assert.deepEqual(globSync(join(scratch, '*')), []);
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});

test('a pooled command shares one descriptor for stdout and stderr and replays it inside its group', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'hqd-pool-test-'));
  try {
    const file = join(scratch, 'out.log');
    const result = await spawnToFile({ command: 'bash', args: ['-c', 'echo one; echo two >&2; echo "$HQD_X"; exit 3'], env: { HQD_X: 'three' } }, file);
    assert.deepEqual(result, { status: 3, signal: null });
    assert.equal(readFileSync(file, 'utf8'), 'one\ntwo\nthree\n');
    assert.equal((await spawnToFile({ command: join(scratch, 'missing'), args: [] }, file)).error?.code, 'ENOENT');
    const lines = [];
    const section = sections.find(candidate => candidate.id === 'flows');
    const run = (command, out) => spawnToFile({ command: 'bash', args: ['-c', `echo ran ${command.command.split('/').pop()}`] }, out);
    assert.equal(await runSectionsConcurrently([section], 2, { run, log: line => lines.push(line), scratch }), 0);
    assert.equal(lines[0], '::group::Design section (flows)');
    assert.equal(lines[1], 'ran tsc\nran bash');
    assert.match(lines[2], /^Design section \(flows\) finished in \d+\.\ds$/);
    assert.equal(lines.at(-1), '::endgroup::');
  } finally { rmSync(scratch, { recursive: true, force: true }); }
});
