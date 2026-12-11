import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { splitArguments, unmatchedPatterns } from './node-test.mjs';

const script = fileURLToPath(new URL('./node-test.mjs', import.meta.url));

function withTree(files, body) {
  const root = mkdtempSync(path.join(tmpdir(), 'hq-node-test-'));
  try {
    for (const [name, text] of Object.entries(files)) {
      mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
      writeFileSync(path.join(root, name), text);
    }
    return body(root);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

// Drop the parent runner's child marker so the nested `node --test` reports and exits as a top-level run.
const { NODE_TEST_CONTEXT, ...topLevel } = process.env;
const run = (root, ...args) => spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8', env: topLevel });
const passing = "import { test } from 'node:test'; test('ok', () => {});\n";

test('options pass through and at least one pattern is required', () => {
  assert.deepEqual(splitArguments(['--test-concurrency=1', 'a/**/*.test.mjs', 'b.test.cjs']),
    { options: ['--test-concurrency=1'], patterns: ['a/**/*.test.mjs', 'b.test.cjs'] });
  assert.throws(() => splitArguments(['--test-concurrency=1']), /pattern is required/);
});

test('every glob and literal path must match a file on its own', () => withTree({ 'suite/deep/a.test.mjs': passing, 'b.test.cjs': passing }, root => {
  assert.deepEqual(unmatchedPatterns(['suite/**/*.test.mjs', 'b.test.cjs', '*.test.cjs'], root), []);
  assert.deepEqual(unmatchedPatterns(['suite/**/*.test.mjs', 'moved/**/*.test.mjs', 'gone.test.cjs'], root), ['moved/**/*.test.mjs', 'gone.test.cjs']);
}));

test('an empty glob fails loudly before any suite runs', () => withTree({ 'suite/a.test.mjs': "import { writeFileSync } from 'node:fs'; writeFileSync('ran', '');\n" }, root => {
  const result = run(root, '--test-concurrency=1', 'suite/*.test.mjs', 'missing/**/*.test.mjs');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /pattern matched no files: missing\/\*\*\/\*\.test\.mjs/);
  assert.throws(() => readFileSync(path.join(root, 'ran')), { code: 'ENOENT' });
}));

test('matched suites run under node --test and their failures propagate', () => withTree({
  'pass/a.test.mjs': passing,
  'fail/a.test.mjs': "import { test } from 'node:test'; test('no', () => { throw new Error('expected'); });\n",
}, root => {
  assert.equal(run(root, '--test-concurrency=1', 'pass/**/*.test.mjs').status, 0);
  assert.equal(run(root, '--test-concurrency=1', 'pass/**/*.test.mjs', 'fail/**/*.test.mjs').status, 1);
  assert.equal(run(root, '--test-concurrency=1').status, 2);
}));
