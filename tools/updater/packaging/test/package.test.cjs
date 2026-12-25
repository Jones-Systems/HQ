'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { EventEmitter } = require('node:events');
const { PRODUCT, SYNTHETIC, REPOSITORY, WORKFLOW, buildReceipt } = require('../identity.cjs');
const { populateApplication, copyRuntimeDependencies, markArchiveNames, archiveMetrics, manifestFor } = require('../package.cjs');
const { assertReleaseContext } = require('../release-guard.cjs');
const { withOwnedDirectory } = require('../owned-directory.cjs');

const scratch = path.resolve(__dirname, '../.scratch');
const notaryAccepted = fs.readFileSync(path.join(__dirname, 'fixtures/notary-accepted.json'), 'utf8');
const receipt = overrides => buildReceipt({ sourceSha: 'a'.repeat(40), sourceTree: 'b'.repeat(40), version: '0.1.0', buildSequence: 17, channel: 'preview', compatibilityEpoch: `hq1-${'c'.repeat(64)}`, architecture: 'arm64', ...overrides });
const put = (root, name, value) => { const file = path.join(root, name); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value)); };
const load = (root, name) => JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'));

function ciRunnerFixture(cpuPercentages, { memory = 1024, exitCode = 0 } = {}) {
  const { runInNewContext } = require('node:vm');
  const events = new EventEmitter();
  const samples = [], delays = [], launches = [];
  let ticks = 0, idle = 0, reads = 0;
  const fakeOs = {
    cpus() {
      if (reads++ % 2) { ticks += 100; idle += 100 - cpuPercentages[Math.min((reads - 2) / 2, cpuPercentages.length - 1)]; }
      return [{ times: { idle, user: ticks - idle } }];
    },
    freemem: () => memory, totalmem: () => 4096,
  };
  const module = { exports: {} };
  const fakeProcess = Object.assign(events, { env: {}, stdout: { write: text => samples.push(JSON.parse(text)) } });
  const fakeRequire = name => name === 'node:os' ? fakeOs : name === 'node:child_process' ? {
    spawn(command, args, options) {
      launches.push({ command, args, options });
      const child = new EventEmitter();
      queueMicrotask(() => { child.exitCode = exitCode; child.emit('exit', exitCode, null); });
      return child;
    },
  } : require(name);
  runInNewContext(fs.readFileSync(path.join(__dirname, '../ci-run.cjs'), 'utf8'), {
    require: fakeRequire, module, process: fakeProcess,
    setTimeout: (resolve, ms) => { delays.push(ms); queueMicrotask(resolve); },
  });
  return { run: module.exports.run, samples, delays, launches };
}

test('CI admission resamples a busy host before exactly one command start', async () => {
  const fixture = ciRunnerFixture([90, 85, 20]);
  assert.equal(await fixture.run(['fixture-command', 'literal-arg']), 0);
  assert.deepEqual(fixture.samples.map(sample => sample.starts), [0, 0, 1]);
  assert.equal(fixture.launches.length, 1);
  assert.equal(fixture.launches[0].command, 'fixture-command');
  assert.deepEqual(fixture.launches[0].args, ['literal-arg']);
  assert.equal(fixture.launches[0].options.env.CMAKE_BUILD_PARALLEL_LEVEL, '1');
  assert.ok(fixture.delays.reduce((sum, delay) => sum + delay, 0) <= 55_000);
});

test('CI admission bounds busy waits, fails closed on missing memory and never retries a started command', async () => {
  const busy = ciRunnerFixture([85]);
  await assert.rejects(busy.run(['fixture-command']), /CI command held/);
  assert.equal(busy.launches.length, 0);
  assert.equal(busy.samples.length, 10);
  assert.ok(busy.delays.reduce((sum, delay) => sum + delay, 0) <= 55_000);
  const missing = ciRunnerFixture([20], { memory: 0 });
  await assert.rejects(missing.run(['fixture-command']), /CI command held/);
  assert.equal(missing.launches.length, 0);
  assert.equal(missing.samples.length, 1);
  const failed = ciRunnerFixture([20], { exitCode: 17 });
  assert.equal(await failed.run(['fixture-command']), 17);
  assert.equal(failed.launches.length, 1);
  assert.equal(failed.samples.length, 1);
});

test('packaged layout carries exact receipt, nested hosts, bootstrap and transitive runtime dependencies', async () => {
  await withOwnedDirectory(scratch, 'layout-', async root => {
    const source = path.join(root, 'source'), target = path.join(root, 'app');
    put(source, 'package.json', { name: 'hq', productName: 'HQ', version: '0.1.0', dependencies: { verifier: '1.2.3' } });
    put(source, 'apps/desktop/package.json', { dependencies: { '@hq/contracts': '0.1.0' } });
    for (const name of ['apps/desktop/dist/index.html', 'apps/desktop/dist-electron/main.js', 'apps/desktop/dist-electron/preload.cjs', 'apps/desktop/dist-electron/design-host/modules/design/app/storage/node.js', 'apps/desktop/dist-electron/wiki-host/apps/desktop/electron/wiki-runtime.mjs', 'tools/updater/bootstrap.cjs']) put(source, name, name);
    put(source, 'tools/updater/process-inventory', 'injected native executable fixture; never run');
    fs.chmodSync(path.join(source, 'tools/updater/process-inventory'), 0o755);
    put(source, 'tools/updater/contract.cjs', 'module.exports = {};');
    put(source, 'tools/updater/test/secret-fixture.test.cjs', 'not shipped');
    put(source, 'tools/updater/packaging/not-runtime.cjs', 'not shipped');
    put(source, 'node_modules/verifier/package.json', { name: 'verifier', version: '1.2.3', dependencies: { transport: '2.0.0' } });
    put(source, 'node_modules/verifier/index.js', 'require("transport")');
    put(source, 'node_modules/transport/package.json', { name: 'transport', version: '2.0.0' });
    put(source, 'node_modules/transport/index.js', 'module.exports = 2;');
    put(source, 'packages/contracts/package.json', { name: '@hq/contracts', version: '0.1.0' });
    fs.mkdirSync(path.join(source, 'node_modules/@hq'), { recursive: true });
    fs.symlinkSync('../../packages/contracts', path.join(source, 'node_modules/@hq/contracts'));
    const built = receipt();
    populateApplication(source, target, built);
    assert.deepEqual(load(target, 'build-receipt.json'), built);
    assert.equal(load(target, 'package.json').name, PRODUCT.name);
    assert.equal(load(target, 'package.json').productName, PRODUCT.productName);
    assert.equal(load(target, 'package.json').main, 'local-bootstrap.cjs');
    assert.match(fs.readFileSync(path.join(target, 'local-bootstrap.cjs'), 'utf8'), /import\('\.\/apps\/desktop\/dist-electron\/main\.js'\)/);
    assert.equal(load(target, 'node_modules/verifier/node_modules/transport/package.json').version, '2.0.0');
    assert.equal(fs.lstatSync(path.join(target, 'node_modules/@hq/contracts')).isDirectory(), true);
    assert.equal(fs.existsSync(path.join(target, 'tools/updater/test')), false);
    assert.equal(fs.existsSync(path.join(target, 'tools/updater/packaging')), false);
    assert.equal(fs.readFileSync(path.join(target, 'tools/updater/process-inventory'), 'utf8'), 'injected native executable fixture; never run');
    assert.equal(fs.statSync(path.join(target, 'tools/updater/process-inventory')).mode & 0o111, 0o111);
    assert.equal(fs.existsSync(path.join(target, 'apps/desktop/dist-electron/wiki-host/apps/desktop/electron/wiki-runtime.mjs')), true);
    assert.equal(fs.existsSync(path.join(target, 'apps/desktop/dist-electron/design-host/modules/design/app/storage/node.js')), true);
  });
});

test('packaging refuses a missing or non-executable native process inventory before creating output', async () => {
  await withOwnedDirectory(scratch, 'native-input-', async root => {
    const source = path.join(root, 'source');
    put(source, 'package.json', { name: 'hq', version: '0.1.0' });
    put(source, 'apps/desktop/package.json', {});
    for (const name of ['apps/desktop/dist/index.html', 'apps/desktop/dist-electron/main.js', 'apps/desktop/dist-electron/preload.cjs', 'apps/desktop/dist-electron/design-host/modules/design/app/storage/node.js', 'apps/desktop/dist-electron/wiki-host/apps/desktop/electron/wiki-runtime.mjs', 'tools/updater/bootstrap.cjs']) put(source, name, name);
    const absentTarget = path.join(root, 'absent-helper');
    assert.throws(() => populateApplication(source, absentTarget, receipt()), /process-inventory|native process inventory/);
    assert.equal(fs.existsSync(absentTarget), false);
    put(source, 'tools/updater/process-inventory', 'not executable');
    fs.chmodSync(path.join(source, 'tools/updater/process-inventory'), 0o644);
    const disabledTarget = path.join(root, 'disabled-helper');
    assert.throws(() => populateApplication(source, disabledTarget, receipt()), /native process inventory/);
    assert.equal(fs.existsSync(disabledTarget), false);
  });
});

test('runtime dependency tree preserves conflicting nested versions and rejects a missing required package', async () => {
  await withOwnedDirectory(scratch, 'dependencies-', async root => {
    const source = path.join(root, 'source'), app = path.join(root, 'app');
    put(source, 'package.json', { dependencies: { first: '1', second: '1' } });
    put(source, 'apps/desktop/package.json', {});
    for (const [name, version] of [['first', '1'], ['second', '1']]) put(source, `node_modules/${name}/package.json`, { name, version, dependencies: { shared: '*' } });
    put(source, 'node_modules/first/node_modules/shared/package.json', { name: 'shared', version: '1' });
    put(source, 'node_modules/shared/package.json', { name: 'shared', version: '2' });
    copyRuntimeDependencies(source, app);
    assert.equal(load(app, 'node_modules/first/node_modules/shared/package.json').version, '1');
    assert.equal(load(app, 'node_modules/second/node_modules/shared/package.json').version, '2');
    put(source, 'package.json', { dependencies: { absent: '1' } });
    assert.throws(() => copyRuntimeDependencies(source, path.join(root, 'missing')), /Missing installed runtime dependency/);
  });
});

test('build identity cannot silently become a synthetic or renamed production app', () => {
  const production = receipt();
  assert.equal(production.appName, 'HQ');
  assert.equal(production.bundleId, PRODUCT.bundleId);
  assert.equal(receipt({ synthetic: true }).bundleId, SYNTHETIC.bundleId);
  assert.throws(() => receipt({ buildSequence: 0 }), /build sequence/);
  assert.throws(() => receipt({ architecture: 'universal' }), /target/);
  assert.throws(() => receipt({ sourceSha: 'not-a-commit' }), /source identity/);
});

function tinyZip(entries) {
  let offset = 0;
  const locals = [], central = [];
  for (const [name, content] of entries) {
    const filename = Buffer.from(name), bytes = Buffer.from(content);
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4); local.writeUInt32LE(bytes.length, 18); local.writeUInt32LE(bytes.length, 22); local.writeUInt16LE(filename.length, 26);
    const header = Buffer.alloc(46); header.writeUInt32LE(0x02014b50); header.writeUInt16LE(20, 6); header.writeUInt32LE(bytes.length, 20); header.writeUInt32LE(bytes.length, 24); header.writeUInt16LE(filename.length, 28); header.writeUInt32LE(offset, 42);
    locals.push(local, filename, bytes); central.push(header, filename); offset += local.length + filename.length + bytes.length;
  }
  const directory = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

test('archive metrics include directory and symlink bytes and reject a sidecar root', async () => {
  await withOwnedDirectory(scratch, 'zip-', async root => {
    const file = path.join(root, 'hq.zip');
    const bytes = tinyZip([['HQ.app/', ''], ['HQ.app/Contents/file', 'abc'], ['HQ.app/Contents/link', 'file']]);
    fs.writeFileSync(file, bytes);
    assert.deepEqual(archiveMetrics(file), { size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), expandedSize: 7, fileCount: 3 });
    fs.writeFileSync(file, tinyZip([['__MACOSX/extra', 'abc']]));
    assert.throws(() => archiveMetrics(file), /archive root/);
    fs.writeFileSync(file, tinyZip([['HQ.app/../outside', 'abc']]));
    assert.throws(() => archiveMetrics(file), /archive root/);
  });
});

test('a release marks its accented file names as UTF-8, and is refused while the updater could not read them', async () => {
  await withOwnedDirectory(scratch, 'zip-names-', async root => {
    const file = path.join(root, 'hq.zip');
    const bytes = tinyZip([['HQ.app/plain', 'abc'], ['HQ.app/Ünï café.md', 'abc'], ['HQ.app/last', 'abc']]);
    fs.writeFileSync(file, bytes);
    assert.throws(() => archiveMetrics(file), /file name/);
    markArchiveNames(file);
    assert.equal(archiveMetrics(file).fileCount, 3);
    const marked = fs.readFileSync(file);
    const changed = [...marked.keys()].filter(index => marked[index] !== bytes[index]);
    assert.equal(marked.length, bytes.length);
    // The UTF-8 flag of the one accented name, in its local header and in the directory; nothing else.
    assert.deepEqual(changed.map(index => marked[index]), [0x08, 0x08]);
    markArchiveNames(file);
    assert.deepEqual(fs.readFileSync(file), marked);
    fs.writeFileSync(file, tinyZip([['HQ.app/cafe\u0301', 'abc']]));
    markArchiveNames(file);
    assert.throws(() => archiveMetrics(file), /file name/);
  });
});

test('manifest binds exact fixed assets and positive workflow run identity', () => {
  const archive = { size: 12, sha256: 'd'.repeat(64), expandedSize: 45, fileCount: 3 };
  const metadata = { releaseTag: 'hq-desktop-0.1.0-preview.17', runId: '17', runAttempt: 1, event: 'push', publishedAt: '2026-10-22T00:00:00.000Z' };
  const manifest = manifestFor(receipt(), archive, metadata);
  assert.deepEqual(manifest.repository, REPOSITORY);
  assert.equal(manifest.workflow, WORKFLOW);
  assert.equal(manifest.archive.name, 'hq-darwin-arm64.zip');
  assert.equal(manifest.attestation, 'hq-darwin-arm64.sigstore.json');
  assert.equal(manifest.signing, 'adhoc');
  assert.throws(() => manifestFor(receipt(), archive, { ...metadata, runId: '18' }), /workflow run ID/);
  assert.throws(() => manifestFor(receipt(), archive, { ...metadata, event: 'pull_request' }), /release event/);
});

test('release guard requires exact integrated source and same tag workflow identity', () => {
  const context = { repository: REPOSITORY.name, repositoryId: REPOSITORY.id, ownerId: REPOSITORY.ownerId, event: 'push', ref: 'refs/tags/hq-desktop-0.1.0-preview.17', sourceSha: 'a'.repeat(40), tagSha: 'a'.repeat(40), foundationSha: 'a'.repeat(40), workflowSha: 'a'.repeat(40), workflowRef: `${REPOSITORY.name}/${WORKFLOW}@refs/tags/hq-desktop-0.1.0-preview.17`, runId: '17', runAttempt: '1' };
  assert.equal(assertReleaseContext(context), 'hq-desktop-0.1.0-preview.17');
  for (const variant of [{ event: 'pull_request' }, { foundationSha: 'b'.repeat(40) }, { tagSha: 'b'.repeat(40) }, { repositoryId: 1 }, { ownerId: 1 }, { workflowRef: `${REPOSITORY.name}/${WORKFLOW}@refs/heads/main` }]) assert.throws(() => assertReleaseContext({ ...context, ...variant }));
});

test('owned smoke scratch is removed on success/failure and never removes a concurrent root', async () => {
  let first, second;
  await withOwnedDirectory(scratch, 'first-', async root => {
    first = root;
    await assert.rejects(withOwnedDirectory(scratch, 'second-', async other => { second = other; throw new Error('original failure'); }), /original failure/);
    assert.equal(fs.existsSync(second), false);
    assert.equal(fs.existsSync(first), true);
  });
  assert.equal(fs.existsSync(first), false);
});

test('cleanup failure does not replace the original failure and removes signal handlers', async () => {
  const signals = new EventEmitter();
  let owned;
  try {
    await assert.rejects(withOwnedDirectory(scratch, 'cleanup-', async root => { owned = root; throw new Error('original failure'); }, { signals, remove() { throw new Error('cleanup failure'); } }), /original failure/);
    assert.equal(signals.listenerCount('SIGINT'), 0);
    assert.equal(signals.listenerCount('SIGTERM'), 0);
  } finally { if (owned) fs.rmSync(owned, { recursive: true, force: true }); }
});

module.exports = { receipt, put, tinyZip };

test('production context requires explicit activation and exact canonical main push or artifact-only dispatch', () => {
  const { assertSigningContext, selectIdentity, cleanEnvironment } = require('../developer-id.cjs');
  const event = { repository: { default_branch: 'main', id: REPOSITORY.id, owner: { id: REPOSITORY.ownerId } } };
  const env = { GITHUB_REPOSITORY: REPOSITORY.name, GITHUB_EVENT_NAME: 'workflow_dispatch', GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: `${REPOSITORY.name}/${WORKFLOW}@refs/heads/main`, GITHUB_WORKFLOW_SHA: 'a'.repeat(40), GITHUB_SHA: 'a'.repeat(40), HQ_SIGNING_MODE: 'developer-id', HQ_SIGNED_RELEASES_ENABLED: 'true' };
  assert.doesNotThrow(() => assertSigningContext(env, event));
  for (const change of [{ GITHUB_EVENT_NAME: 'pull_request' }, { HQ_SIGNED_RELEASES_ENABLED: undefined }, { HQ_SIGNED_RELEASES_ENABLED: 'false' }, { GITHUB_REF: 'refs/tags/hq-desktop-test' }, { GITHUB_REF: 'refs/heads/untrusted' }, { GITHUB_WORKFLOW_SHA: 'b'.repeat(40) }, { GITHUB_REPOSITORY: 'another/HQ' }, { HQ_SIGNING_MODE: 'adhoc-development' }]) assert.throws(() => assertSigningContext({ ...env, ...change }, event));
  assert.doesNotThrow(() => assertSigningContext({ ...env, GITHUB_EVENT_NAME: 'push' }, event));
  assert.throws(() => assertSigningContext(env, { repository: { ...event.repository, default_branch: 'other' } }));
  const identity = `1) ${'A'.repeat(40)} "Developer ID Application: Fixture (2CUPSQS986)"`;
  assert.equal(selectIdentity(identity), 'A'.repeat(40));
  for (const value of ['', identity.replace('2CUPSQS986', 'WRONGTEAM00'), `${identity}\n${identity}`]) assert.throws(() => selectIdentity(value));
  assert.deepEqual(cleanEnvironment({ KEEP: 'value', MACOS_SIGNING_CERTIFICATE_PASSWORD: 'synthetic', APPLE_NOTARY_API_KEY_P8_BASE64: 'synthetic' }), { KEEP: 'value' });
});

test('Developer ID signs nested code inside out with stable IDs, timestamp and hardened runtime and refuses fallback', async () => {
  const { signAndVerify, signingTargets } = require('../package.cjs');
  const { requirement, PRODUCT_ID } = require('../../signing.cjs');
  await withOwnedDirectory(scratch, 'signing-', async root => {
    const bundle = path.join(root, 'HQ.app');
    put(bundle, 'Contents/MacOS/HQ', 'fixture');
    put(bundle, 'Contents/Resources/app/tools/updater/process-inventory', 'fixture');
    put(bundle, 'Contents/Frameworks/HQ Helper.app/Contents/MacOS/HQ Helper', 'fixture');
    const native = path.join(bundle, 'Contents/Resources/app/native.node');
    fs.writeFileSync(native, Buffer.from('cffaedfe00000000', 'hex'));
    const inventory = path.join(bundle, 'Contents/Resources/app/tools/updater/process-inventory');
    // A non-Mach-O inventory is never silently left unsigned.
    assert.throws(() => signingTargets(bundle, () => PRODUCT_ID), /process inventory must be signed nested Mach-O/);
    fs.writeFileSync(inventory, Buffer.from('cffaedfe00000000', 'hex'));
    const calls = [], ids = new Map();
    const display = fs.readFileSync(path.join(__dirname, '../../test/fixtures/codesign-display.txt'), 'utf8');
    const designated = fs.readFileSync(path.join(__dirname, '../../test/fixtures/codesign-designated.txt'), 'utf8');
    const run = (file, args) => {
      calls.push([file, args]);
      if (file === '/usr/bin/lipo') return 'arm64';
      if (file === '/usr/bin/plutil') return args.includes('CFBundleIdentifier') ? (args.at(-1).includes('HQ Helper.app') ? `${PRODUCT_ID}.helper` : PRODUCT_ID) : 'HQ';
      if (args.includes('--sign')) ids.set(args.at(-1), args[args.indexOf('--identifier') + 1]);
      if (args.includes('-r-')) return designated;
      if (args.includes('--display')) return display.replace(`Identifier=${PRODUCT_ID}`, `Identifier=${ids.get(args.at(-1))}`);
      return '';
    };
    const targets = signingTargets(bundle, run);
    assert.equal(targets.at(-1).filename, bundle);
    assert.ok(targets.some(target => target.filename === native));
    assert.deepEqual(targets.find(target => target.filename === inventory), { filename: inventory, identifier: `${PRODUCT_ID}.process-inventory` });
    assert.equal(targets.findIndex(target => target.filename === inventory) < targets.length - 1, true);
    signAndVerify(bundle, 'arm64', run, { mode: 'developer-id', identity: 'A'.repeat(40), keychain: '/fixture/isolated.keychain' });
    assert.equal(ids.get(inventory), `${PRODUCT_ID}.process-inventory`);
    const signs = calls.filter(([, args]) => args.includes('--sign'));
    assert.equal(signs.length, targets.length);
    assert.equal(signs.at(-1)[1].at(-1), bundle);
    assert.ok(signs.every(([, args]) => args.includes('--timestamp') && args.includes('runtime') && !args.includes('--deep') && !args.includes('-')));
    assert.ok(targets.every(target => calls.some(([, args]) => args.includes('-R') && args.includes(`=${requirement(target.identifier)}`))));
    assert.throws(() => signAndVerify(bundle, 'arm64', run, { mode: 'developer-id' }), /identity and isolated keychain/);
    assert.throws(() => signAndVerify(bundle, 'arm64', run, { mode: 'automatic' }), /explicit signing mode/);
  });
});

test('ad-hoc signing names the inventory in the bundle namespace and verifies it survives the deep bundle signature', async () => {
  const { signAndVerify, inventoryIdentifier } = require('../package.cjs');
  const { PRODUCT, SYNTHETIC } = require('../identity.cjs');
  assert.equal(inventoryIdentifier(PRODUCT.bundleId), 'org.jones-systems.hq.local.process-inventory');
  for (const value of [undefined, '', 'org.jones systems', 'org/jones']) assert.throws(() => inventoryIdentifier(value), /Invalid bundle identifier/);
  await withOwnedDirectory(scratch, 'adhoc-', async root => {
    const bundle = path.join(root, 'HQ.app');
    const inventory = path.join(bundle, 'Contents/Resources/app/tools/updater/process-inventory');
    put(bundle, 'Contents/MacOS/HQ', 'fixture');
    put(bundle, 'Contents/Resources/app/tools/updater/process-inventory', 'fixture');
    const exercise = (bundleId, { displayed, deepRenames = false } = {}) => {
      const calls = [];
      let signed;
      const run = (file, args) => {
        calls.push([file, args]);
        if (file === '/usr/bin/lipo') return 'arm64';
        if (file === '/usr/bin/plutil') return args.includes('CFBundleIdentifier') ? bundleId : 'HQ';
        if (args.includes('--sign')) {
          if (args.at(-1) === inventory) signed = args[args.indexOf('--identifier') + 1];
          else if (deepRenames) signed = bundleId;
        }
        if (args.includes('--display')) return `Identifier=${args.at(-1) === inventory ? (displayed ?? signed) : bundleId}\nSignature=adhoc\n`;
        return '';
      };
      signAndVerify(bundle, 'arm64', run, { mode: 'adhoc-development' });
      return calls;
    };
    for (const { bundleId } of [PRODUCT, SYNTHETIC]) {
      const calls = exercise(bundleId);
      const sign = calls.find(([, args]) => args.includes('--sign') && args.at(-1) === inventory)[1];
      assert.deepEqual(sign, ['--force', '--sign', '-', '--timestamp=none', '--identifier', `${bundleId}.process-inventory`, inventory]);
      const displays = calls.filter(([, args]) => args.includes('--display') && args.at(-1) === inventory);
      assert.equal(displays.length, 2, 'the inventory identity is checked before and after deep bundle signing');
      const deep = calls.findIndex(([, args]) => args.includes('--deep') && args.includes('--sign'));
      assert.ok(calls.indexOf(displays[0]) < deep && deep < calls.indexOf(displays[1]));
    }
    assert.throws(() => exercise('com.example.foreign'), /Unexpected ad-hoc bundle identity/);
    assert.throws(() => exercise(PRODUCT.bundleId, { displayed: 'process-inventory' }), /Code signature identity differs/);
    assert.throws(() => exercise(PRODUCT.bundleId, { deepRenames: true }), /Code signature identity differs/);
  });
});

test('notarytool accepts complete results and ignores additive metadata', () => {
  const { parseNotaryResult } = require('../notary-result.cjs');
  const accepted = { submissionId: '11111111-2222-4333-8444-555555555555', status: 'Accepted' };
  assert.deepEqual(parseNotaryResult(notaryAccepted), accepted);
  const additive = notaryAccepted.replace('"message":', '"extra": [{"id": null, "status": "Invalid", "text": "} \\"status\\": {"}], "message":');
  assert.deepEqual(parseNotaryResult(additive), accepted);
  for (const status of ['Invalid', 'Rejected', 'In Progress']) {
    assert.deepEqual(parseNotaryResult(notaryAccepted.replace('Accepted', status)), { ...accepted, status });
  }
  for (const [output, error] of [
    ['{"status":"Invalid",' + notaryAccepted.slice(1), /Duplicate notarytool result field/],
    ['{"i\\u0064":"ignored",' + notaryAccepted.slice(1), /Duplicate notarytool result field/],
    ['{"status":"Accepted"}', /Missing notarytool submission ID or status/],
    [notaryAccepted.replace(/,\s*"status": "Accepted"/, ''), /Missing notarytool submission ID or status/],
    [notaryAccepted.replace(accepted.submissionId, 'wrong'), /Invalid notarytool submission ID/],
    [notaryAccepted.replace('"Accepted"', 'true'), /Unexpected notarytool status/],
    [notaryAccepted.replace('Accepted', 'Unrecognized status'), /Unexpected notarytool status/],
    ['null', /Expected a notarytool result object/],
    [`[${notaryAccepted}]`, /Expected a notarytool result object/],
    [notaryAccepted.slice(0, -3), /Malformed notarytool JSON/],
  ]) assert.throws(() => parseNotaryResult(output), error);
});

test('notarization must be accepted and stapled before distribution; failed submissions remove their exact temporary archive', async () => {
  const { notarizeAndStaple } = require('../package.cjs');
  await withOwnedDirectory(scratch, 'notary-', async root => {
    const bundle = path.join(root, 'HQ.app');
    put(bundle, 'Contents/file', 'fixture');
    const signing = { notaryKey: '/synthetic/key.p8', notaryKeyId: 'ABCDEFGHIJ', notaryIssuerId: '11111111-2222-3333-4444-555555555555' };
    const exercise = (output, error) => {
      const calls = [];
      const run = (file, args) => {
        calls.push([file, args]);
        if (file === '/usr/bin/ditto') fs.writeFileSync(args.at(-1), 'temporary');
        if (args[0] === 'notarytool') {
          if (output instanceof Error) throw output;
          return output;
        }
        return '';
      };
      if (error) assert.throws(() => notarizeAndStaple(bundle, root, signing, run), error);
      else notarizeAndStaple(bundle, root, signing, run);
      assert.equal(fs.existsSync(path.join(root, 'notary-submission.zip')), false);
      return calls;
    };
    const accepted = exercise(notaryAccepted);
    const { requirement } = require('../../signing.cjs');
    assert.deepEqual(accepted.slice(2), [
      ['/usr/bin/xcrun', ['stapler', 'staple', bundle]],
      ['/usr/bin/xcrun', ['stapler', 'validate', bundle]],
      ['/usr/sbin/spctl', ['--assess', '--type', 'execute', '--verbose=2', bundle]],
      ['/usr/bin/codesign', ['--verify', '--deep', '--strict', '-R', `=${requirement()}`, bundle]],
    ]);
    const unknown = { message: 'Notarization submission outcome is unknown' };
    const submissionId = '11111111-2222-4333-8444-555555555555';
    const inProgress = notaryAccepted.replace('Accepted', 'In Progress');
    const pendingError = { ...unknown, notaryResult: { submissionId, status: 'In Progress' } };
    for (const [output, error] of [
      [inProgress, pendingError],
      [Object.assign(new Error('synthetic timeout'), { stdout: inProgress }), pendingError],
      [Object.assign(new Error('synthetic failed command'), { stdout: notaryAccepted }), { ...unknown, notaryResult: { submissionId, status: 'Accepted' } }],
      [notaryAccepted.replace('Accepted', 'Invalid'), { message: 'Notarization did not accept the production package', notaryResult: { submissionId, status: 'Invalid' } }],
      ['{"status":"Accepted"}', unknown],
      ['{"status":"Invalid",' + notaryAccepted.slice(1), unknown],
      [notaryAccepted.slice(0, -3), unknown],
      [Object.assign(new Error('synthetic transport failure with command arguments'), { signal: 'SIGTERM' }), unknown],
    ]) {
      const calls = exercise(output, error);
      assert.deepEqual(calls.map(([file, args]) => [file, ...args.slice(0, 2)]), [
        ['/usr/bin/ditto', '-c', '-k'], ['/usr/bin/xcrun', 'notarytool', 'submit'],
      ]);
    }
  });
});

test('workflow keeps credentials exclusively in the protected default-branch production job', () => {
  const workflow = fs.readFileSync(path.resolve(__dirname, '../../../../.github/workflows/hq-desktop-package.yml'), 'utf8');
  const production = workflow.slice(workflow.indexOf('  developer-id:'), workflow.indexOf('  attest:'));
  assert.match(production, /environment: macos-signing/);
  assert.match(production, /github.event_name == 'workflow_dispatch'/);
  assert.match(production, /github.ref == 'refs\/heads\/main'/);
  assert.match(production, /vars.HQ_SIGNED_RELEASES_ENABLED == 'true'/);
  assert.match(workflow, /!startsWith\(github.ref, 'refs\/tags\/hq-desktop-signed-'\)/);
  assert.match(production, /ref: \$\{\{ github.sha \}\}/);
  assert.doesNotMatch(workflow.replace(production, ''), /secrets\./);
  assert.doesNotMatch(workflow, /pull_request_target/);
  assert.match(workflow, /HQ_SIGNING_MODE: adhoc-development/);
});

function productionContext(overrides = {}) {
  return { repository: REPOSITORY.name, repositoryId: REPOSITORY.id, ownerId: REPOSITORY.ownerId, event: 'push', ref: 'refs/heads/main', sourceSha: 'a'.repeat(40), mainSha: 'a'.repeat(40), workflowSha: 'a'.repeat(40), workflowRef: `${REPOSITORY.name}/${WORKFLOW}@refs/heads/main`, runId: '17', runAttempt: '1', enabled: 'true', defaultBranch: 'main', ...overrides };
}

test('enabled main push reaches the guarded signed publication graph; disabled and advisory events do not publish', () => {
  const { runInNewContext } = require('node:vm');
  const workflow = fs.readFileSync(path.resolve(__dirname, '../../../../.github/workflows/hq-desktop-package.yml'), 'utf8');
  const push = workflow.match(/^  push:\n([\s\S]*?)(?=^  \S)/m)?.[1];
  assert.ok(push, 'push trigger is required for production release');
  const branches = push.match(/branches:\s*\[([^\]]+)\]/)?.[1].split(',').map(s => s.trim()) ?? [];
  assert.ok(branches.includes('main'), 'the signed release graph must be reachable from a main push');
  const conditions = Object.fromEntries(['package', 'developer-id', 'attest', 'publish'].map(job => {
    const expression = workflow.match(new RegExp(`^  ${job}:\\n    if: (.+)$`, 'm'))?.[1];
    assert.ok(expression, `missing ${job} condition`);
    return [job, expression.replace(/^\$\{\{\s*|\s*\}\}$/g, '').replace(/\.labels\.\*\.name/g, '.labels.map(label => label.name)')];
  }));
  function graph(event, enabled, ref = 'refs/heads/main') {
    const context = {
      github: { event_name: event, ref, repository: REPOSITORY.name, event: { repository: { default_branch: 'main' }, pull_request: { draft: false, labels: [] } } },
      vars: { HQ_SIGNED_RELEASES_ENABLED: enabled }, inputs: { signing: 'developer-id' },
      needs: { package: { result: 'success' }, 'developer-id': { result: 'success' } },
      startsWith: (value, prefix) => value.startsWith(prefix), contains: (values, value) => values.includes(value), cancelled: () => false,
    };
    return Object.fromEntries(Object.entries(conditions).map(([job, expression]) => [job, Boolean(runInNewContext(expression, context))]));
  }
  assert.deepEqual(graph('push', 'true'), { package: true, 'developer-id': true, attest: true, publish: true });
  assert.equal(assertReleaseContext(productionContext()), 'hq-desktop-signed-17');
  assert.deepEqual(graph('push', 'false'), { package: false, 'developer-id': false, attest: false, publish: false });
  assert.deepEqual(graph('schedule', 'true'), { package: true, 'developer-id': false, attest: false, publish: false });
  assert.deepEqual(graph('workflow_dispatch', 'true'), { package: true, 'developer-id': true, attest: false, publish: false });
  assert.deepEqual(graph('push', 'true', 'refs/heads/feature'), { package: false, 'developer-id': false, attest: false, publish: false });
  assert.deepEqual(graph('push', 'true', 'refs/tags/hq-desktop-signed-17'), { package: false, 'developer-id': false, attest: false, publish: false });
});

test('production release guard preserves disabled defaults and rejects other events, refs, commits and reserved ad-hoc tags', () => {
  assert.equal(assertReleaseContext(productionContext()), 'hq-desktop-signed-17');
  for (const change of [{ enabled: undefined }, { enabled: 'false' }, { event: 'workflow_dispatch' }, { event: 'pull_request' }, { defaultBranch: 'other' }, { ref: 'refs/heads/feature' }, { ref: 'refs/tags/hq-desktop-signed-17' }, { mainSha: 'b'.repeat(40) }, { sourceSha: 'b'.repeat(40) }, { workflowSha: 'b'.repeat(40) }, { repositoryId: 1 }, { ownerId: 1 }]) assert.throws(() => assertReleaseContext(productionContext(change)));
});

test('production publication binds both signed archives and manifests, creates one exact tag and reads back every asset digest', async () => {
  const { DEVELOPER_ID } = require('../../signing.cjs');
  const { verifyReleaseFiles, publishProduction } = require('../stage-release.cjs');
  await withOwnedDirectory(scratch, 'publish-', async root => {
    for (const architecture of ['arm64', 'x64']) {
      const archive = tinyZip([['HQ.app/file', 'fixture']]);
      const archivePath = path.join(root, `hq-darwin-${architecture}.zip`);
      fs.writeFileSync(archivePath, archive);
      const build = { ...receipt({ architecture }), signingPolicy: { ...DEVELOPER_ID } };
      const manifest = manifestFor(build, archiveMetrics(archivePath), { releaseTag: 'hq-desktop-signed-17', sourceRef: 'refs/heads/main', runId: '17', runAttempt: 1, event: 'push', publishedAt: '2026-10-22T00:00:00.000Z' });
      put(root, `hq-darwin-${architecture}.json`, manifest);
      put(root, `hq-darwin-${architecture}.sigstore.json`, { dsseEnvelope: {}, verificationMaterial: {} });
    }
    assert.equal(verifyReleaseFiles(root, 'arm64', productionContext()).manifest.sourceRef, 'refs/heads/main');
    const run = (mode = 'success') => {
      let created = false, released = false, releases = 0, posts = 0, assets = [];
      const request = (endpoint, method = 'GET', body) => {
        if (method === 'POST') { posts++; assert.deepEqual(body, { ref: 'refs/tags/hq-desktop-signed-17', sha: 'a'.repeat(40) }); created = true; return { status: mode === 'post-accepted' ? 202 : 201 }; }
        if (endpoint.includes('/git/ref/')) {
          if (mode === 'existing') return { status: 200, body: {} };
          if (!created) return { status: mode === 'unknown' ? 503 : 404 };
          const moved = mode === 'wrong-tag' || (mode === 'retagged' && released);
          return { status: 200, body: { ref: 'refs/tags/hq-desktop-signed-17', object: { type: 'commit', sha: (moved ? 'b' : 'a').repeat(40) } } };
        }
        if (!released) return { status: 404 };
        const release = { status: 200, body: { tag_name: 'hq-desktop-signed-17', draft: false, prerelease: true, assets: assets.map(asset => ({ ...asset })) } };
        releaseTweaks[mode]?.(release);
        return release;
      };
      const create = (tag, files) => {
        releases++; released = true;
        assert.equal(tag, 'hq-desktop-signed-17');
        assets = files.map(file => ({ name: path.basename(file), size: fs.statSync(file).size, digest: `sha256:${createHash('sha256').update(fs.readFileSync(file)).digest('hex')}` }));
        return { status: mode === 'lost-response' ? 1 : 0 };
      };
      if (['success', 'lost-response'].includes(mode)) {
        const result = publishProduction(productionContext(), root, request, create);
        assert.equal(result.verified, true); assert.equal(result.responseLost, mode === 'lost-response');
        assert.equal(posts, 1); assert.equal(releases, 1);
      } else {
        assert.throws(() => publishProduction(productionContext(), root, request, create), failures[mode], mode);
        assert.equal(posts, ['existing', 'unknown'].includes(mode) ? 0 : 1);
        assert.equal(releases, ['existing', 'unknown', 'wrong-tag', 'post-accepted'].includes(mode) ? 0 : 1);
      }
    };
    const incomplete = /Release publication is incomplete or unknown/, differing = /Published release assets differ/;
    // Each tweak breaks one property of the read-back release, so every condition is proved on its own.
    const releaseTweaks = {
      partial: release => { release.body.assets = release.body.assets.slice(1); },
      'release-status': release => { release.status = 203; },
      'tag-name': release => { release.body.tag_name = 'hq-desktop-signed-18'; },
      draft: release => { release.body.draft = true; },
      'not-prerelease': release => { release.body.prerelease = false; },
      'not-array': release => { release.body.assets = 'x'.repeat(release.body.assets.length); },
      'extra-asset': release => { release.body.assets.push({ name: 'extra.txt', size: 1, digest: `sha256:${'0'.repeat(64)}` }); },
      size: release => { release.body.assets[0].size += 1; },
      digest: release => { release.body.assets[0].digest = `sha256:${'0'.repeat(64)}`; },
      duplicate: release => { release.body.assets[1] = { ...release.body.assets[0] }; },
    };
    const failures = {
      existing: /already exists or is unknown/, unknown: /already exists or is unknown/, 'wrong-tag': /exact attested commit/, retagged: /exact attested commit/,
      'post-accepted': /Tag creation is unknown/, partial: incomplete, 'release-status': incomplete, 'tag-name': incomplete, draft: incomplete,
      'not-prerelease': incomplete, 'not-array': incomplete, 'extra-asset': incomplete, size: differing, digest: differing, duplicate: differing,
    };
    for (const mode of ['success', 'lost-response', ...Object.keys(failures)]) run(mode);
    const attestation = path.join(root, 'hq-darwin-x64.sigstore.json'), envelope = fs.readFileSync(attestation);
    const unreachable = () => assert.fail('no GitHub effect before local proof');
    put(root, 'hq-darwin-x64.sigstore.json', { dsseEnvelope: {} });
    assert.throws(() => publishProduction(productionContext(), root, unreachable, unreachable), /Missing release attestation/);
    fs.writeFileSync(attestation, envelope);
    const tagRef = 'refs/tags/hq-desktop-0.1.0-preview.17';
    const development = productionContext({ ref: tagRef, workflowRef: `${REPOSITORY.name}/${WORKFLOW}@${tagRef}`, tagSha: 'a'.repeat(40), foundationSha: 'a'.repeat(40) });
    assert.throws(() => publishProduction(development, root, unreachable, unreachable), /Only production main pushes use this publisher/);
    const filename = path.join(root, 'hq-darwin-arm64.json'), original = fs.readFileSync(filename);
    for (const mutation of [{ sourceSha: 'b'.repeat(40) }, { runAttempt: 2 }, { sourceRef: 'refs/heads/feature' }, { signing: 'adhoc' }, { repository: { ...REPOSITORY, id: 1 } }]) {
      put(root, 'hq-darwin-arm64.json', { ...JSON.parse(original), ...mutation });
      assert.throws(() => verifyReleaseFiles(root, 'arm64', productionContext()));
    }
    fs.writeFileSync(filename, original);
    fs.appendFileSync(path.join(root, 'hq-darwin-arm64.zip'), 'tampered');
    assert.throws(() => verifyReleaseFiles(root, 'arm64', productionContext()), /artifact identity/);
  });
});


test('release guard refuses non-numeric run identity and reserved or non-tag development refs', () => {
  const tagRef = 'refs/tags/hq-desktop-0.1.0-preview.17';
  const context = { repository: REPOSITORY.name, repositoryId: REPOSITORY.id, ownerId: REPOSITORY.ownerId, event: 'push', ref: tagRef, sourceSha: 'a'.repeat(40), tagSha: 'a'.repeat(40), foundationSha: 'a'.repeat(40), workflowSha: 'a'.repeat(40), workflowRef: `${REPOSITORY.name}/${WORKFLOW}@${tagRef}`, runId: '17', runAttempt: '1' };
  assert.equal(assertReleaseContext(context), 'hq-desktop-0.1.0-preview.17');
  assert.throws(() => assertReleaseContext({ ...context, runId: 'x' }), /Invalid run ID/);
  assert.throws(() => assertReleaseContext({ ...context, runAttempt: '0' }), /Invalid run attempt/);
  for (const ref of ['refs/tags/hq-desktop-signed-17', 'refs/heads/feature', 'refs/tags/other-17']) {
    assert.throws(() => assertReleaseContext({ ...context, ref, workflowRef: `${REPOSITORY.name}/${WORKFLOW}@${ref}` }), /Reserved or unexpected development release tag/, ref);
  }
});

test('release context reads the tag and foundation for a development tag and the event and main only for production', async () => {
  const { contextFromEnvironment } = require('../release-guard.cjs');
  const calls = [];
  const git = args => { calls.push(args.join(' ')); return 'a'.repeat(40); };
  const base = { GITHUB_REPOSITORY: REPOSITORY.name, GITHUB_REPOSITORY_ID: String(REPOSITORY.id), GITHUB_REPOSITORY_OWNER_ID: String(REPOSITORY.ownerId), GITHUB_EVENT_NAME: 'push', GITHUB_SHA: 'a'.repeat(40), GITHUB_WORKFLOW_SHA: 'a'.repeat(40), GITHUB_RUN_ID: '17', GITHUB_RUN_ATTEMPT: '1' };
  const tagRef = 'refs/tags/hq-desktop-0.1.0-preview.17';
  const development = contextFromEnvironment({ ...base, GITHUB_REF: tagRef, GITHUB_WORKFLOW_REF: `${REPOSITORY.name}/${WORKFLOW}@${tagRef}` }, git);
  assert.equal(assertReleaseContext(development), 'hq-desktop-0.1.0-preview.17');
  assert.deepEqual(calls, [`rev-parse --verify ${tagRef}^{commit}`, 'rev-parse --verify refs/remotes/origin/work/hq-foundation']);
  assert.equal(Object.hasOwn(development, 'enabled'), false);
  await withOwnedDirectory(scratch, 'event-', async root => {
    const eventPath = path.join(root, 'event.json');
    fs.writeFileSync(eventPath, JSON.stringify({ repository: { default_branch: 'main' } }));
    calls.length = 0;
    const production = contextFromEnvironment({ ...base, GITHUB_REF: 'refs/heads/main', GITHUB_WORKFLOW_REF: `${REPOSITORY.name}/${WORKFLOW}@refs/heads/main`, GITHUB_EVENT_PATH: eventPath, HQ_SIGNED_RELEASES_ENABLED: 'true' }, git);
    assert.equal(assertReleaseContext(production), 'hq-desktop-signed-17');
    assert.deepEqual(calls, ['rev-parse --verify refs/remotes/origin/main']);
    assert.equal(Object.hasOwn(production, 'tagSha'), false);
  });
});

test('release files are found once, without symlinks, for a supported architecture and an exact development identity', async () => {
  const { verifyReleaseFiles } = require('../stage-release.cjs');
  const tagRef = 'refs/tags/hq-desktop-0.1.0-preview.17';
  const context = { repository: REPOSITORY.name, repositoryId: REPOSITORY.id, ownerId: REPOSITORY.ownerId, event: 'push', ref: tagRef, sourceSha: 'a'.repeat(40), tagSha: 'a'.repeat(40), foundationSha: 'a'.repeat(40), workflowSha: 'a'.repeat(40), workflowRef: `${REPOSITORY.name}/${WORKFLOW}@${tagRef}`, runId: '17', runAttempt: '1' };
  await withOwnedDirectory(scratch, 'release-files-', async root => {
    const archivePath = path.join(root, 'hq-darwin-arm64.zip');
    fs.writeFileSync(archivePath, tinyZip([['HQ.app/file', 'fixture']]));
    const manifest = manifestFor(receipt(), archiveMetrics(archivePath), { releaseTag: 'hq-desktop-0.1.0-preview.17', runId: '17', runAttempt: 1, event: 'push', publishedAt: '2026-10-22T00:00:00.000Z' });
    put(root, 'hq-darwin-arm64.json', manifest);
    assert.equal(verifyReleaseFiles(root, 'arm64', context).manifest.signing, 'adhoc');
    assert.throws(() => verifyReleaseFiles(root, 'ppc64', context), /Invalid release architecture/);
    // One field at a time, so each identity condition is proved on its own.
    for (const change of [{ releaseTag: 'hq-desktop-other' }, { runId: '18' }, { repository: { ...REPOSITORY, ownerId: 1 } }, { architecture: 'x64' },
      { archive: { ...manifest.archive, name: 'hq-darwin-x64.zip' } }, { archive: { ...manifest.archive, size: manifest.archive.size + 1 } }, { archive: { ...manifest.archive, sha256: 'e'.repeat(64) } }]) {
      put(root, 'hq-darwin-arm64.json', { ...manifest, ...change });
      assert.throws(() => verifyReleaseFiles(root, 'arm64', context), /artifact identity differs/, JSON.stringify(change));
    }
    put(root, 'hq-darwin-arm64.json', manifest);
    put(root, 'nested/hq-darwin-arm64.zip', 'duplicate');
    assert.throws(() => verifyReleaseFiles(root, 'arm64', context), /Expected one release artifact/);
    fs.rmSync(path.join(root, 'nested'), { recursive: true });
    fs.symlinkSync(archivePath, path.join(root, 'stray-link'));
    assert.throws(() => verifyReleaseFiles(root, 'arm64', context), /Unexpected release artifact symlink/);
  });
});

test('a release tag must name the exact attested commit on every field', () => {
  const { exactTag } = require('../stage-release.cjs');
  const sha = 'a'.repeat(40);
  const good = { status: 200, body: { ref: 'refs/tags/hq-desktop-signed-17', object: { type: 'commit', sha } } };
  assert.doesNotThrow(() => exactTag(good, 'hq-desktop-signed-17', sha));
  for (const response of [{ ...good, status: 201 }, { ...good, body: { ...good.body, ref: 'refs/tags/hq-desktop-signed-18' } }, { ...good, body: { ...good.body, object: { type: 'tag', sha } } }, { ...good, body: { ...good.body, object: { type: 'commit', sha: 'b'.repeat(40) } } }]) {
    assert.throws(() => exactTag(response, 'hq-desktop-signed-17', sha), /exact attested commit/, JSON.stringify(response));
  }
});

test('manual arm64 preflight input is a default-off typed boolean', () => {
  const workflow = fs.readFileSync(path.resolve(__dirname, '../../../../.github/workflows/hq-desktop-package.yml'), 'utf8');
  const declaration = workflow.match(/^      arm64_preflight:\n([\s\S]*?)(?=^\S|^      \S)/m)?.[1];
  assert.equal(declaration, '        description: Run only Apple Silicon for a manual ad-hoc preflight\n        type: boolean\n        required: false\n        default: false\n\n');
});

test('schedule and manual ad-hoc typed opt-in select the single Apple Silicon package row', () => {
  const { runInNewContext } = require('node:vm');
  const workflow = fs.readFileSync(path.resolve(__dirname, '../../../../.github/workflows/hq-desktop-package.yml'), 'utf8');
  const packageJob = workflow.slice(workflow.indexOf('  package:'), workflow.indexOf('  developer-id:'));
  const expression = packageJob.match(/^        include: \$\{\{ (.+) \}\}$/m)?.[1];
  assert.ok(expression, 'package matrix must use the closed preflight selector');
  assert.doesNotMatch(expression, /github\.event\.inputs/);
  const rows = [{ runner: 'macos-15', arch: 'arm64' }, { runner: 'macos-15-intel', arch: 'x64' }];
  function select(event, signing, optIn, ref = 'refs/heads/work/hq-daily-arm64-selector-20261118') {
    return runInNewContext(expression, {
      github: { event_name: event, ref },
      inputs: { signing, ...(optIn === undefined ? {} : { arm64_preflight: optIn }) },
      fromJSON: JSON.parse,
    });
  }
  assert.deepEqual(select('workflow_dispatch', 'adhoc-development', true), [rows[0]]);
  for (const optIn of [false, undefined]) {
    assert.deepEqual(select('workflow_dispatch', 'adhoc-development', optIn), rows);
  }
  assert.deepEqual(select('workflow_dispatch', 'developer-id', true), rows);
  for (const optIn of [true, false, undefined]) {
    assert.deepEqual(select('schedule', 'adhoc-development', optIn, 'refs/heads/main'), [rows[0]]);
  }
  assert.deepEqual(runInNewContext(expression, {
    github: { event_name: 'schedule', ref: 'refs/heads/main' },
    inputs: {},
    fromJSON: JSON.parse,
  }), [rows[0]]);
  for (const [event, ref] of [
    ['push', 'refs/heads/main'],
    ['push', 'refs/tags/hq-desktop-test'],
    ['pull_request', 'refs/pull/1/merge'],
  ]) {
    assert.deepEqual(select(event, 'adhoc-development', true, ref), rows);
  }
});

test('production and attestation matrix bytes remain unchanged by the preflight selector', () => {
  const workflow = fs.readFileSync(path.resolve(__dirname, '../../../../.github/workflows/hq-desktop-package.yml'), 'utf8');
  function matrix(job, next) {
    const block = workflow.slice(workflow.indexOf(`  ${job}:`), workflow.indexOf(`  ${next}:`));
    return block.match(/^    strategy:\n([\s\S]*?)(?=^    runs-on:)/m)?.[1];
  }
  assert.equal(matrix('developer-id', 'attest'), '      fail-fast: false\n      matrix:\n        include:\n          - runner: macos-15\n            arch: arm64\n          - runner: macos-15-intel\n            arch: x64\n');
  assert.equal(matrix('attest', 'publish'), '      matrix:\n        arch: [arm64, x64]\n');
});
