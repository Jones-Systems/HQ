#!/usr/bin/env node
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export function validateSections(sections) {
  if (!Array.isArray(sections) || sections.length === 0) throw new Error('sections must be a non-empty array');
  const ids = new Set();
  for (const section of sections) {
    if (!section || typeof section.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(section.id) || ids.has(section.id)) {
      throw new Error('invalid or duplicate section id');
    }
    ids.add(section.id);
    for (const key of ['dir', 'nodeCwd', 'nodeGlob', 'vitestConfig', 'viteBuild']) {
      if (typeof section[key] !== 'string' || /[\s"'\\;$`]/.test(section[key]) || section[key].split('/').includes('..')) {
        throw new Error(`${section.id}: invalid ${key}`);
      }
    }
    if (!/^(modules\/design\/|packages\/design-)/.test(section.dir)) throw new Error(`${section.id}: invalid dir`);
    if (section.nodeGlob && !['.', section.dir].includes(section.nodeCwd)) throw new Error(`${section.id}: invalid nodeCwd`);
    if (section.nodeGlob && !(section.nodeCwd === section.dir || section.nodeGlob.startsWith(`${section.dir}/`))) {
      throw new Error(`${section.id}: nodeGlob outside section`);
    }
    for (const key of ['vitestConfig', 'viteBuild']) {
      if (section[key] && !section[key].startsWith(`${section.dir}/`)) throw new Error(`${section.id}: ${key} outside section`);
    }
    if (!section.nodeGlob && !section.vitestConfig) throw new Error(`${section.id}: no test runner`);
  }
  return sections;
}

export function planBatches(sections, count = 1) {
  validateSections(sections);
  if (!Number.isInteger(count) || count < 1 || count > sections.length) throw new Error('batch count must be between 1 and section count');
  const batches = Array.from({ length: count }, (_, index) => ({ id: index + 1, sections: [] }));
  // Equal unit estimates are provisional until comparable per-section timings are available.
  sections.forEach((section, index) => batches[index % count].sections.push(section));
  return batches;
}

export function commandsFor(section) {
  validateSections([section]);
  const commands = [{ command: 'node_modules/.bin/tsc', args: ['-p', `${section.dir}/tsconfig.json`] }];
  if (section.nodeGlob) commands.push({
    command: 'bash',
    args: ['-c', `set -euo pipefail
shopt -s globstar nullglob
cd "$NODE_CWD"
# shellcheck disable=SC2206
files=( $NODE_GLOB )
if [ \${#files[@]} -eq 0 ]; then echo "::error::no files match $NODE_GLOB in $NODE_CWD"; exit 1; fi
node --test --test-concurrency=1 "\${files[@]}"`],
    env: { NODE_CWD: section.nodeCwd, NODE_GLOB: section.nodeGlob },
  });
  if (section.vitestConfig) commands.push({ command: 'node_modules/.bin/vitest', args: ['run', '--config', section.vitestConfig] });
  if (section.viteBuild) commands.push({ command: 'node_modules/.bin/vite', args: ['build', '--config', section.viteBuild] });
  return commands;
}

export function resolveConcurrency(env = process.env, parallelism = availableParallelism()) {
  const raw = env.HQD_CONCURRENCY;
  if (raw !== undefined && raw !== '') {
    if (!/^[1-9]\d*$/.test(String(raw))) throw new Error('invalid concurrency');
    return Number(raw);
  }
  return Math.max(1, Math.min(4, Number.isInteger(parallelism) && parallelism > 0 ? parallelism : 1));
}

/** Longest-work-first static priority so heavy sections start at t=0 and avoid a serial tail. */
export function orderSectionsForExecution(sections) {
  validateSections(sections);
  const weight = section => {
    if (section.id === 'app') return 4;
    if (section.id === 'app-storage' || section.id === 'design-store') return 3;
    if (section.nodeGlob && section.vitestConfig) return 2;
    if (section.vitestConfig) return 1;
    return 0;
  };
  return sections
    .map((section, index) => ({ section, index, priority: weight(section) }))
    .sort((a, b) => b.priority - a.priority || a.index - b.index)
    .map(entry => entry.section);
}

/** Bounded worker slots for one command so concurrent Vitest runs never oversubscribe the host. */
export function commandSlotPlan(section, command, concurrency) {
  if (concurrency <= 1 || command.command !== 'node_modules/.bin/vitest') {
    return { slots: 1, command };
  }
  const workers = Math.min(2, concurrency);
  return {
    slots: workers,
    command: { ...command, args: [...command.args, '--maxWorkers', String(workers)] },
  };
}

export function execute(command, extraEnv) {
  return spawnSync(command.command, command.args, { stdio: 'inherit', env: { ...process.env, ...extraEnv, ...command.env } });
}

export function terminateProcessTree(child, signal = 'SIGTERM') {
  if (!child || typeof child.pid !== 'number') return false;
  if (process.platform !== 'win32') {
    try {
      process.kill(-child.pid, signal);
      return true;
    } catch (error) {
      if (error?.code === 'ESRCH') return false;
      if (child.exitCode !== null || child.signalCode !== null) throw error;
    }
  }
  if (child.exitCode !== null || child.signalCode !== null) return false;
  try {
    child.kill(signal);
    return true;
  } catch (error) {
    if (error?.code === 'ESRCH') return false;
    throw error;
  }
}

export function probeProcessGroup(pid) {
  if (process.platform === 'win32' || typeof pid !== 'number') return { state: 'gone' };
  try {
    process.kill(-pid, 0);
    return { state: 'alive' };
  } catch (error) {
    if (error?.code === 'ESRCH') return { state: 'gone' };
    return { state: 'error', code: error?.code ?? 'UNKNOWN', error };
  }
}

export function waitForProcessGroupGone(child, deadlineMs, {
  killVerifyMs = 2000,
  pollIntervalMs = 15,
  probeGroup = probeProcessGroup,
  terminate = terminateProcessTree,
} = {}) {
  if (process.platform === 'win32' || !child || typeof child.pid !== 'number') return Promise.resolve({ ok: true });
  return new Promise(resolve => {
    let killed = false;
    let killDeadline = null;
    const poll = () => {
      const probe = probeGroup(child.pid);
      if (probe.state === 'gone') return resolve({ ok: true });
      if (probe.state === 'error') {
        return resolve({ ok: false, error: new Error(`cannot verify process group ${child.pid} cessation (${probe.code})`) });
      }
      const now = Date.now();
      if (!killed && now >= deadlineMs) {
        killed = true;
        killDeadline = now + killVerifyMs;
        try {
          terminate(child, 'SIGKILL');
        } catch (error) {
          return resolve({ ok: false, error: new Error(`failed to SIGKILL process group ${child.pid}: ${error?.code ?? error?.message ?? error}`) });
        }
        const afterKill = probeGroup(child.pid);
        if (afterKill.state === 'gone') return resolve({ ok: true });
        if (afterKill.state === 'error') {
          return resolve({ ok: false, error: new Error(`cannot verify process group ${child.pid} cessation after SIGKILL (${afterKill.code})`) });
        }
      }
      if (killed && Date.now() >= killDeadline) {
        return resolve({ ok: false, error: new Error(`process group ${child.pid} survived SIGKILL verification window (${killVerifyMs}ms)`) });
      }
      // Keep the cleanup timer referenced so Node cannot hit beforeExit before escalation/reap settles.
      setTimeout(poll, pollIntervalMs);
    };
    poll();
  });
}

export function executeAsync(command, extraEnv, {
  signal,
  killGraceMs = 2000,
  killVerifyMs = 2000,
  stdioDrainMs = 1000,
  probeGroup = probeProcessGroup,
  terminate = terminateProcessTree,
} = {}) {
  return new Promise(resolve => {
    let settled = false;
    let spawned = false;
    let closed = false;
    let abortDeadline = null;
    let groupWaitPromise = null;
    let closeWaiter = null;
    const chunks = [];
    const child = spawn(command.command, command.args, {
      detached: process.platform !== 'win32',
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, ...extraEnv, ...command.env },
    });
    const destroyStdio = () => {
      child.stdout?.destroy();
      child.stderr?.destroy();
    };
    const ensureGroupWait = () => {
      if (abortDeadline === null) abortDeadline = Date.now() + killGraceMs;
      if (groupWaitPromise === null) {
        groupWaitPromise = waitForProcessGroupGone(child, abortDeadline, { killVerifyMs, probeGroup, terminate });
      }
      return groupWaitPromise;
    };
    const startTermination = () => {
      if (settled) return;
      if (abortDeadline === null) abortDeadline = Date.now() + killGraceMs;
      try {
        terminate(child, 'SIGTERM');
      } catch (error) {
        const cleanupError = new Error(`failed to SIGTERM process group ${child.pid}: ${error?.code ?? error?.message ?? error}`);
        void finish({ status: null, signal: null, cleanupError, skipGroupWait: true });
        return;
      }
      // Run bounded SIGTERM->SIGKILL->verify independently of `exit` so a live/unreapable leader cannot hang cancellation.
      void ensureGroupWait().then(check => {
        if (!settled && !check.ok) {
          void finish({ status: null, signal: null, cleanupError: check.error, skipGroupWait: true });
        }
      });
    };
    const waitForStdioDrain = () => {
      if (closed) return Promise.resolve();
      return new Promise(done => {
        const timer = setTimeout(() => {
          closeWaiter = null;
          destroyStdio();
          done();
        }, stdioDrainMs);
        closeWaiter = () => {
          clearTimeout(timer);
          closeWaiter = null;
          done();
        };
      });
    };
    const finish = async result => {
      if (settled) return;
      settled = true;
      signal?.removeEventListener('abort', onAbort);
      let cleanupError = result.cleanupError ?? null;
      if (!result.spawnError && !result.skipGroupWait) {
        const probe = probeGroup(child.pid);
        const shouldCleanGroup = Boolean(
          signal?.aborted || abortDeadline !== null || result.signal || probe.state !== 'gone',
        );
        if (shouldCleanGroup) {
          if (abortDeadline === null) abortDeadline = Date.now() + killGraceMs;
          if (groupWaitPromise === null) {
            try {
              terminate(child, 'SIGTERM');
            } catch (error) {
              cleanupError = new Error(`failed to SIGTERM process group ${child.pid}: ${error?.code ?? error?.message ?? error}`);
            }
          }
          if (!cleanupError) {
            const check = await ensureGroupWait();
            if (!check.ok) cleanupError = check.error;
          }
        }
      }
      if (result.spawnError || cleanupError) {
        destroyStdio();
        if (cleanupError) child.unref();
      } else {
        await waitForStdioDrain();
      }
      resolve({
        status: result.status,
        signal: result.signal,
        error: result.error ?? cleanupError ?? undefined,
        cleanupError: cleanupError ?? undefined,
        output: Buffer.concat(chunks).toString('utf8'),
      });
    };
    const onAbort = () => startTermination();
    if (signal?.aborted) onAbort();
    else signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout?.on('data', chunk => chunks.push(chunk));
    child.stderr?.on('data', chunk => chunks.push(chunk));
    child.once('spawn', () => { spawned = true; });
    child.once('close', () => {
      closed = true;
      closeWaiter?.();
    });
    child.once('error', error => {
      void finish({
        error,
        spawnError: !spawned,
        cleanupError: spawned ? error : null,
        skipGroupWait: spawned,
        status: null,
        signal: null,
      });
    });
    // Trigger group cleanup on leader exit rather than close so surviving grandchildren holding stdio open cannot hang cleanup.
    child.once('exit', (status, exitSignal) => { void finish({ status, signal: exitSignal }); });
  });
}

export function runSections(sections, run = command => execute(command), log = console.log) {
  validateSections(sections);
  let failed = false;
  for (const section of sections) {
    log(`::group::Design section (${section.id})`);
    try {
      for (const command of commandsFor(section)) {
        const result = run(command, section);
        if (result.signal) throw new Error(`${section.id}: terminated by ${result.signal}`);
        if (result.error || result.status !== 0) {
          failed = true;
          log(`::error::${section.id}: ${command.command} failed (${result.error?.message ?? result.status})`);
          break;
        }
      }
    } finally {
      log('::endgroup::');
    }
  }
  return failed ? 1 : 0;
}

class SlotPool {
  constructor(capacity) {
    this.capacity = capacity;
    this.used = 0;
    this.waiters = [];
  }

  acquire(slots, signal) {
    const need = Math.min(slots, this.capacity);
    if (signal?.aborted) return Promise.resolve(null);
    if (this.waiters.length === 0 && this.used + need <= this.capacity) {
      this.used += need;
      return Promise.resolve(() => this.#release(need));
    }
    return new Promise(resolve => {
      const waiter = { need, resolve, signal, onAbort: null };
      if (signal) {
        waiter.onAbort = () => {
          const index = this.waiters.indexOf(waiter);
          if (index >= 0) {
            this.waiters.splice(index, 1);
            this.#drain();
            resolve(null);
          }
        };
        signal.addEventListener('abort', waiter.onAbort, { once: true });
      }
      this.waiters.push(waiter);
    });
  }

  #release(need) {
    this.used -= need;
    this.#drain();
  }

  #drain() {
    while (this.waiters.length > 0 && this.used + this.waiters[0].need <= this.capacity) {
      const waiter = this.waiters.shift();
      if (waiter.onAbort) waiter.signal.removeEventListener('abort', waiter.onAbort);
      this.used += waiter.need;
      waiter.resolve(() => this.#release(waiter.need));
    }
  }
}

export async function runSectionsAsync(sections, {
  concurrency = resolveConcurrency(),
  run = executeAsync,
  log = console.log,
  write = text => process.stdout.write(text),
  baseTempDir = tmpdir(),
  signalTarget = process,
  killGraceMs = 2000,
  originalBatchSize = sections.length,
  evidence,
} = {}) {
  validateSections(sections);
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('invalid concurrency');
  const serial = concurrency === 1 || originalBatchSize === 1;
  if (serial && !evidence && run === executeAsync) return runSections(sections, undefined, log);
  if (serial && evidence) {
    return runSections(sections, (command, section) => execute(evidence.command(section, command)), log);
  }

  const ordered = orderSectionsForExecution(sections);
  const pool = new SlotPool(concurrency);
  const abortController = new AbortController();
  let failed = false;
  let fatalError = null;
  let nextIndex = 0;

  const parentSignalHandlers = [];
  if (signalTarget && typeof signalTarget.on === 'function' && typeof signalTarget.off === 'function') {
    for (const parentSignal of ['SIGINT', 'SIGTERM']) {
      const handler = () => {
        if (!fatalError) fatalError = new Error(`batch terminated by ${parentSignal}`);
        abortController.abort();
      };
      parentSignalHandlers.push([parentSignal, handler]);
      signalTarget.on(parentSignal, handler);
    }
  }

  async function runOne(section) {
    const sectionTmp = mkdtempSync(join(baseTempDir, `hqd-sec-${section.id}-`));
    const sectionEnv = { TMPDIR: sectionTmp, TMP: sectionTmp, TEMP: sectionTmp };
    const lines = [];
    let errorLine = null;
    let started = false;
    try {
      for (const rawCommand of commandsFor(section)) {
        if (abortController.signal.aborted) break;
        const { slots, command } = commandSlotPlan(section, rawCommand, concurrency);
        const release = await pool.acquire(slots, abortController.signal);
        if (!release) break;
        started = true;
        let result;
        try {
          if (abortController.signal.aborted) break;
          result = await run(evidence?.command(section, command) ?? command, sectionEnv, { signal: abortController.signal, section, slots, killGraceMs });
        } finally {
          release();
        }
        if (result.output) lines.push(result.output);
        if (result.signal) {
          if (!fatalError) {
            fatalError = new Error(`${section.id}: terminated by ${result.signal}`);
            abortController.abort();
          }
          break;
        }
        if (result.error || result.status !== 0) {
          failed = true;
          errorLine = `::error::${section.id}: ${command.command} failed (${result.error?.message ?? result.status})`;
          break;
        }
      }
    } finally {
      rmSync(sectionTmp, { recursive: true, force: true });
      if (started) {
        log(`::group::Design section (${section.id})`);
        for (const chunk of lines) write(chunk.endsWith('\n') ? chunk : `${chunk}\n`);
        if (errorLine) log(errorLine);
        log('::endgroup::');
      }
    }
  }

  const workerCount = Math.min(concurrency, ordered.length);
  try {
    await Promise.allSettled(Array.from({ length: workerCount }, async () => {
      try {
        while (!abortController.signal.aborted) {
          const index = nextIndex++;
          if (index >= ordered.length) return;
          await runOne(ordered[index]);
        }
      } catch (error) {
        if (!fatalError) fatalError = error;
        abortController.abort();
      }
    }));
  } finally {
    for (const [parentSignal, handler] of parentSignalHandlers) signalTarget.off(parentSignal, handler);
  }

  if (fatalError) throw fatalError;
  return failed ? 1 : 0;
}

export function main(args, env = process.env) {
  const sections = validateSections(JSON.parse(env.HQD_SECTIONS ?? 'null'));
  if (args[0] === 'plan' && args.length === 1) {
    const raw = env.HQD_BATCH_COUNT ?? '1';
    if (!/^[1-9]\d*$/.test(raw)) throw new Error('invalid batch count');
    const output = `batches=${JSON.stringify(planBatches(sections, Number(raw)))}\n`;
    if (env.GITHUB_OUTPUT) appendFileSync(env.GITHUB_OUTPUT, output);
    else process.stdout.write(output);
    return 0;
  }
  if (args[0] === 'run' && args.length === 1) {
    const concurrency = resolveConcurrency(env);
    if (concurrency === 1 || sections.length === 1) return runSections(sections);
    return runSectionsAsync(sections, { concurrency });
  }
  throw new Error('usage: design-sections.mjs plan|run (HQD_SECTIONS, HQD_BATCH_COUNT)');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = await main(process.argv.slice(2)); }
  catch (error) { console.error(`::error::${error.message}`); process.exitCode = 1; }
}
