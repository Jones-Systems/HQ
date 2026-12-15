import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { writeFile, access } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../../src/cli.ts';
import { conforms } from '../../src/schema.ts';
import { schemas } from '../../src/commands.ts';
import { scratch } from '../write-fixtures.mjs';
import { withService, plannerRoot } from './service.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const exec = promisify(execFile);
const optIn = process.env.HQ_CLI_E2E === '1' ? false : 'Set HQ_CLI_E2E=1 to run the in-tree synthetic Planner E2E';
const instant = '2030-01-02T12:00:00Z';
// Live-clock calls (`frozen = false`) spawn the real `bin/hq` executable subprocess; frozen-clock calls run the real
// CLI `run()` entrypoint in-process over real HTTP to the disposable Planner so tests avoid ~30 redundant Node boots.
const cliFor = origin => async (args, frozen = true, expectOk = true) => {
  let stdout;
  if (frozen) {
    const outcome = await run(['--planner-url', origin, ...args], { env: { ...process.env, HQ_PLANNER_URL: origin }, clock: () => new Date(instant) });
    stdout = JSON.stringify(outcome.result) + '\n';
    if (expectOk) assert.equal(outcome.exitCode, 0, stdout);
  } else {
    ({ stdout } = await exec(process.execPath, [resolve(here, '../../bin/hq'), '--planner-url', origin, ...args], { env: { ...process.env, HQ_PLANNER_URL: origin }, timeout: 15000, maxBuffer: 4 * 1024 * 1024 }).catch(error => { if (expectOk || typeof error.stdout !== 'string') throw error; return error; }));
  }
  const lines = stdout.trim().split('\n'); assert.equal(lines.length, 1, stdout);
  const result = JSON.parse(lines[0]); assert.equal(result.schema, 'hq.cli.result/v1'); if (expectOk) assert.equal(result.ok, true, stdout);
  assert.equal(conforms(schemas().find(c => c.id === result.command).output, result), true, result.command);
  return result;
};
// Store a row the current validator would refuse, as a legacy or pre-upgrade record.
const seedRow = (column, value) => async data => {
  const script = 'import sys\nfrom planning.store import Store\nstore = Store(sys.argv[1])\n_, created, _ = store.create_item({"title": "Seeded legacy row"})\nstore._conn.execute(f"UPDATE items SET {sys.argv[2]} = ? WHERE id = ?", (sys.argv[3], created["item"]["id"]))\nstore.close()';
  await exec('python3', ['-c', script, data, column, JSON.stringify(value)], { cwd: plannerRoot, env: { ...process.env, PYTHONDONTWRITEBYTECODE: '1' }, timeout: 15000 });
};
const target = { version: 1, domain: 'work', projectId: 'synthetic-project', kind: 'item', entityId: 'target01', title: 'Synthetic target', returnDestination: { domain: 'work', destination: 'item/target01' }, sourceRevision: '4', workspaceId: 'synthetic-workspace' };

test('in-tree Planner: five-item owner example, discovery, separate dates, replay and HQ references', { skip: optIn }, async () => {
  let ownedRoot, servicePid;
  await withService(async ({ origin, root, pid }) => {
    ownedRoot = root; servicePid = pid;
    const save = async (name, value) => { const path = resolve(root, name); await writeFile(path, JSON.stringify(value)); return path; };
    const cli = cliFor(origin);
    const status = await cli(['planner', 'status']);
    assert.ok(status.data.features.includes('items.batch_create')); assert.ok(status.data.features.includes('requests.replay'));
    assert.ok(status.data.features.includes('hq-references-v1'), 'The accepted HQ references backend must be integrated before qualifying this E2E');
    const board = await cli(['planner', 'boards']);
    assert.equal(board.data.multiple_boards, false); assert.equal(board.data.boards[0].id, 'planner:main'); assert.equal(board.data.boards[0].columns.length, 7);
    const now = await cli(['planner', 'now']);
    assert.equal(now.data.today, '2030-01-02'); assert.equal(now.data.tomorrow, '2030-01-03'); assert.equal(now.data.weekdays.Friday[0], '2030-01-04');
    const items = Array.from({ length: 5 }, (_, index) => ({ title: `Synthetic owner task ${index + 1}`, area: 'Owner example', dates: [{ kind: 'target', value: index < 3 ? '2030-01-02' : '2030-01-03' }, { kind: 'deadline', value: index < 3 ? '2030-01-04' : '2030-01-08' }] }));
    const spec = await save('batch.json', { schema: 'hq.planner.batch-create/v1', board: 'planner:main', items });
    const created = await cli(['planner', 'items', 'create-batch', '--spec-file', spec, '--request-id', 'owner-example-atomic']);
    assert.equal(created.effect, 'applied'); assert.equal(created.data.mode, 'atomic'); assert.equal(created.data.results.length, 5);
    const ids = created.data.results.map(r => r.item.id); assert.equal(new Set(ids).size, 5);
    const filtered = async (kind, day) => (await cli(['planner', 'items', 'list', '--area', 'Owner example', '--date-kind', kind, '--from', day, '--to', day])).data.items;
    for (const [kind, day, expected] of [['target', '2030-01-02', ids.slice(0, 3)], ['target', '2030-01-03', ids.slice(3)], ['deadline', '2030-01-04', ids.slice(0, 3)], ['deadline', '2030-01-08', ids.slice(3)], ['deadline', '2030-01-02', []]]) {
      const found = await filtered(kind, day); assert.deepEqual(found.map(i => i.id).sort(), [...expected].sort());
      for (const value of found) assert.deepEqual(value.dates.map(d => [d.kind, d.value]), items[ids.indexOf(value.id)].dates.map(d => [d.kind, d.value]));
    }
    const known = await save('known.json', created);
    for (const suffix of [['--check'], []]) {
      const replayed = await cli(['planner', 'replay', '--request-file', known, ...suffix]);
      assert.equal(replayed.effect, 'replayed'); assert.equal(replayed.data.outcome, 'replayed'); assert.deepEqual(replayed.data.response.items.map(i => i.id), ids);
      assert.equal(replayed.replay.body_b64, created.replay.body_b64); assert.equal(replayed.replay.sent_after_version, created.replay.sent_after_version);
    }
    const fresh = await save('unsent.json', { ...created.replay, request_id: 'fresh-unsent-request', method: 'POST', path: '/api/items', body_b64: Buffer.from(JSON.stringify({ fields: { title: 'Never sent' } })).toString('base64'), sent_after_version: (await cli(['planner', 'status'])).data.state_version });
    const checked = await cli(['planner', 'replay', '--request-file', fresh, '--check']);
    assert.equal(checked.data.outcome, 'not_applied'); assert.equal(checked.effect, 'none');
    assert.equal((await cli(['planner', 'items', 'list', '--area', 'Owner example'])).data.items.length, 5);
    const sequentialSpec = await save('sequential.json', { schema: 'hq.planner.batch-create/v1', board: 'planner:main', items: [{ title: 'Sequential one' }, { title: 'Sequential two' }] });
    const sequential = await cli(['planner', 'items', 'create-batch', '--mode', 'sequential', '--spec-file', sequentialSpec]);
    assert.equal(sequential.data.mode, 'sequential'); assert.deepEqual(sequential.data.results.map(r => r.status), ['created', 'created']);
    const progress = await save('progress.json', sequential);
    const resumed = await cli(['planner', 'items', 'create-batch', '--resume-from', progress]);
    assert.equal(resumed.effect, 'none'); assert.deepEqual(resumed.data.results.map(r => r.item.id), sequential.data.results.map(r => r.item.id));
    const liveNow = await cli(['planner', 'now'], false);
    const state = await (await fetch(`${origin}/api/state`)).json();
    const serviceDay = new Intl.DateTimeFormat('en-CA', { timeZone: state.settings.default_tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(state.server_time));
    assert.equal(liveNow.data.today, serviceDay);
    const relative = await cli(['planner', 'items', 'create', '--title', 'Relative echo', '--planned', 'today', '--due', 'tomorrow'], false);
    assert.deepEqual(relative.data.dates, [{ input: 'today', resolved: serviceDay, tz: state.settings.default_tz, today: serviceDay }, { input: 'tomorrow', resolved: liveNow.data.tomorrow, tz: state.settings.default_tz, today: serviceDay }]);
    const fields = await save('references.json', { title: 'HQ linked', references: [{ kind: 'hq', label: 'Link', target }] });
    const linked = await cli(['planner', 'items', 'create', '--fields-file', fields]);
    assert.deepEqual(linked.data.item.references[0].target, target);
    const patch = await save('patch.json', { references: [{ ...linked.data.item.references[0], target: { ...target, sourceRevision: '5' } }] });
    const updated = await cli(['planner', 'items', 'update', linked.data.item.id, '--revision', String(linked.data.item.revision), '--fields-file', patch]);
    const read = await cli(['planner', 'items', 'get', linked.data.item.id]);
    assert.deepEqual(read.data.item.references, updated.data.item.references); assert.equal(read.data.item.references[0].target.sourceRevision, '5');
    const listed = await cli(['planner', 'items', 'list']);
    assert.deepEqual(listed.data.items.find(i => i.id === linked.data.item.id).references, read.data.item.references);
    assert.equal(listed.data.items.some(i => i.title === 'Never sent'), false);
    const wikiTarget = { ...target, domain: 'wiki', projectId: 'remote-wiki-project', workspaceId: 'remote-wiki-workspace', kind: 'page', entityId: 'docs/guide.md', title: 'Synthetic wiki page', sourceRevision: 'wiki-c1:' + 'a'.repeat(64), returnDestination: { domain: 'work', destination: `item/${linked.data.item.id}` } };
    const wikiFields = await save('wiki-reference.json', { title: 'Wiki linked', references: [{ kind: 'hq', label: 'Wiki link', target: wikiTarget }] });
    const wikiLinked = await cli(['planner', 'items', 'create', '--fields-file', wikiFields]);
    assert.deepEqual(wikiLinked.data.item.references[0].target, wikiTarget);
    const wikiRead = await cli(['planner', 'items', 'get', wikiLinked.data.item.id]);
    assert.deepEqual(wikiRead.data.item.references, wikiLinked.data.item.references);
    const wikiPatch = await save('wiki-patch.json', { references: [{ ...wikiRead.data.item.references[0], target: { ...wikiTarget, sourceRevision: 'wiki-c1:' + 'b'.repeat(64) } }] });
    const wikiUpdated = await cli(['planner', 'items', 'update', wikiRead.data.item.id, '--revision', String(wikiRead.data.item.revision), '--fields-file', wikiPatch]);
    assert.equal(wikiUpdated.data.item.revision, wikiRead.data.item.revision + 1);
    assert.deepEqual(wikiUpdated.data.item.references[0].target, { ...wikiTarget, sourceRevision: 'wiki-c1:' + 'b'.repeat(64) });
    const stale = await cli(['planner', 'items', 'update', wikiRead.data.item.id, '--revision', String(wikiRead.data.item.revision), '--fields-file', wikiPatch], true, false);
    assert.equal(stale.ok, false); assert.equal(stale.effect, 'none'); assert.equal(stale.error.code, 'revision_conflict');
    const wikiListed = (await cli(['planner', 'items', 'list'])).data.items.find(i => i.id === wikiRead.data.item.id);
    assert.deepEqual(wikiListed.references, wikiUpdated.data.item.references);
    const beforeInvalid = (await cli(['planner', 'status'])).data.state_version;
    for (const badTarget of [{ ...wikiTarget, version: 2 }, { ...wikiTarget, extra: true }, { ...wikiTarget, returnDestination: { domain: 'wiki', destination: 'https:example' } }]) {
      const invalid = await fetch(`${origin}/api/items`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Planning-Request': '1' }, body: JSON.stringify({ fields: { title: 'Invalid Wiki', references: [{ kind: 'hq', target: badTarget }] } }) });
      assert.equal(invalid.status, 400);
      assert.equal((await invalid.json()).errors[0].message, 'Reference 1 has an invalid HQ target.');
    }
    assert.equal((await cli(['planner', 'status'])).data.state_version, beforeInvalid);
  });
  await assert.rejects(access(ownedRoot), { code: 'ENOENT' });
  assert.throws(() => process.kill(servicePid, 0), { code: 'ESRCH' });
});

test('in-tree service cleanup preserves deliberate failure and removes its child and scratch', { skip: optIn }, async () => {
  let ownedRoot, servicePid;
  await assert.rejects(withService(async ({ root, pid }) => { ownedRoot = root; servicePid = pid; throw Error('deliberate synthetic failure'); }), /deliberate synthetic failure/);
  await assert.rejects(access(ownedRoot), { code: 'ENOENT' });
  assert.throws(() => process.kill(servicePid, 0), { code: 'ESRCH' });
});

test('in-tree service crash mid-test surfaces the child exit, not only a refused request', { skip: optIn }, async () => {
  let ownedRoot, servicePid;
  const failure = await withService(async ({ origin, root, pid }) => {
    ownedRoot = root; servicePid = pid;
    process.kill(pid, 'SIGKILL');
    for (let attempt = 0; attempt < 100; attempt++) await fetch(`${origin}/api/version`, { signal: AbortSignal.timeout(1000) });
    throw Error('Killed service kept answering');
  }).then(() => assert.fail('withService resolved after its service was killed'), error => error);
  assert.ok(failure instanceof AggregateError, String(failure));
  assert.match(failure.message, /exited unexpectedly \(SIGKILL\)/);
  await assert.rejects(access(ownedRoot), { code: 'ENOENT' });
  assert.throws(() => process.kill(servicePid, 0), { code: 'ESRCH' });
});

// HQR-A8 (#82) against the real Planner: `dates` is a replacement array, so `update --due` used to send one date and
// delete the item's others. The flag is now refused before any send, and the documented path (the complete array from
// `items get`, edited, in --fields-file) changes the deadline and keeps the target.
test('in-tree Planner: items update --due keeps the item\'s other dates', { skip: optIn }, async () => {
  await withService(async ({ origin, root }) => {
    const cli = cliFor(origin);
    const created = (await cli(['planner', 'items', 'create', '--title', 'Two dates', '--planned', '2030-01-05', '--due', '2030-01-09'])).data.item;
    const kinds = item => item.dates.map(({ kind, value }) => [kind, value]);
    assert.deepEqual(kinds(created), [['target', '2030-01-05'], ['deadline', '2030-01-09']]);
    // A usage failure answers as `hq.usage`, which has no command output schema, so this call bypasses `cliFor`.
    const failed = await exec(process.execPath, [resolve(here, 'driver.mjs'), instant, '--planner-url', origin, 'planner', 'items', 'update', created.id, '--revision', String(created.revision), '--due', '2030-01-20'], { timeout: 15000 })
      .then(() => assert.fail('update --due must not succeed'), error => error);
    assert.equal(failed.code, 2);
    const refused = JSON.parse(failed.stdout);
    assert.equal(refused.ok, false); assert.equal(refused.effect, 'none'); assert.equal(refused.error.code, 'usage_error');
    const kept = (await cli(['planner', 'items', 'get', created.id])).data.item;
    assert.equal(kept.revision, created.revision); assert.deepEqual(kept.dates, created.dates);
    const fields = resolve(root, 'due.json');
    await writeFile(fields, JSON.stringify({ dates: kept.dates.map(d => d.kind === 'deadline' ? { ...d, value: '2030-01-20' } : d) }));
    const updated = (await cli(['planner', 'items', 'update', created.id, '--revision', String(kept.revision), '--fields-file', fields])).data.item;
    assert.deepEqual(kinds(updated), [['target', '2030-01-05'], ['deadline', '2030-01-20']]);
    assert.deepEqual(kinds((await cli(['planner', 'items', 'get', created.id])).data.item), kinds(updated));
  });
});

// Cross-component regressions for the HQR-A3 server fixes: WHATWG URL ports, read-time date derivation and
// lone-surrogate rejection. Each seeds a legacy row directly into the scratch store.
const legacyRef = { id: 'legacyp1', kind: 'url', label: 'Typo port', url: 'http://example.com:abc/' };
test('stored legacy URL with a non-numeric port stays readable through the CLI', { skip: optIn }, async () => {
  await withService(async ({ origin }) => {
    const cli = cliFor(origin);
    const [listed] = (await cli(['planner', 'items', 'list'])).data.items;
    assert.deepEqual(listed.references, [legacyRef]);
    assert.deepEqual((await cli(['planner', 'items', 'get', listed.id])).data.item.references, [legacyRef]);
  }, { seed: seedRow('refs', [legacyRef]) });
});

const gapDate = { id: 'gapdate1', kind: 'event', precision: 'day', value: '2030-03-10', time: '02:30', end_time: null, tz: 'America/New_York', note: '' };
test('snapshot stays readable with a stored DST-gap time', { skip: optIn }, async () => {
  await withService(async ({ origin }) => {
    const [listed] = (await cliFor(origin)(['planner', 'items', 'list'])).data.items;
    assert.deepEqual(listed.dates.map(({ id, value, time, tz }) => ({ id, value, time, tz })), [{ id: gapDate.id, value: gapDate.value, time: gapDate.time, tz: gapDate.tz }]);
  }, { seed: seedRow('dates', [gapDate]) });
});

test('snapshot stays readable after a lone-surrogate HQ target write attempt', { skip: optIn }, async () => {
  await withService(async ({ origin, root }) => {
    const cli = cliFor(origin), fields = resolve(root, 'surrogate.json');
    await writeFile(fields, JSON.stringify({ title: 'Surrogate', references: [{ kind: 'hq', target: { ...target, title: 'Broken \ud800 title' } }] }));
    const attempt = await cli(['planner', 'items', 'create', '--fields-file', fields], true, false);
    assert.ok(attempt.ok || attempt.error.code === 'validation_error', JSON.stringify(attempt.error));
    assert.equal((await fetch(`${origin}/api/state`)).status, 200);
    await cli(['planner', 'items', 'list']);
  });
});

for (const signal of ['SIGINT', 'SIGTERM']) test(`in-tree service ${signal} cancellation cleans its exact scratch and child`, { skip: optIn }, async () => {
  const runner = spawn(process.execPath, [resolve(here, 'cancel.mjs')], { stdio: ['ignore', 'pipe', 'pipe'] });
  let owned;
  try {
    owned = await new Promise((done, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(Error('Cancellation fixture timed out')), 15000);
      runner.once('error', error => { clearTimeout(timer); reject(error); });
      runner.once('exit', code => { clearTimeout(timer); reject(Error(`Cancellation fixture exited early: ${code}`)); });
      runner.stdout.on('data', chunk => { output += chunk; if (output.includes('\n')) { clearTimeout(timer); done(JSON.parse(output.trim())); } });
    });
    const exited = new Promise((done, reject) => {
      const timer = setTimeout(() => reject(Error('Cancellation cleanup timed out')), 10000);
      runner.once('exit', (code, exitSignal) => { clearTimeout(timer); done({ code, signal: exitSignal }); });
    });
    runner.kill(signal);
    assert.deepEqual(await exited, { code: signal === 'SIGINT' ? 130 : 143, signal: null });
    await assert.rejects(access(owned.root), { code: 'ENOENT' });
    assert.throws(() => process.kill(owned.pid, 0), { code: 'ESRCH' });
  } finally {
    if (runner.exitCode === null && runner.signalCode === null) {
      await new Promise(done => { runner.once('close', done); runner.kill('SIGTERM'); });
    }
  }
});

for (const signal of ['SIGINT', 'SIGTERM']) test(`write-fixtures scratch with parallel services ${signal} tears down every child and scratch`, { skip: optIn }, async () => {
  const script = `import { scratch } from ${JSON.stringify(new URL('../write-fixtures.mjs', import.meta.url).href)};
    import { withService } from ${JSON.stringify(new URL('./service.mjs', import.meta.url).href)};
    const files = await scratch({ after() {} });
    const ready = [];
    await Promise.all([0, 1].map(() => withService(async ({ root, pid }) => {
      ready.push({ root, pid });
      if (ready.length === 2) process.stdout.write(JSON.stringify({ scratchRoot: files.root, services: ready }) + '\\n');
      await new Promise(() => {});
    })));`;
  const runner = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const owned = await new Promise((done, reject) => {
      let output = '';
      const timer = setTimeout(() => reject(Error('Parallel cancellation fixture timed out')), 15000);
      runner.once('error', error => { clearTimeout(timer); reject(error); });
      runner.once('exit', code => { clearTimeout(timer); reject(Error(`Parallel cancellation fixture exited early: ${code}`)); });
      runner.stdout.on('data', chunk => { output += chunk; if (output.includes('\n')) { clearTimeout(timer); done(JSON.parse(output.trim())); } });
    });
    const exited = new Promise((done, reject) => {
      const timer = setTimeout(() => reject(Error('Parallel cancellation cleanup timed out')), 10000);
      runner.once('exit', (code, exitSignal) => { clearTimeout(timer); done({ code, signal: exitSignal }); });
    });
    runner.kill(signal);
    assert.deepEqual(await exited, { code: signal === 'SIGINT' ? 130 : 143, signal: null });
    await assert.rejects(access(owned.scratchRoot), { code: 'ENOENT' });
    for (const svc of owned.services) {
      await assert.rejects(access(svc.root), { code: 'ENOENT' });
      assert.throws(() => process.kill(svc.pid, 0), { code: 'ESRCH' });
    }
  } finally {
    if (runner.exitCode === null && runner.signalCode === null) {
      await new Promise(done => { runner.once('close', done); runner.kill('SIGTERM'); });
    }
  }
});

test('delayed mkdtemp racing with SIGTERM never spawns a child or leaks scratch', { skip: optIn }, async t => {
  const files = await scratch(t);
  const reportPath = files.path('shutdown-report.json');
  const script = `import { writeFileSync } from 'node:fs';
    import fsPromises from 'node:fs/promises';
    import cp from 'node:child_process';
    import { syncBuiltinESMExports } from 'node:module';
    const reportPath = ${JSON.stringify(reportPath)};
    const origMkdtemp = fsPromises.mkdtemp, origSpawn = cp.spawn;
    let mkdtempCalls = 0, spawnCalls = 0, secondSeedCalls = 0, thirdSeedCompleted = 0;
    let releaseDelayed, releaseSeed, delayedRoot, thirdRoot;
    const spawnedPids = [];
    const saveReport = () => writeFileSync(reportPath, JSON.stringify({
      delayedRoot, thirdRoot, spawnCalls, secondSeedCalls, thirdSeedCompleted, spawnedPids,
    }));
    const delayedStarted = new Promise(done => { globalThis.__onDelayed = done; });
    const seedStarted = new Promise(done => { globalThis.__onSeedStarted = done; });
    fsPromises.mkdtemp = async (...args) => {
      mkdtempCalls++;
      if (mkdtempCalls === 2) {
        globalThis.__onDelayed();
        await new Promise(done => { releaseDelayed = done; });
        delayedRoot = await origMkdtemp(...args);
        saveReport();
        return delayedRoot;
      }
      const dir = await origMkdtemp(...args);
      if (mkdtempCalls === 3) {
        thirdRoot = dir;
        saveReport();
      }
      return dir;
    };
    cp.spawn = (...args) => {
      spawnCalls++;
      const child = origSpawn(...args);
      if (child.pid) spawnedPids.push(child.pid);
      saveReport();
      return child;
    };
    process.on('exit', saveReport);
    syncBuiltinESMExports();
    const { withService } = await import(${JSON.stringify(new URL('./service.mjs', import.meta.url).href)});
    process.prependListener('SIGTERM', () => {
      setTimeout(() => { releaseDelayed?.(); releaseSeed?.(); }, 40);
    });
    const first = withService(async ({ root, pid }) => {
      const second = withService(async () => { throw Error('delayed service must not run'); }, {
        seed: async () => { secondSeedCalls++; saveReport(); },
      }).catch(() => {});
      await delayedStarted;
      const third = withService(async () => { throw Error('seeded service must not run'); }, {
        seed: async () => {
          globalThis.__onSeedStarted();
          await new Promise(done => { releaseSeed = done; });
          thirdSeedCompleted++;
          saveReport();
        },
      }).catch(() => {});
      await seedStarted;
      process.stdout.write(JSON.stringify({ firstRoot: root, firstPid: pid }) + '\\n');
      await Promise.all([second, third]);
      await new Promise(() => {});
    });
    await first;`;
  const runner = spawn(process.execPath, ['--input-type=module', '-e', script], { stdio: ['ignore', 'pipe', 'pipe'] });
  let stderr = '';
  runner.stderr.on('data', chunk => { stderr += chunk; });
  try {
    const first = await new Promise((done, reject) => {
      let buf = '';
      const timer = setTimeout(() => reject(Error(`Timed out waiting for startup: ${stderr}`)), 15000);
      runner.once('error', error => { clearTimeout(timer); reject(error); });
      runner.once('exit', code => { clearTimeout(timer); reject(Error(`Exited early (${code}): ${stderr}`)); });
      runner.stdout.on('data', chunk => {
        buf += chunk;
        for (const line of buf.split('\n').slice(0, -1)) {
          const msg = JSON.parse(line);
          if (msg.firstPid) { clearTimeout(timer); done(msg); }
        }
        buf = buf.slice(buf.lastIndexOf('\n') + 1);
      });
    });
    const exited = new Promise((done, reject) => {
      const timer = setTimeout(() => reject(Error(`Timed out waiting for exit: ${stderr}`)), 10000);
      runner.once('exit', (code, exitSignal) => { clearTimeout(timer); done({ code, signal: exitSignal }); });
    });
    runner.kill('SIGTERM');
    assert.deepEqual(await exited, { code: 143, signal: null }, stderr);
    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.ok(report.delayedRoot, `expected delayed mkdtemp to complete before exit; saw ${JSON.stringify(report)}`);
    assert.ok(report.thirdRoot, `expected third mkdtemp to complete before exit; saw ${JSON.stringify(report)}`);
    assert.equal(report.secondSeedCalls, 0, 'service unblocking from mkdtemp after shutdown must not run seed');
    assert.equal(report.thirdSeedCompleted, 1, 'expected in-flight seed to complete during shutdown');
    assert.equal(report.spawnCalls, 1, 'services unblocking during shutdown must not spawn a child');
    assert.deepEqual(report.spawnedPids, [first.firstPid]);
    await assert.rejects(access(first.firstRoot), { code: 'ENOENT' });
    await assert.rejects(access(report.delayedRoot), { code: 'ENOENT' });
    await assert.rejects(access(report.thirdRoot), { code: 'ENOENT' });
    assert.throws(() => process.kill(first.firstPid, 0), { code: 'ESRCH' });
    await assert.rejects(access(report.delayedRoot), { code: 'ENOENT' });
  } finally {
    if (runner.exitCode === null && runner.signalCode === null) {
      await new Promise(done => { runner.once('close', done); runner.kill('SIGTERM'); });
    }
  }
});
