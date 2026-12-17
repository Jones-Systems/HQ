import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from './design-r2-wire.mjs';

const reporter = fileURLToPath(new URL('./design-r2-node-reporter.mjs', import.meta.url));

export function createEvidence(work, cones) {
  const reportPath = (id, kind) => path.join(work, `${id}-${kind}.json`);
  return {
    command(section, command) {
      if (!Object.hasOwn(cones, section.id)) return command;
      if (command.command === 'bash') {
        return {
          ...command,
          args: [command.args[0], command.args[1].replace('node --test ', 'node --test --test-reporter=tap --test-reporter-destination=stdout --test-reporter="$HQD_REPORTER" --test-reporter-destination="$HQD_REPORT_PATH" ')],
          env: { ...command.env, HQD_REPORTER: reporter, HQD_REPORT_PATH: reportPath(section.id, 'node') },
        };
      }
      if (command.command === 'node_modules/.bin/vitest') {
        return {
          ...command,
          args: [...command.args, '--reporter=default', '--reporter=json', `--outputFile.json=${reportPath(section.id, 'vitest')}`],
        };
      }
      return command;
    },
    result(id) {
      const outcome = {};
      const input = cones[id];
      for (const [kind, files] of [['node', input.nodeFiles], ['vitest', input.vitestFiles]]) {
        if (!files.length) continue;
        const file = reportPath(id, kind);
        if (!existsSync(file)) throw new Error(`missing ${kind} test report`);
        const content = readFileSync(file, 'utf8');
        outcome[kind] = kind === 'node' ? nodeResult(content, files) : vitestResult(content, files);
      }
      return outcome;
    },
  };
}

function relative(file) {
  if (typeof file !== 'string') throw new Error('test report lacks a filename');
  const local = path.relative(process.cwd(), file);
  if (!local || local.startsWith('../') || path.isAbsolute(local)) throw new Error('test report names an external file');
  return local;
}

function summarize(cases, actual, expected) {
  if (JSON.stringify([...actual].sort()) !== JSON.stringify(expected) || !cases.length) throw new Error('test report coverage mismatch');
  const statuses = ['passed', 'skipped', 'todo', 'pending'];
  const counts = Object.fromEntries(statuses.map(status => [status, 0]));
  for (const record of cases) {
    const status = record.at(-1);
    if (!Object.hasOwn(counts, status)) throw new Error('non-passing test report');
    counts[status]++;
  }
  if (!counts.passed) throw new Error('no passed cases');
  return { count: cases.length, counts, digest: sha256(JSON.stringify(cases.map(record => JSON.stringify(record)).sort())) };
}

function nodeResult(content, expected) {
  const events = content.trim().split('\n').map(line => JSON.parse(line));
  const totals = events.filter(event => event.summary);
  if (totals.length !== 1 || !totals[0].success) throw new Error('missing passing Node summary');
  const files = new Set();
  const cases = [];
  for (const event of events.filter(event => !event.summary)) {
    const file = relative(event.file);
    files.add(file);
    if (event.type !== 'suite') {
      cases.push([file, event.name, event.line ?? null, event.column ?? null, event.nesting, event.status]);
    }
  }
  const summary = summarize(cases, files, expected);
  for (const status of ['passed', 'skipped', 'todo']) {
    if (summary.counts[status] !== totals[0].summary[status]) throw new Error('Node case count mismatch');
  }
  return summary;
}

function vitestResult(content, expected) {
  const report = JSON.parse(content);
  if (!report.success || report.numFailedTests !== 0) throw new Error('missing passing Vitest summary');
  const files = report.testResults.map(result => relative(result.name));
  const cases = report.testResults.flatMap((result, index) => result.assertionResults.map(test =>
    [files[index], test.ancestorTitles, test.title, test.status]));
  const summary = summarize(cases, files, expected);
  if (summary.count !== report.numTotalTests || summary.counts.passed !== report.numPassedTests) {
    throw new Error('Vitest case count mismatch');
  }
  return summary;
}
