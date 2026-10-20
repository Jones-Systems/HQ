// Runs the scenario matrix serially. Each scenario takes the shared check lock for its own run only
// (nonblocking flock; if busy it waits with a sleep, never a busy loop). A canary hit stops that run
// (recorded as an escape) and the scenario is re-run with that one vector excluded, so every other
// row is still exercised. Raw per-attempt JSON/PNG/logs go to results/raw.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '../fixture/scenarios.mjs';

const proofDir = fileURLToPath(new URL('..', import.meta.url));
// `--raw <name>` selects results/<name> (default raw). A directory that already holds a result for a
// scenario is never reused: evidence is not overwritten, a repair run goes to a new directory.
const rawName = process.argv.includes('--raw') ? process.argv[process.argv.indexOf('--raw') + 1] : 'raw';
const rawDir = join(proofDir, 'results', rawName);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function lockedRun(id, skip, attempt) {
  for (let wait = 0; wait < 40; wait += 1) {
    const child = spawn(join(proofDir, 'scripts', 'run-locked.sh'), ['node', '--disable-warning=ExperimentalWarning', join(proofDir, 'scripts', 'run-scenario.mjs'), id, '--out', rawDir, '--skip', skip.join(','), '--attempt', String(attempt)], { stdio: ['ignore', 'pipe', 'inherit'] });
    let stdout = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    const code = await new Promise((resolve) => child.on('close', resolve));
    if (code === 75) { console.log(`  check lock busy; waiting 20 s (${wait + 1})`); await sleep(20000); continue; }
    if (code === 6) { console.log('  not admitted by capacity sample; waiting 30 s'); await sleep(30000); continue; }
    return { code, stdout };
  }
  throw new Error('check lock or capacity never became available');
}

const normalise = (vector) => (vector ?? '').replace(/ \(by timing\)$/u, '');

export async function runScenarioWithEscapes(id) {
  mkdirSync(rawDir, { recursive: true });
  if (existsSync(join(rawDir, `${id}.json`))) throw new Error(`${rawDir} already holds ${id}.json; use a new --raw directory`);
  const skip = [];
  const attempts = [];
  for (let attempt = 1; attempt <= 12; attempt += 1) {
    console.log(`${id} attempt ${attempt}${skip.length > 0 ? ` skip=${skip.join(',')}` : ''}`);
    const { code } = await lockedRun(id, skip, attempt);
    const file = join(rawDir, `${id}${attempt > 1 ? `.attempt${attempt}` : ''}.json`);
    if (!existsSync(file)) { attempts.push({ attempt, code, error: 'no result file' }); break; }
    const result = JSON.parse(readFileSync(file, 'utf8'));
    attempts.push({ attempt, code, reason: result.reason, escape: result.escape });
    console.log(`  -> ${result.reason}${result.escape ? ` (${result.escape.hit.kind} ${result.escape.hit.path ?? ''} vector=${result.escape.vector})` : ''}`);
    if (result.reason !== 'escape') break;
    const vector = normalise(result.escape.vector);
    if (!vector || skip.includes(vector)) { console.log('  unattributable or repeated escape; stopping this scenario'); break; }
    skip.push(vector);
  }
  return { id, attempts };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const requested = process.argv.slice(2).filter((arg, i, all) => arg !== '--raw' && all[i - 1] !== '--raw');
  const ids = requested.length > 0 ? requested : Object.keys(SCENARIOS);
  const summary = [];
  for (const id of ids) summary.push(await runScenarioWithEscapes(id));
  console.log(JSON.stringify(summary.map((s) => ({ id: s.id, attempts: s.attempts.length, final: s.attempts.at(-1)?.reason })), null, 0));
}
