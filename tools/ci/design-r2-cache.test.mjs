import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, chmodSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { auditCone, cli, findProducer, identityFrom, markerName, packReceipts, preparePlan, publish, readGate, runBatch, verifyAudit, verifyMarker } from './design-r2-cache.mjs';
import { createEvidence } from './design-r2-evidence.mjs';
import { fingerprintSections, runtimeIdentity } from './design-r2-inputs.mjs';
import { decodeFetchResponse, encodeEnvelope, endpoint, fetchManifest, manifestKey, oidcToken, schema, sha256, storeBody, storeManifest } from './design-r2-wire.mjs';
import { commandsFor } from './design-sections.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const producer = { repository: 'Jones-Systems/HQ', commit: 'a'.repeat(40), run: '91', attempt: '2' };
const candidate = { ...producer, commit: 'b'.repeat(40), run: '92', attempt: '3' };
const envFor = identity => ({
  GITHUB_REPOSITORY: identity.repository, GITHUB_SHA: identity.commit, GITHUB_RUN_ID: identity.run, GITHUB_RUN_ATTEMPT: identity.attempt,
  JONES_TASK_CACHE_URL: endpoint, HQD_BATCH_ID: '1',
});
const pr = { pull_request: { draft: false, head: { repo: { full_name: producer.repository } } } };
const prEnv = { ...envFor(candidate), GITHUB_EVENT_NAME: 'pull_request', GITHUB_TOKEN: 'github-fixture', T3_TASK_CACHE_READ_TOKEN: 'r2-fixture' };
const pushEnv = { ...envFor(producer), GITHUB_EVENT_NAME: 'push', GITHUB_REF: 'refs/heads/main',
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://example.invalid/token', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'oidc-fixture' };
const digest = 'c'.repeat(64);
const evidence = { node: { count: 2, counts: { passed: 1, skipped: 1, todo: 0, pending: 0 }, digest } };
const record = { digest, evidence };
const runtime = { node: '24.19.0' };
const section = { id: 'one', dir: 'modules/design/one', nodeCwd: '.', nodeGlob: 'modules/design/one/*.test.ts', vitestConfig: '', viteBuild: '' };
const preview = { ...section, id: 'preview', dir: 'modules/design/preview', nodeGlob: 'modules/design/preview/*.test.ts' };
const fingerprint = { runtime, cones: { one: { digest, nodeFiles: ['modules/design/one/check.test.ts'], vitestFiles: [] } } };
const receipt = { schema, producer, batch: 1, runtime, ids: ['one', 'preview'], cones: { one: record } };
const expected = [{ id: 1, sections: [section, preview] }];
const packed = packReceipts([receipt], producer, [1]);
const hash = sha256(packed);
const marker = { schema, producer, batches: [1], manifestSha256: hash };
const artifactName = markerName(producer, hash);
const mockProducer = async () => ({ producer, batches: [1], hash });

function wrap(value) {
  return Buffer.concat([
    Buffer.from('a2646b696e6465657861637467656e747269657381a26576616c7565', 'hex'),
    value.length < 24 ? Buffer.of(0x40 + value.length) : Buffer.of(0x59, value.length >> 8, value.length & 255),
    value, Buffer.from('67626c6f625f6964f6', 'hex'),
  ]);
}

async function server(t, handler) {
  const http = createServer(async (req, res) => {
    try {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      await handler(req, res, Buffer.concat(chunks));
    } catch (error) {
      t.diagnostic(error.stack);
      res.writeHead(500).end();
    }
  });
  http.listen(0, '127.0.0.1');
  await new Promise(resolve => http.once('listening', resolve));
  t.after(() => new Promise(resolve => { http.close(resolve); http.closeAllConnections(); }));
  return `http://127.0.0.1:${http.address().port}`;
}

function scratch(t) {
  // Use the task's workspace on the VPS and job-owned runner storage in CI.
  const parent = process.env.RUNNER_TEMP ?? root;
  const work = mkdtempSync(path.join(parent, '.hqd-cache-test-'));
  t.after(() => rmSync(work, { recursive: true, force: true }));
  return work;
}

test('Jones CBOR envelope golden bytes and bounded inline response decoding', () => {
  assert.equal(encodeEnvelope({ key: Buffer.from('abc'), secondary_key: Buffer.from('ns') }).toString('hex'),
    'a2636b6579436162636d7365636f6e646172795f6b6579426e73');
  const bytes = Buffer.alloc(300, 4);
  assert.deepEqual(decodeFetchResponse(wrap(bytes)).map(entry => ({ ...entry })), [{ value: bytes, blob_id: null }]);
  assert.deepEqual(decodeFetchResponse(Buffer.from('a2646b696e646866616c6c6261636b636b65794131', 'hex')), []);
  for (const malformed of [wrap(bytes).subarray(0, -1), Buffer.concat([wrap(bytes), Buffer.of(0)]), Buffer.of(0xbf)]) {
    assert.throws(() => decodeFetchResponse(malformed), /CBOR/);
  }
});

test('HTTP fetch, OIDC and multipart store match the Jones project protocol', async t => {
  const requests = [];
  const base = await server(t, (req, res, body) => {
    requests.push([req.method, req.url, req.headers, body]);
    if (req.url.endsWith('/fetch')) res.writeHead(200, { 'Content-Type': 'application/cbor' }).end(wrap(packed));
    else if (req.url.startsWith('/oidc?')) res.end(JSON.stringify({ value: 'header.claims.signature' }));
    else res.writeHead(204).end();
  });
  assert.deepEqual(await fetchManifest(base + '/projects/hq', 'fixture-read', producer, hash), packed);
  const jwt = await oidcToken(base + '/oidc?existing=1', 'fixture-request', endpoint);
  await storeManifest(base + '/projects/hq', jwt, producer, packed);
  const [[fetchMethod, fetchUrl, fetchHeaders, fetchBody], [tokenMethod, tokenUrl, tokenHeaders], [storeMethod, storeUrl, storeHeaders, body]] = requests;
  assert.deepEqual([fetchMethod, fetchUrl, fetchHeaders['content-type'], fetchHeaders['user-agent'], fetchHeaders['x-jones-task-cache-read-token'], fetchHeaders.authorization],
    ['POST', '/projects/hq/fetch', 'application/cbor', 'vite-task/1.9.0', 'fixture-read', undefined]);
  assert.deepEqual(fetchBody, encodeEnvelope({ key: manifestKey(producer), secondary_key: Buffer.from(schema) }));
  assert.equal(tokenMethod, 'GET');
  assert.equal(new URL(tokenUrl, base).searchParams.get('audience'), endpoint);
  assert.equal(tokenHeaders.authorization, 'Bearer fixture-request');
  assert.deepEqual([storeMethod, storeUrl, storeHeaders['user-agent'], storeHeaders.authorization, storeHeaders['x-jones-task-cache-read-token']],
    ['POST', '/projects/hq/store', 'vite-task/1.9.0', 'Bearer header.claims.signature', undefined]);
  const boundary = /^multipart\/form-data; boundary=(jones-[a-f0-9]{32})$/.exec(storeHeaders['content-type'])[1];
  assert.deepEqual(body, storeBody(producer, packed, boundary));
  assert.ok(body.includes(Buffer.from('Content-Type: application/cbor\r\n')));
});

test('only the canonical same-repo non-draft PR can fetch', async () => {
  assert.equal(readGate(prEnv, pr), true);
  for (const [env, event] of [
    [{ ...prEnv, GITHUB_EVENT_NAME: 'workflow_dispatch' }, pr],
    [{ ...prEnv, GITHUB_EVENT_NAME: 'pull_request_target' }, pr],
    [prEnv, { pull_request: { ...pr.pull_request, draft: true } }],
    [prEnv, { pull_request: { ...pr.pull_request, head: { repo: { full_name: 'fork/HQ' } } } }],
    [prEnv, null],
  ]) {
    assert.equal(readGate(env, event), false);
    const unreachable = async () => assert.fail('unexpected network access');
    assert.deepEqual((await preparePlan(env, event, fingerprint, { producerFor: unreachable })).hits, {});
  }
});

test('marker binds immutable artifact name, producer, attempt, bytes and batches', async () => {
  assert.equal(verifyMarker(marker, artifactName, producer, [1]), hash);
  assert.throws(() => verifyMarker({ ...marker, producer: candidate }, artifactName, producer, [1]), /invalid/);
  assert.throws(() => verifyMarker(marker, artifactName, producer, [1, 2]), /invalid/);
  assert.throws(() => verifyMarker(marker, markerName(producer, digest), producer, [1]), /invalid/);
  assert.throws(() => packReceipts([{ ...receipt, batch: 2 }], producer, [1]), /invalid/);
  assert.throws(() => packReceipts([{ ...receipt, cones: { preview: record } }], producer, [1]), /invalid/);
  assert.throws(() => packReceipts([{ ...receipt, ids: ['one', 'one', 'preview'] }], producer, [1]), /duplicate/);
  const options = { producerFor: mockProducer, fetchValue: async () => packed };
  assert.deepEqual((await preparePlan(prEnv, pr, fingerprint, options)).hits, { one: record });
  for (const other of [{ ...fingerprint, runtime: { node: 'other' } }, { ...fingerprint, cones: { one: { ...fingerprint.cones.one, digest: hash } } }]) {
    assert.deepEqual((await preparePlan(prEnv, pr, other, options)).hits, {});
  }
  assert.deepEqual((await preparePlan(prEnv, pr, fingerprint, {
    ...options, fetchValue: async () => Buffer.concat([packed, Buffer.of(0)]),
  })).hits, {});
});

test('producer lookup requires a completed successful main attempt and follows the marker redirect without a token', async () => {
  const mainRun = {
    id: Number(producer.run), run_attempt: Number(producer.attempt), head_sha: producer.commit,
    head_branch: 'main', event: 'push', status: 'completed', conclusion: 'success',
    path: '.github/workflows/design-sections.yml', repository: { full_name: producer.repository },
    head_repository: { full_name: producer.repository },
  };
  const jobs = ['Design section inventory', 'Design batch (1)', 'Design sections', 'Design cache publisher']
    .map(name => ({ name, status: 'completed', conclusion: 'success' }));
  const signed = 'https://example.invalid/signed-marker-url';
  const seen = [];
  const asJson = value => Buffer.from(JSON.stringify(value));
  const get = async (url, options) => {
    seen.push(url);
    if (url === signed) {
      assert.equal(options.headers, undefined);
      return asJson(marker);
    }
    assert.equal(options.headers.Authorization, 'Bearer fixture');
    if (url.includes('/workflows/')) return asJson({ workflow_runs: [{ ...mainRun, id: 92, event: 'workflow_dispatch' }, mainRun] });
    if (url.endsWith('/artifacts?per_page=100')) return asJson({ artifacts: [{ id: 13, name: artifactName, expired: false }] });
    if (url.endsWith('/attempts/2/jobs?per_page=100')) return asJson({ jobs });
    if (url.endsWith('/artifacts/13/zip')) return signed;
    assert.fail('unexpected API path: ' + url);
  };
  const lookup = () => findProducer('https://api.github.com', 'fixture', undefined, { get, unzip: value => value });
  assert.deepEqual(await lookup(), { producer, batches: [1], hash });
  assert.ok(!seen.some(url => url.includes('/runs/92')));
  jobs[1].conclusion = 'skipped';
  seen.length = 0;
  await assert.rejects(lookup(), /no eligible main producer/);
  assert.ok(!seen.includes(signed));
});

test('unconfigured cache and failed HTTP reads leave no skipped cones', async t => {
  for (const env of [{ ...prEnv, JONES_TASK_CACHE_URL: '' }, { ...prEnv, T3_TASK_CACHE_READ_TOKEN: '' }]) {
    assert.deepEqual((await preparePlan(env, pr, fingerprint, { producerFor: async () => assert.fail('unexpected network') })).hits, {});
  }
  let response = '403';
  const base = await server(t, (_req, res) => {
    if (response === 'timeout') return;
    if (response === 'corrupt') res.end(Buffer.of(255));
    else if (response === 'tamper') res.end(wrap(Buffer.from('different')));
    else res.writeHead(Number(response)).end();
  });
  for (response of ['403', '404', '500', 'corrupt', 'tamper', 'timeout']) {
    const plan = await preparePlan(prEnv, pr, fingerprint, {
      producerFor: mockProducer, fetchValue: (_base, token, identity, expectedHash) =>
        fetchManifest(base, token, identity, expectedHash, { timeoutMs: response === 'timeout' ? 25 : 2000 }),
    });
    assert.deepEqual(plan.hits, {}, response);
  }
  const corrupt = gzipSync(Buffer.from('not JSON'));
  assert.deepEqual((await preparePlan(prEnv, pr, fingerprint, {
    producerFor: async () => ({ producer, batches: [1], hash: sha256(corrupt) }), fetchValue: async () => corrupt,
  })).hits, {});
});

test('publisher exposes a marker only after store succeeds and only on main push', async t => {
  const work = scratch(t);
  const markerPath = path.join(work, 'marker.json');
  const output = path.join(work, 'output');
  const env = { ...pushEnv, GITHUB_OUTPUT: output };
  const events = [];
  const requestToken = async (_url, _token, audience) => {
    assert.equal(audience, endpoint);
    events.push('oidc');
    return 'header.claims.signature';
  };
  const store = async (base, jwt, identity, bytes) => {
    assert.deepEqual([base, jwt, identity, bytes], [endpoint, 'header.claims.signature', producer, packed]);
    assert.equal(existsSync(markerPath), false);
    events.push('store');
  };
  await publish({ ...env, GITHUB_REF: 'refs/heads/work' }, [receipt], expected, markerPath, { requestToken, store });
  assert.deepEqual(events, []);
  await publish(env, [receipt], expected, markerPath, { requestToken, store: async () => { throw new Error('HTTP 500'); } });
  assert.equal(existsSync(markerPath), false);
  assert.equal(existsSync(output), false);
  await publish(env, [receipt], expected, markerPath, { requestToken, store });
  assert.deepEqual(events, ['oidc', 'oidc', 'store']);
  assert.deepEqual(JSON.parse(readFileSync(markerPath)), marker);
  assert.equal(readFileSync(output, 'utf8'), `marker_name=${artifactName}\n`);
});

const secondSection = { ...section, id: 'two' };
const secondReceipt = { ...receipt, batch: 2, ids: ['two'], cones: { two: record } };
const twoBatches = [...expected, { id: 2, sections: [secondSection] }];
const firstArtifact = 'hqd-r2-receipt-a2-b1';
const secondArtifact = 'hqd-r2-receipt-a2-b2';

for (const { name, inventory, downloads, validReceipts } of [
  { name: 'publishes a single flat receipt', inventory: expected, downloads: [['', receipt]], validReceipts: [receipt] },
  {
    name: 'publishes multiple receipts from artifact directories', inventory: twoBatches,
    downloads: [[firstArtifact, receipt], [secondArtifact, secondReceipt]], validReceipts: [receipt, secondReceipt],
  },
  {
    name: 'rejects a missing batch directory even with a flat receipt', inventory: twoBatches,
    downloads: [[firstArtifact, receipt], ['', secondReceipt]],
  },
  { name: 'rejects a flat receipt with the wrong batch', inventory: expected, downloads: [['', { ...receipt, batch: 2 }]] },
]) {
  test(`publish command ${name}`, async t => {
    const work = scratch(t);
    const markerPath = path.join(work, 'hqd-r2-marker.json');
    const output = path.join(work, 'output');
    for (const [artifact, value] of downloads) {
      const dir = path.join(work, 'hqd-r2-receipts', artifact);
      mkdirSync(dir, { recursive: true });
      writeFileSync(path.join(dir, 'hqd-r2-receipt.json'), JSON.stringify(value));
    }
    const calls = [];
    const jwt = 'header.claims.signature';
    await cli('publish', {
      ...pushEnv, RUNNER_TEMP: work, GITHUB_OUTPUT: output, HQD_EXPECTED_BATCHES: JSON.stringify(inventory),
    }, {
      requestToken: async (...args) => { calls.push(args); return jwt; },
      store: async (...args) => { calls.push(args); },
    });
    if (!validReceipts) {
      assert.deepEqual(calls, []);
      assert.equal(existsSync(markerPath), false);
      assert.equal(existsSync(output), false);
      return;
    }
    const batches = inventory.map(batch => batch.id);
    const value = packReceipts(validReceipts, producer, batches);
    const manifestSha256 = sha256(value);
    assert.deepEqual(calls, [
      [pushEnv.ACTIONS_ID_TOKEN_REQUEST_URL, pushEnv.ACTIONS_ID_TOKEN_REQUEST_TOKEN, endpoint],
      [endpoint, jwt, producer, value],
    ]);
    assert.deepEqual(JSON.parse(readFileSync(markerPath)), { schema, producer, batches, manifestSha256 });
    assert.equal(readFileSync(output, 'utf8'), `marker_name=${markerName(producer, manifestSha256)}\n`);
  });
}

test('rotation uses the full SHA-256 and any audit disagreement fails', () => {
  const ids = ['charlie', 'alpha', 'bravo'];
  const chosen = auditCone(ids, candidate.commit, candidate.run, candidate.attempt, '1');
  const index = Number(BigInt('0x' + sha256(candidate.commit + candidate.run + candidate.attempt + '1')) % 3n);
  assert.equal(chosen, [...ids].sort()[index]);
  assert.equal(new Set(Array.from({ length: 20 }, (_, n) => auditCone(ids, candidate.commit, candidate.run, String(n), '1'))).size, 3);
  assert.equal(auditCone([], candidate.commit, candidate.run, candidate.attempt, '1'), undefined);
  assert.doesNotThrow(() => verifyAudit(chosen, evidence, evidence));
  assert.throws(() => verifyAudit(chosen, evidence, { node: { ...evidence.node, digest: hash } }), /audit disagreed/);
  assert.throws(() => verifyAudit(chosen, evidence, { node: { ...evidence.node, count: 9 } }), /audit disagreed/);
});

test('runtime identity tolerates runner image patch updates', () => {
  const env = { RUNNER_OS: 'Linux', ImageVersion: '20261201.1.0' };
  const identity = runtimeIdentity(env);
  assert.deepEqual(runtimeIdentity({ ...env, ImageVersion: '20261208.1.0' }), identity);
  assert.equal(identity.runnerOS, 'Linux');
  assert.notDeepEqual(runtimeIdentity({ ...env, RUNNER_OS: 'Windows' }), identity);
  assert.equal(identity.platform, process.platform);
  assert.equal(identity.arch, process.arch);
  assert.equal(identity.node, process.versions.node);
  assert.match(identity.npm, /^\d+\.\d+\.\d+/);
  assert.equal(Object.hasOwn(identity, 'kernel'), false);
  assert.equal(Object.hasOwn(identity, 'osVersion'), false);
});

test('fingerprints hash cross-cone TSX configs and their extends without expanding includes', async t => {
  const work = scratch(t);
  const config = 'modules/design/two/tsconfig.json';
  const base = 'modules/design/two/jsx-base.json';
  const unrelated = 'modules/design/two/unrelated.ts';
  const compilerConfig = source => JSON.stringify({
    extends: './jsx-base.json', compilerOptions: { jsxImportSource: source }, include: ['unrelated.ts'],
  });
  for (const [file, content] of Object.entries({
    'package.json': '{}',
    'package-lock.json': '{"packages":{}}',
    '.github/workflows/design-sections.yml': '',
    'tools/ci/design-sections.mjs': '',
    'modules/design/one/tsconfig.json': '{"files":["check.test.ts"]}',
    'modules/design/one/check.test.ts': "import '../two/src/view.tsx';",
    'modules/design/two/src/view.tsx': 'export const view = <div />;',
    [config]: compilerConfig('react'),
    [base]: '{"compilerOptions":{"jsx":"react-jsx"}}',
    [unrelated]: 'export const unrelated = 1;',
  })) {
    const target = path.join(work, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  const env = { HQD_INVENTORY: 'one|modules/design/one|root|*.test.ts|-|-|-|-' };
  const cwd = process.cwd();
  process.chdir(work);
  try {
    const digest = async () => (await fingerprintSections([section], env, { runtime })).cones.one.digest;
    const original = await digest();
    writeFileSync(config, compilerConfig('preact'));
    const changed = await digest();
    assert.notEqual(changed, original, 'the imported TSX directory inherits this config');
    writeFileSync(base, '{"compilerOptions":{"jsx":"react-jsxdev"}}');
    const inherited = await digest();
    assert.notEqual(inherited, changed, 'the parent config extends this file');
    writeFileSync(unrelated, 'export const unrelated = 2;');
    assert.equal(await digest(), inherited);
  } finally { process.chdir(cwd); }
});

test('fingerprints cover cross-cone imports, config references, setup, assets, mode, lock and helpers', async t => {
  const work = scratch(t);
  const put = (file, content) => {
    const target = path.join(work, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  put('package.json', '{"workspaces":["packages/shared"]}');
  put('package-lock.json', '{"packages":{"node_modules/vitest":{}}}');
  put('tsconfig.json', '{}');
  put('.github/workflows/design-sections.yml', 'workflow');
  put('tools/ci/design-sections.mjs', '// runner');
  put('tools/ci/design-r2-cache.mjs', '// helper');
  put('packages/shared/package.json', '{"name":"@hq/shared","exports":{".":"./main.ts"}}');
  put('packages/shared/main.ts', 'export const n = 1;');
  put('modules/design/two/dep.ts', 'export const cross = 1;');
  put('modules/design/two/ref.ts', 'export const ref = 1;');
  put('modules/design/two/tsconfig.json', '{"files":["ref.ts"]}');
  put('modules/design/one/asset.svg', '<svg/>');
  put('modules/design/one/tsconfig.json', '{"extends":"../../../tsconfig.json","references":[{"path":"../two"}],"include":["check.test.ts"]}');
  put('modules/design/one/check.test.ts', "import '../two/dep.ts'; import '@hq/shared'; new URL('./asset.svg', import.meta.url);");
  put('modules/design/one/vitest.config.ts', "export default { test: { setupFiles: ['../two/setup.ts'] } };");
  put('modules/design/two/setup.ts', '// setup');
  put('modules/design/one/render.spec.ts', 'export {};');
  const mixed = { ...section, vitestConfig: 'modules/design/one/vitest.config.ts' };
  const env = { HQD_INVENTORY: 'one|modules/design/one|root|*.test.ts|vitest.config.ts|cone|*.spec.ts|-', HQD_CONCURRENCY: '2' };
  const cwd = process.cwd();
  process.chdir(work);
  try {
    const inputs = () => fingerprintSections([mixed, preview], env, { runtime });
    let before = await inputs();
    assert.ok(before.cones.one);
    assert.equal(before.cones.preview, undefined);
    for (const file of ['modules/design/one/asset.svg', 'modules/design/two/dep.ts', 'modules/design/two/ref.ts',
      'modules/design/two/setup.ts', 'packages/shared/main.ts', 'package-lock.json', 'tools/ci/design-r2-cache.mjs']) {
      put(file, readFileSync(file, 'utf8') + '\n');
      const after = await inputs();
      assert.ok(after.cones.one, file);
      assert.notEqual(after.cones.one.digest, before.cones.one.digest, file);
      before = after;
    }
    chmodSync('modules/design/one/asset.svg', 0o755);
    assert.notEqual((await inputs()).cones.one.digest, before.cones.one.digest);
    put('modules/design/one/check.test.ts', "const target = '../two/dep.ts'; await import(target);");
    assert.deepEqual((await inputs()).cones, {});
    put('modules/design/one/check.test.ts', "import '../../../../../outside.ts';");
    assert.deepEqual((await inputs()).cones, {});
    put('modules/design/one/check.test.ts', "export {};");
    symlinkSync('../../two', 'modules/design/one/symlink');
    assert.deepEqual((await inputs()).cones, {});
  } finally { process.chdir(cwd); }
});

test('Node evidence preserves file identities, case names and skip status', t => {
  const work = scratch(t);
  const testFile = path.join(work, 'sample.test.ts');
  writeFileSync(testFile, "import test from 'node:test';\ntest('passes', () => {});\ntest.skip('skips', () => {});\n");
  const inRepo = path.relative(process.cwd(), testFile);
  if (inRepo.startsWith('../')) {
    // Hosted runner RUNNER_TEMP is outside the checkout; exercise the file-name
    // normalization with a correctly rooted execution as the suite does.
    const original = process.cwd();
    process.chdir(work);
    try { verifyNodeEvidence(work, 'sample.test.ts'); }
    finally { process.chdir(original); }
  } else verifyNodeEvidence(work, inRepo);
});

function verifyNodeEvidence(work, testFile) {
  const one = { ...section, nodeCwd: '.', nodeGlob: testFile };
  // commandsFor validates paths against the cone. Substitute the synthetic
  // file in the existing command after validation, as Bash does for a glob.
  const reports = createEvidence(work, { one: { nodeFiles: [testFile], vitestFiles: [] } });
  const configured = reports.command(one, commandsFor(section)[1]);
  const env = { ...process.env, ...configured.env, NODE_GLOB: testFile };
  delete env.NODE_TEST_CONTEXT;
  const result = spawnSync(configured.command, configured.args, { encoding: 'utf8', env });
  assert.equal(result.status, 0, result.stderr + result.stdout);
  assert.deepEqual(reports.result('one').node.counts, evidence.node.counts);
}

test('read failures still run the exact original batch and propagate its test result', async t => {
  const work = scratch(t);
  const files = { plan: path.join(work, 'plan'), inputs: path.join(work, 'inputs') };
  const env = { ...prEnv, RUNNER_TEMP: work, HQD_CONCURRENCY: '1' };
  const sections = [section, preview];
  for (const status of [0, 1]) {
    assert.equal(await runBatch(env, files, sections, async (fresh, options) => {
      assert.equal(fresh, sections);
      assert.deepEqual(options, { concurrency: 1 });
      return status;
    }), status);
  }
});

test('runner reruns a hit and the remaining fresh cones, and fails on changed evidence', async t => {
  const work = scratch(t);
  const files = { plan: path.join(work, 'plan'), inputs: path.join(work, 'inputs') };
  writeFileSync(files.inputs, JSON.stringify(fingerprint));
  writeFileSync(files.plan, JSON.stringify({ schema, batch: '1', candidate, hits: { one: record } }));
  const env = { ...prEnv, RUNNER_TEMP: work, ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'fixture' };
  await assert.rejects(runBatch(env, files, [section, preview], async (fresh, options) => {
    assert.deepEqual(fresh.map(cone => cone.id), ['one', 'preview']);
    assert.equal(env.T3_TASK_CACHE_READ_TOKEN, undefined);
    assert.equal(env.GITHUB_TOKEN, undefined);
    assert.equal(env.ACTIONS_ID_TOKEN_REQUEST_TOKEN, undefined);
    assert.deepEqual(options.evidence.command(preview, commandsFor(preview)[0]), commandsFor(preview)[0]);
    writeFileSync(path.join(work, 'one-node.json'), [
      JSON.stringify({ file: path.resolve(fingerprint.cones.one.nodeFiles[0]), name: 'different', nesting: 0, status: 'passed' }),
      JSON.stringify({ summary: { passed: 1, skipped: 0, todo: 0 }, success: true }),
    ].join('\n'));
    return 0;
  }), /audit disagreed/);
  assert.deepEqual(identityFrom(env), candidate);
});
