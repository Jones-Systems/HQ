'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { withOwnedDirectory } = require('../owned-directory.cjs');
const diagnostics = require('../fixtures/native-diagnostics.cjs');
const { ownedProcesses } = require('../native-smoke.cjs');
const scratch = path.resolve(__dirname, '../.scratch');
const sentinel = 'PRIVATE_SENTINEL_FOREIGN_IDENTIFIER';
const write = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)); };

const uidClass = { effective: 'root', real: 'caller', saved: 'other' };
const attestation = {
  platform: { ok: true, valid: true, platform: true, adhoc: false, identifier: 'com.example.platform-tool', teamId: null, cdhash: 'f'.repeat(40) },
  adhoc: { ok: true, valid: true, platform: false, adhoc: true, identifier: sentinel, teamId: null, cdhash: 'f'.repeat(40) },
  certificate: { ok: true, valid: true, platform: false, adhoc: false, identifier: sentinel, teamId: 'EXAMPLE123', cdhash: 'f'.repeat(40) },
};
const unresolved = (pid, csops, ppid = 1) => ({ pid, ppid, start: `start-${pid}`, boot: 'boot', executable: null, pathError: 'ENOENT', uidClass: { ...uidClass }, csops: { ...csops } });
const named = (pid, executable, ppid = 1) => ({ pid, ppid, start: `start-${pid}`, boot: 'boot', executable });

test('native smoke cleanup owns unnamed executables through the shared policy and keeps every held one', async () => {
  const root = path.resolve('/synthetic/native-root');
  const table = { complete: true, boot: 'boot', processes: [
    named(10, path.join(root, 'HQ Updater Test.app/Contents/MacOS/HQ Updater Test')),
    named(11, '/usr/bin/unrelated'),
    unresolved(12, attestation.platform, 10),
    unresolved(13, { ...attestation.adhoc, identifier: 'org.jones-systems.hq.updater-test.sleeper' }),
    unresolved(14, attestation.platform),
    unresolved(15, attestation.certificate),
    unresolved(16, attestation.adhoc),
    unresolved(17, { ...attestation.certificate, cdhash: 'a'.repeat(40) }),
  ] };
  let hashed = 0;
  const owned = await ownedProcesses(table, root, { codeHashes: async () => { hashed++; return new Set(['a'.repeat(40)]); } });
  // Owned root, lineage, HQ identity, held ad-hoc and owned code hash stay; platform and third-party code clear.
  assert.deepEqual(owned.map(item => item.pid), [10, 12, 13, 16, 17]);
  assert.equal(hashed, 1);
  const unreadable = await ownedProcesses(table, root, { codeHashes: async () => { throw new Error('unreadable'); } });
  assert.deepEqual(unreadable.map(item => item.pid), [10, 12, 13, 15, 16, 17], 'unreadable owned code holds certificate-signed rows');
  assert.deepEqual((await ownedProcesses({ ...table, processes: table.processes.slice(0, 2) }, root)).map(item => item.pid), [10]);
});

test('writer-unresolved refusals project only closed decision, basis, signature and UID classes', async t => {
  t.mock.method(fs, 'fsyncSync', () => {});
  await withOwnedDirectory(scratch, 'unresolved-projection-', async root => {
    const runRoot = path.join(root, 'run'), stateRoot = path.join(runRoot, 'lifecycle/state');
    fs.mkdirSync(stateRoot, { recursive: true });
    const directory = path.join(root, 'fixture');
    const valid = { decision: 'hold', basis: 'attestation', csClass: 'adhoc', uidClass, errno: 2 };
    const refusal = unresolvedValue => ({ guard: 'writer-unresolved', ownerRelation: 'other', helperRelation: 'other', liveness: 'live', writerRelation: 'unknown', unresolved: unresolvedValue });
    const cases = [
      [valid, true],
      [{ decision: 'block', basis: 'code-hash', csClass: 'certificate', uidClass, errno: 2 }, true],
      [{ decision: 'block', basis: 'signing-identity', csClass: 'unavailable', uidClass, errno: 2 }, true],
      [{ ...valid, basis: 'code-hash' }, false],
      [{ ...valid, decision: 'clear', basis: 'platform' }, false],
      [{ ...valid, csClass: sentinel }, false],
      [{ ...valid, errno: 1 }, false],
      [{ ...valid, identifier: sentinel }, false],
      [{ ...valid, uidClass: { ...uidClass, effective: sentinel } }, false],
      [{ ...valid, uidClass: { ...uidClass, uid: 0 } }, false],
    ];
    for (const [index, [unresolvedValue, accepted]] of cases.entries()) {
      const buildSequence = index + 1;
      write(path.join(directory, 'diagnostic-binding.json'), { runRoot, stateRoot, buildSequence });
      assert.equal(diagnostics.fixtureReporter(directory, 'bootstrap')('error', Object.assign(new Error(sentinel), { code: unresolvedValue.decision === 'block' ? 'busy' : 'recovery-required', refusal: refusal(unresolvedValue) })), true);
      const raw = fs.readFileSync(path.join(stateRoot, `diagnostic-bootstrap-${buildSequence}-error.json`), 'utf8');
      assert.equal(raw.includes(sentinel), false);
      const projected = JSON.parse(raw).refusal;
      if (accepted) {
        assert.equal(projected.guard, 'writer-unresolved');
        assert.deepEqual(projected.unresolved, unresolvedValue);
      } else assert.deepEqual(projected, { status: 'unavailable', reason: 'invalid-refusal' });
    }
  });
});
