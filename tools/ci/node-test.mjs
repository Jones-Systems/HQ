#!/usr/bin/env node
// Run `node --test` only after every requested pattern matches at least one file.
// Node's test runner treats a glob that matches nothing as an empty, passing run, so a
// moved or renamed suite would silently drop out of CI. Usage:
//   node tools/ci/node-test.mjs [--option=value ...] <pattern-or-path> ...
// Options must use the `--name=value` form and pass through to `node --test`; every other
// argument is a pattern or path relative to the working directory, matched the way the
// test runner matches it (fs.globSync). Quote globs so the shell does not expand them first.
import { spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function splitArguments(argv) {
  const options = [];
  const patterns = [];
  for (const argument of argv) (argument.startsWith('-') ? options : patterns).push(argument);
  if (!patterns.length) throw new Error('at least one test file pattern is required');
  return { options, patterns };
}

export function unmatchedPatterns(patterns, cwd = process.cwd()) {
  return patterns.filter(pattern => globSync(pattern, { cwd }).length === 0);
}

function main(argv) {
  const { options, patterns } = splitArguments(argv);
  const empty = unmatchedPatterns(patterns);
  if (empty.length) {
    for (const pattern of empty) console.error(`::error::node-test: pattern matched no files: ${pattern}`);
    return 1;
  }
  const result = spawnSync(process.execPath, ['--test', ...options, ...patterns], { stdio: 'inherit' });
  if (result.error) throw result.error;
  if (result.signal) {
    console.error(`node-test: node --test was killed by ${result.signal}`);
    return 1;
  }
  return result.status ?? 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = main(process.argv.slice(2)); }
  catch (error) { console.error(`::error::node-test: ${error.message}`); process.exitCode = 2; }
}
