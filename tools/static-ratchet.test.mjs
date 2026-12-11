// Contract tests for tools/static-ratchet.mjs. The real repository must pass
// against its committed, exact baseline; every rule must catch a planted
// violation in a disposable tree; comments, strings, templates, regexes and
// JSX text must never count; the baseline must fail closed; --json must be
// deterministic; and mutating the checker must make these scenarios fail.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import * as ratchet from './static-ratchet.mjs';

const script = fileURLToPath(new URL('./static-ratchet.mjs', import.meta.url));
const repo = fileURLToPath(new URL('..', import.meta.url));
const BASELINE = 'tools/static-ratchet-baseline.json';
const FILLER = { 'tools/clean.mjs': 'export const clean = true;\n' };

const lines = (...parts) => `${parts.join('\n')}\n`;

function withTemp(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-static-ratchet-'));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function withTempAsync(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hq-static-ratchet-mutants-'));
  try {
    return await fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function writeTree(root, files) {
  for (const [relative, content] of Object.entries(files)) {
    const file = path.join(root, relative);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }
}

function baseline(files = {}, rules = ratchet.RATCHET_RULES) {
  return `${JSON.stringify({ schema: ratchet.SCHEMA, rules: [...rules], files }, null, 2)}\n`;
}

function invoke(main, args) {
  let stdout = '';
  let stderr = '';
  const code = main(args, { stdout: { write: text => { stdout += text; } }, stderr: { write: text => { stderr += text; } } });
  return { code, stdout, stderr };
}

/** Builds the scenario tree in a fresh temporary root, runs `main` with --json and hands the outcome to `check`. */
function runScenario(main, scenario) {
  return withTemp(root => {
    writeTree(root, { ...(scenario.filler === false ? {} : FILLER), ...scenario.files });
    const baselinePath = path.join(root, BASELINE);
    const before = scenario.baseline === undefined ? baseline() : scenario.baseline;
    if (before !== null) writeTree(root, { [BASELINE]: before });
    scenario.setup?.(root);
    const result = invoke(main, ['--root', root, '--json', ...(scenario.args ?? [])]);
    assert.equal(result.stderr, '', 'no internal errors or usage output');
    const report = JSON.parse(result.stdout);
    assert.equal(report.exitCode, result.code);
    const after = fs.existsSync(baselinePath) ? fs.readFileSync(baselinePath, 'utf8') : null;
    scenario.check({ code: result.code, report, before, after, root });
  });
}

const summary = report => ({
  exitCode: report.exitCode,
  zeroTolerance: report.zeroTolerance.map(f => `${f.rule} ${f.file}:${f.line}`),
  regressions: report.regressions.map(r => `${r.rule} ${r.file} ${r.baseline}->${r.current} ${r.kind} @${r.locations.map(l => l.line).join(',')}`),
  improvements: report.improvements.map(r => `${r.rule} ${r.file} ${r.baseline}->${r.current}`),
});
const expectSummary = expected => ({ report }) => assert.deepEqual(summary(report), {
  zeroTolerance: [], regressions: [], improvements: [], ...expected });
const zeroTotals = () => Object.fromEntries(ratchet.RATCHET_RULES.map(rule => [rule, 0]));

// ---------------------------------------------------------------------------
// Scenarios. Every fixture violation below lives inside a string literal so
// that this test file itself stays clean under the ratchet.

const SCENARIOS = [];
const scenario = definition => SCENARIOS.push(definition);

// Zero-tolerance rules.
scenario({
  name: 'test-only: a focused test in any test file fails --check',
  files: {
    'tools/a.test.mjs': lines('import { test } from \'node:test\';', 'test.only(\'focused\', () => {});'),
    'modules/m/test/helper.ts': lines('export const pick = () => it.only(\'focused\', () => {});'),
    'apps/b.spec.tsx': lines('describe.only.each([1])(\'x\', () => {});'),
    'apps/lib.ts': lines('export const first = list.only(1); // not a test file'),
  },
  check: expectSummary({ exitCode: 1, zeroTolerance: [
    'test-only apps/b.spec.tsx:1', 'test-only modules/m/test/helper.ts:1', 'test-only tools/a.test.mjs:2'] }),
});
scenario({
  name: 'pass-with-no-tests: either spelling in any package.json script fails --check',
  files: {
    'package.json': `${JSON.stringify({ name: 'x', scripts: { test: 'vitest run --passWithNoTests', lint: 'echo ok' } }, null, 2)}\n`,
    'apps/web/package.json': `${JSON.stringify({ scripts: { 'test:unit': 'jest --pass-with-no-tests' } }, null, 2)}\n`,
    'tools/notes.mjs': lines('export const flag = \'--passWithNoTests\'; // source text, not a script'),
  },
  check: expectSummary({ exitCode: 1, zeroTolerance: ['pass-with-no-tests apps/web/package.json:3', 'pass-with-no-tests package.json:4'] }),
});
scenario({
  name: 'duplicate-json-key: package.json and JSONC tsconfig duplicates fail --check',
  files: {
    'tsconfig.json': lines('{', '  // comments and trailing commas are valid in tsconfig', '  "compilerOptions": {', '    "strict": true,',
      '    "strict": false,', '  },', '}'),
    'modules/m/package.json': lines('{ "name": "a", "version": "1.0.0", "name": "b" }'),
    'packages/p/package.json': lines(`{ "name": "a", "${'\\'}u006eame": "b" }`),
    'modules/m/fixtures/tsconfig.app.json': lines('{ "extends": "../tsconfig.json", /* fine */ "include": ["src",], }'),
    'tools/data.json': lines('{ "a": 1, "a": 2 }'),
  },
  check({ report }) {
    expectSummary({ exitCode: 1, zeroTolerance: [
      'duplicate-json-key modules/m/package.json:1', 'duplicate-json-key packages/p/package.json:1', 'duplicate-json-key tsconfig.json:5'] })({ report });
    assert.match(report.zeroTolerance[2].detail, /"strict" at \/compilerOptions\/strict/);
  },
});
scenario({
  name: 'invalid-config-json: an unparseable package.json or tsconfig fails closed',
  files: {
    'packages/p/tsconfig.build.json': lines('{ "compilerOptions": { "strict": } }'),
    'apps/package.json': lines('{', '  // npm rejects comments in package.json', '  "name": "a"', '}'),
  },
  check: expectSummary({ exitCode: 1, zeroTolerance: ['invalid-config-json apps/package.json:2', 'invalid-config-json packages/p/tsconfig.build.json:1'] }),
});

// Ratcheted rules: each planted violation is a new location against an empty baseline.
const planted = [
  ['ts-ignore', 'apps/a.ts', lines('// @ts-ignore', 'const n: number = \'x\';', '/**', ' * @ts-ignore', ' */', 'call();'), '1,3'],
  ['ts-nocheck', 'apps/b.ts', lines('// @ts-nocheck', 'export {};'), '1'],
  ['as-any', 'modules/m/c.ts', lines('export const v = (input as any).value;', 'export const w = input as unknown as any[];'), '1,2'],
  ['eval', 'packages/p/d.js', lines('eval(\'1 + 1\');', 'globalThis.eval(code);'), '1,2'],
  ['new-function', 'tools/e.cjs', lines('const f = new Function(\'a\', \'return a\');'), '1'],
  ['empty-catch', 'apps/f.mjs', lines('try { a(); } catch {}', 'try { b(); } catch (error) {', '}', 'try { c(); } catch ({ message }) { }'), '1,2,4'],
  ['test-skip', 'modules/m/g.test.ts', lines('it.skip(\'later\', () => {});', 'describe.skip.each([1])(\'x\', () => {});',
    'test(\'t\', t => { t.skip(\'reason\'); });'), '1,2,3'],
  ['test-todo', 'tools/h.test.mjs', lines('test.todo(\'write me\');'), '1'],
];
for (const [rule, file, content, at] of planted) {
  scenario({
    name: `${rule}: a planted violation in a new file fails --check`,
    files: { [file]: content },
    check: expectSummary({ exitCode: 1, regressions: [`${rule} ${file} 0->${at.split(',').length} new @${at}`] }),
  });
}

// No false positives, and no code swallowed by comments, strings, regexes or JSX text.
scenario({
  name: 'comments, strings, templates, regexes and JSX text never count, and real code around them still does',
  files: {
    'tools/decoy.test.mjs': lines(
      '// test.only( and describe.skip( and test.todo( are only mentioned here; x as any; eval(code); new Function(',
      '/* try { a(); } catch {} -- a block comment that says @ts-nocheck mid-sentence */',
      '/** Prose that mentions @ts-ignore is not a directive. */',
      'const single = \'test.only( as any eval( new Function( catch {} .skip( .todo(\';',
      'const double = "// @ts-ignore";',
      'const template = `as any eval( test.only( catch {} ${single.length} new Function(`;',
      'const pattern = /as any|eval\\(|\\.only\\(|catch \\{\\}|[/]as any/g;',
      'const ratio = single.length / 2 / double.length; // as any',
      'const options = { skip: true, only: false, todo: \'x\' };',
      'console.log(options.skip, options.only, options.todo, template, pattern, ratio);',
      'session.eval(single);',
      'promise.catch(() => {});',
      'try { work(); } catch { /* deliberately ignored: documented reason */ }',
      'try { work(); } catch (error) { // logged elsewhere',
      '}',
      'const later = { eval(source) { return source; } };',
      'export const real = later.eval(eval(single));'),
    'apps/view.tsx': lines(
      'import { Item } from \'./item\';',
      'export function View({ count }: { count: number }) {',
      '  return (',
      '    <section title="it\'s eval(x) as any" data-note=\'test.only(\'>',
      '      <p>Never call eval(code) here; prefer typed values over as any casts.</p>',
      '      <p>Don\'t write catch {} blocks; read docs/* and the "as any" notes</p>',
      '      {/* see the as any note */}',
      '      <Item label={`${count} items`} />',
      '      <>it\'s {count} total</>',
      '    </section>',
      '  );',
      '}',
      'export const identity = <T,>(value: T) => value;',
      'export const constrained = <T extends object>(value: T): T => value;',
      'export const real = (count as any) + 1;'),
  },
  check: expectSummary({ exitCode: 1, regressions: ['as-any apps/view.tsx 0->1 new @15', 'eval tools/decoy.test.mjs 0->1 new @17'] }),
});
scenario({
  name: 'code inside template holes and JSX expression containers is still scanned',
  files: {
    'apps/holes.ts': lines('export const label = `value: ${(input as any).x}`;', 'export const nested = `outer ${`inner ${eval(code)}`}`;'),
    'apps/container.tsx': lines('export const el = <p title={String(input as any)}>{(input as any).y}</p>;'),
  },
  check: expectSummary({ exitCode: 1, regressions: ['as-any apps/container.tsx 0->2 new @1,1', 'as-any apps/holes.ts 0->1 new @1', 'eval apps/holes.ts 0->1 new @2'] }),
});
scenario({
  name: 'excluded, generated, out-of-scope and symlinked paths are not scanned',
  files: {
    'apps/node_modules/pkg/index.js': 'eval(x);\n',
    'apps/node_modules/pkg/package.json': '{ "a": 1, "a": 2 }\n',
    'apps/desktop/dist/main.js': 'eval(x);\n',
    'apps/desktop/dist-electron/main.js': 'eval(x);\n',
    'modules/.cache/x.js': 'eval(x);\n',
    'tools/vendor/lib.js': 'eval(x);\n',
    'packages/p/build/out.js': 'eval(x);\n',
    'packages/p/generated/api.ts': 'export const v = x as any;\n',
    'services/s.js': 'eval(x);\n',
    'tests/t.test.mjs': 'test.only(\'x\', () => {});\n',
    'apps/readme.md': 'eval(x)\n',
    'outside/target.js': 'eval(x);\n',
  },
  setup(root) {
    fs.symlinkSync(path.join(root, 'outside/target.js'), path.join(root, 'apps/link.js'));
    fs.symlinkSync(path.join(root, 'outside'), path.join(root, 'modules/linked'));
  },
  check({ report }) {
    expectSummary({ exitCode: 0 })({ report });
    assert.deepEqual(report.totals, zeroTotals());
    assert.deepEqual(report.scanned, { sourceFiles: 1, configFiles: 0 });
  },
});

// Baseline ceilings.
const twoAsAny = { 'apps/x.ts': lines('export const a = (p as any).a;', 'export const b = (p as any).b;') };
scenario({
  name: 'counts at their exact ceiling pass',
  files: twoAsAny,
  baseline: baseline({ 'apps/x.ts': { 'as-any': 2 } }),
  check: expectSummary({ exitCode: 0 }),
});
scenario({
  name: 'a count above its ceiling fails closed',
  files: twoAsAny,
  baseline: baseline({ 'apps/x.ts': { 'as-any': 1 } }),
  check: expectSummary({ exitCode: 1, regressions: ['as-any apps/x.ts 1->2 increase @1,2'] }),
});
scenario({
  name: 'a count below its ceiling passes and reports the improvement',
  files: twoAsAny,
  baseline: baseline({ 'apps/x.ts': { 'as-any': 3 } }),
  check: expectSummary({ exitCode: 0, improvements: ['as-any apps/x.ts 3->2'] }),
});
scenario({
  name: 'a violation moved to a new file fails closed even though the total is unchanged',
  files: { 'apps/new.ts': lines('export const a = (p as any).a;') },
  baseline: baseline({ 'apps/old.ts': { 'as-any': 1 } }),
  check: expectSummary({ exitCode: 1, regressions: ['as-any apps/new.ts 0->1 new @1'], improvements: ['as-any apps/old.ts 1->0'] }),
});
scenario({
  name: 'a new rule in an already-baselined file fails closed',
  files: { 'apps/x.ts': lines('export const a = (p as any).a;', 'eval(code);') },
  baseline: baseline({ 'apps/x.ts': { 'as-any': 1 } }),
  check: expectSummary({ exitCode: 1, regressions: ['eval apps/x.ts 0->1 new @2'] }),
});
scenario({
  name: 'a zero-tolerance finding fails even when every ratchet count is within its ceiling',
  files: { ...twoAsAny, 'tools/a.test.mjs': lines('test.only(\'x\', () => {});') },
  baseline: baseline({ 'apps/x.ts': { 'as-any': 2 } }),
  check: expectSummary({ exitCode: 1, zeroTolerance: ['test-only tools/a.test.mjs:1'] }),
});
scenario({
  name: 'a missing baseline exits 2',
  files: twoAsAny,
  baseline: null,
  check({ report }) {
    assert.equal(report.exitCode, 2);
    assert.match(report.errors.join('\n'), /baseline is missing/);
  },
});
scenario({
  name: 'a tree with no source files exits 2 instead of passing vacuously',
  filler: false,
  files: { 'README.md': 'eval(x)\n', 'apps/notes.txt': 'eval(x)\n' },
  check({ report }) {
    assert.equal(report.exitCode, 2);
    assert.match(report.errors.join('\n'), /no source files/);
  },
});

const valid = { schema: ratchet.SCHEMA, rules: [...ratchet.RATCHET_RULES], files: {} };
const withFiles = files => JSON.stringify({ ...valid, files });
const CORRUPT_BASELINES = [
  ['truncated JSON', '{ "schema": '],
  ['a duplicate key', `${JSON.stringify(valid).slice(0, -1)},"files":{}}`],
  ['the wrong schema', JSON.stringify({ ...valid, schema: 'hq-static-ratchet/v0' })],
  ['an extra top-level key', JSON.stringify({ ...valid, note: 'raise later' })],
  ['a zero-tolerance rule in "rules"', JSON.stringify({ ...valid, rules: [...valid.rules, 'test-only'] }), /test-only can never be baselined/],
  ['a zero-tolerance rule as a file ceiling', withFiles({ 'apps/x.ts': { 'test-only': 1 } }), /test-only can never be baselined \(apps\/x\.ts\)/],
  ['an unknown rule', JSON.stringify({ ...valid, rules: [...valid.rules, 'no-such-rule'] }), /unknown rule "no-such-rule"/],
  ['a rule missing from "rules"', JSON.stringify({ ...valid, rules: valid.rules.filter(rule => rule !== 'eval') }), /does not cover rule\(s\) eval/],
  ['a zero count', withFiles({ 'apps/x.ts': { 'as-any': 0 } })],
  ['a fractional count', withFiles({ 'apps/x.ts': { 'as-any': 1.5 } })],
  ['a string count', withFiles({ 'apps/x.ts': { 'as-any': '2' } })],
  ['a negative count', withFiles({ 'apps/x.ts': { 'as-any': -1 } })],
  ['an empty file entry', withFiles({ 'apps/x.ts': {} })],
  ['a parent-directory path', withFiles({ '../x.ts': { 'as-any': 1 } })],
  ['an absolute path', withFiles({ '/etc/x.ts': { 'as-any': 1 } })],
  ['a backslash path', withFiles({ 'apps\\x.ts': { 'as-any': 1 } })],
];
for (const [what, text, pattern = /./] of CORRUPT_BASELINES) {
  scenario({
    name: `a baseline with ${what} is corrupt and exits 2`,
    files: { 'apps/x.ts': lines('export const v = 1;') },
    baseline: text,
    check({ report }) {
      assert.equal(report.exitCode, 2);
      assert.equal(report.errors.length, 1);
      assert.match(report.errors[0], pattern);
    },
  });
}

// --update-baseline.
scenario({
  name: 'update initializes a missing baseline with exact counts',
  files: { ...twoAsAny, 'tools/y.mjs': lines('try { a(); } catch {}') },
  baseline: null,
  args: ['--update-baseline'],
  check({ report, after }) {
    expectSummary({ exitCode: 0 })({ report });
    assert.equal(report.baseline.written, true);
    assert.deepEqual(report.baseline.initializedRules, [...ratchet.RATCHET_RULES]);
    assert.equal(after, baseline({ 'apps/x.ts': { 'as-any': 2 }, 'tools/y.mjs': { 'empty-catch': 1 } }));
  },
});
scenario({
  name: 'update lowers and drops cleared ceilings but never raises or adds one',
  files: {
    'apps/x.ts': lines('export const a = (p as any).a;'),
    'apps/up.ts': lines('export const a = (p as any).a;', 'export const b = (p as any).b;'),
    'apps/new.ts': lines('eval(code);'),
  },
  baseline: baseline({ 'apps/x.ts': { 'as-any': 3, eval: 1 }, 'apps/gone.ts': { 'as-any': 1 }, 'apps/up.ts': { 'as-any': 1 } }),
  args: ['--update-baseline'],
  check({ report, after }) {
    expectSummary({ exitCode: 1, regressions: ['eval apps/new.ts 0->1 new @1', 'as-any apps/up.ts 1->2 increase @1,2'] })({ report });
    assert.deepEqual(report.baseline.lowered.map(r => `${r.rule} ${r.file} ${r.baseline}->${r.current}`),
      ['as-any apps/gone.ts 1->0', 'as-any apps/x.ts 3->1', 'eval apps/x.ts 1->0']);
    assert.equal(after, baseline({ 'apps/up.ts': { 'as-any': 1 }, 'apps/x.ts': { 'as-any': 1 } }));
  },
});
scenario({
  name: 'update refuses to write while a zero-tolerance finding exists',
  files: { 'apps/x.ts': lines('export const a = (p as any).a;'), 'tools/a.test.mjs': lines('test.only(\'x\', () => {});') },
  baseline: baseline({ 'apps/x.ts': { 'as-any': 5 } }),
  args: ['--update-baseline'],
  check({ report, before, after }) {
    assert.equal(report.exitCode, 1);
    assert.equal(report.baseline.written, false);
    assert.match(report.errors.join('\n'), /refusing/);
    assert.equal(after, before);
  },
});
scenario({
  name: 'update refuses to overwrite a corrupt baseline',
  files: twoAsAny,
  baseline: withFiles({ 'apps/x.ts': { 'as-any': 0 } }),
  args: ['--update-baseline'],
  check({ report, before, after }) {
    assert.equal(report.exitCode, 2);
    assert.equal(after, before);
  },
});
scenario({
  name: 'update initializes only a rule the baseline does not cover yet',
  files: { 'apps/x.ts': lines('export const a = (p as any).a;', 'eval(code);') },
  baseline: baseline({ 'apps/x.ts': { 'as-any': 1 } }, ratchet.RATCHET_RULES.filter(rule => rule !== 'eval')),
  args: ['--update-baseline'],
  check({ report, after }) {
    expectSummary({ exitCode: 0 })({ report });
    assert.deepEqual(report.baseline.initializedRules, ['eval']);
    assert.equal(after, baseline({ 'apps/x.ts': { 'as-any': 1, eval: 1 } }));
  },
});
scenario({
  name: 'update leaves an already-exact baseline byte-for-byte untouched',
  files: twoAsAny,
  baseline: baseline({ 'apps/x.ts': { 'as-any': 2 } }),
  args: ['--update-baseline'],
  check({ report, before, after }) {
    expectSummary({ exitCode: 0 })({ report });
    assert.equal(report.baseline.written, false);
    assert.equal(after, before);
  },
});

for (const definition of SCENARIOS) test(definition.name, () => runScenario(ratchet.main, definition));

// ---------------------------------------------------------------------------
// Real repository, CLI wiring and determinism.

test('the real repository passes --check as a CLI process', () => {
  const result = spawnSync(process.execPath, [script, '--check'], { cwd: repo, encoding: 'utf8' });
  assert.equal(result.status, 0, `${result.stdout}${result.stderr}`);
  assert.match(result.stdout, /OK \(exit 0\)/);
});

test('the real repository report is deterministic and its committed baseline is exact', () => {
  const first = invoke(ratchet.main, ['--json']);
  const second = invoke(ratchet.main, ['--check', '--json']);
  assert.equal(first.code, 0, first.stdout);
  assert.equal(first.stdout, second.stdout);
  assert.ok(!first.stdout.includes(repo), 'the report carries no absolute paths');
  const report = JSON.parse(first.stdout);
  assert.ok(report.scanned.sourceFiles > 100 && report.scanned.configFiles > 1, JSON.stringify(report.scanned));
  // An exact baseline keeps the ratchet tight: when a count drops, commit the
  // lowered ceiling (node tools/static-ratchet.mjs --update-baseline) so the
  // violation cannot silently come back.
  assert.deepEqual(report.improvements, [], 'baseline is looser than the tree; run --update-baseline');
  const committed = JSON.parse(fs.readFileSync(path.join(repo, BASELINE), 'utf8'));
  const expected = zeroTotals();
  for (const counts of Object.values(committed.files)) for (const [rule, count] of Object.entries(counts)) expected[rule] += count;
  assert.deepEqual(report.totals, expected);
});

test('CLI processes exit 1 on a planted fault and 2 on a corrupt baseline or empty tree', () => withTemp(root => {
  const run = (...args) => spawnSync(process.execPath, [script, '--root', root, ...args], { encoding: 'utf8' });
  writeTree(root, { ...FILLER, 'tools/a.test.mjs': lines('test.only(\'x\', () => {});'), [BASELINE]: baseline() });
  assert.equal(run('--check').status, 1);
  writeTree(root, { 'tools/a.test.mjs': lines('test(\'x\', () => {});') });
  assert.equal(run().status, 0);
  writeTree(root, { [BASELINE]: '{' });
  assert.equal(run('--check').status, 2);
  fs.rmSync(path.join(root, 'tools'), { recursive: true });
  writeTree(root, { [`docs/${path.basename(BASELINE)}`]: baseline() });
  assert.equal(run('--baseline', path.join(root, 'docs', path.basename(BASELINE))).status, 2);
}));

test('usage errors exit 2 and print usage', () => {
  for (const args of [['--bogus'], ['--check', '--update-baseline'], ['--root'], ['--json=yes'], ['src']]) {
    const result = invoke(ratchet.main, args);
    assert.equal(result.code, 2, args.join(' '));
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /Usage: node tools\/static-ratchet\.mjs/);
  }
});

test('--json output is byte-identical regardless of file creation order or temporary location', () => {
  const files = Object.entries({
    ...twoAsAny,
    'modules/m/g.test.ts': lines('it.skip(\'later\', () => {});'),
    'tools/z.mjs': lines('try { a(); } catch {}'),
    'packages/p/package.json': '{ "name": "a", "name": "b" }\n',
    'tools/a.test.mjs': lines('test.only(\'x\', () => {});'),
  });
  const render = order => withTemp(root => {
    writeTree(root, { ...FILLER, [BASELINE]: baseline({ 'apps/x.ts': { 'as-any': 3 } }) });
    for (const [file, content] of order) writeTree(root, { [file]: content });
    const json = invoke(ratchet.main, ['--root', root, '--json']);
    const text = invoke(ratchet.main, ['--root', root]);
    assert.ok(!json.stdout.includes(root) && !text.stdout.includes(root), 'no temporary paths in reports');
    return json;
  });
  const forward = render(files);
  const reverse = render([...files].reverse());
  assert.equal(forward.code, 1);
  assert.equal(forward.stdout, reverse.stdout);
  assert.deepEqual(summary(JSON.parse(forward.stdout)), {
    exitCode: 1,
    zeroTolerance: ['duplicate-json-key packages/p/package.json:1', 'test-only tools/a.test.mjs:1'],
    regressions: ['test-skip modules/m/g.test.ts 0->1 new @1', 'empty-catch tools/z.mjs 0->1 new @1'],
    improvements: ['as-any apps/x.ts 3->2'],
  });
});

// ---------------------------------------------------------------------------
// Mutation self-checks: each mutant breaks one behavior of the checker. The
// scenario suite above must notice every one of them, or it is not testing
// what it claims to.

const MUTANTS = [
  { name: 'line comments lexed as code', from: "if (next === '/') { skipLineComment(); continue; }",
    to: "if (false) { skipLineComment(); continue; }",
    kills: ['ts-ignore: a planted violation in a new file fails --check', 'comments, strings, templates, regexes and JSX text never count, and real code around them still does'] },
  { name: 'string contents lexed as code', from: "if (c === '\"' || c === \"'\") { skipString(c);", to: 'if (false) { skipString(c);',
    kills: ['comments, strings, templates, regexes and JSX text never count, and real code around them still does'] },
  { name: 'template holes skipped', from: "else if (c === '$' && text[i + 1] === '{') { i += 2; scanCode(true); }",
    to: 'else if (false) { i += 2; scanCode(true); }',
    kills: ['code inside template holes and JSX expression containers is still scanned'] },
  { name: 'regex literals lexed as code', from: 'if (expressionAllowed() && tryRegex())', to: 'if (false && tryRegex())',
    kills: ['comments, strings, templates, regexes and JSX text never count, and real code around them still does'] },
  { name: 'JSX text lexed as code', from: "if (c === '<' && jsx && expressionAllowed() && tryJsx()) continue;", to: 'if (false) continue;',
    kills: ['comments, strings, templates, regexes and JSX text never count, and real code around them still does'] },
  { name: 'as-any rule disabled', from: "if (!member && isName(next, 'any'))", to: 'if (false)',
    kills: ['as-any: a planted violation in a new file fails --check'] },
  { name: 'commented catch blocks counted as empty', from: ' && !commentBefore.has(open + 1)', to: '',
    kills: ['comments, strings, templates, regexes and JSX text never count, and real code around them still does'] },
  { name: 'test-only rule disabled', from: "findings.push({ rule: token.value === 'only' ? 'test-only' : 'test-skip', pos: prev.pos });",
    to: "if (token.value !== 'only') findings.push({ rule: 'test-skip', pos: prev.pos });",
    kills: ['test-only: a focused test in any test file fails --check'] },
  { name: 'duplicate JSON keys ignored', from: 'if (seen.has(key)) duplicates.push(', to: 'if (false) duplicates.push(',
    kills: ['duplicate-json-key: package.json and JSONC tsconfig duplicates fail --check'] },
  { name: 'ceiling comparison off by one', from: 'if (count > ceiling) {', to: 'if (count > ceiling + 1) {',
    kills: ['a count above its ceiling fails closed'] },
  { name: 'violations may move to unlisted files', from: 'const ceiling = baselineRules?.get(rule) ?? 0;',
    to: 'const ceiling = baselineRules?.get(rule) ?? Infinity;',
    kills: ['a violation moved to a new file fails closed even though the total is unchanged'] },
  { name: 'zero-tolerance findings do not fail --check', from: 'const ok = scan.zeroTolerance.length === 0 && regressions.length === 0;',
    to: 'const ok = regressions.length === 0;',
    kills: ['a zero-tolerance finding fails even when every ratchet count is within its ceiling'] },
  { name: 'empty tree passes vacuously', from: 'if (scan.sourceCount === 0) {', to: 'if (false) {',
    kills: ['a tree with no source files exits 2 instead of passing vacuously'] },
  { name: 'non-positive and fractional counts accepted', from: 'if (!Number.isSafeInteger(count) || count < 1)', to: 'if (false)',
    kills: ['a baseline with a zero count is corrupt and exits 2', 'a baseline with a fractional count is corrupt and exits 2'] },
  { name: 'zero-tolerance rules accepted in the baseline', from: "if (ZERO_TOLERANCE_RULES.includes(rule)) throw new BaselineError(`zero-tolerance rule ${rule} can never be baselined`);",
    to: '',
    kills: ['a baseline with a zero-tolerance rule in "rules" is corrupt and exits 2'] },
  { name: 'update raises ceilings', from: 'const next = Math.min(ceiling, count);', to: 'const next = Math.max(ceiling, count);',
    kills: ['update lowers and drops cleared ceilings but never raises or adds one'] },
  { name: 'update ignores zero-tolerance findings', from: 'if (scan.zeroTolerance.length) {', to: 'if (false) {',
    kills: ['update refuses to write while a zero-tolerance finding exists'] },
];

test('mutation self-check: the scenario suite fails for every mutant of the checker', async t => {
  const source = fs.readFileSync(script, 'utf8');
  await withTempAsync(async dir => {
    const load = async (name, text) => {
      const file = path.join(dir, `${name}.mjs`);
      fs.writeFileSync(file, text);
      return (await import(pathToFileURL(file).href)).main;
    };
    const failing = main => SCENARIOS.filter(definition => {
      try {
        runScenario(main, definition);
        return false;
      } catch {
        return true;
      }
    }).map(definition => definition.name);

    await t.test('an unmodified copy passes every scenario (control)', async () => {
      assert.deepEqual(failing(await load('control', source)), []);
    });
    for (const [index, mutant] of MUTANTS.entries()) {
      await t.test(mutant.name, async () => {
        const parts = source.split(mutant.from);
        assert.equal(parts.length, 2, `mutation anchor must occur exactly once in static-ratchet.mjs: ${mutant.from}`);
        const failed = failing(await load(`mutant-${index}`, parts.join(mutant.to)));
        for (const expected of mutant.kills) assert.ok(failed.includes(expected), `mutant survived "${expected}"; failed: ${JSON.stringify(failed)}`);
      });
    }
  });
});
