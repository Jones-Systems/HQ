import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createEvidence } from './design-r2-evidence.mjs';
import { endpoint, fetchManifest, oidcToken, request, schema, sha256, storeManifest } from './design-r2-wire.mjs';
import { resolveConcurrency, runSectionsAsync, validateSections } from './design-sections.mjs';

const repository = 'Jones-Systems/HQ';
const sha = /^[a-f0-9]{40}$/;
const digest = /^[a-f0-9]{64}$/;
const number = /^[1-9][0-9]*$/;
const id = /^[a-z][a-z0-9-]*$/;
const markerPrefix = schema + '-marker-';
const publisher = 'Design cache publisher';
const limit = 100_000;
const json = file => JSON.parse(readFileSync(file));
const encode = value => JSON.stringify(value);
const same = (left, right) => encode(left) === encode(right);
const warning = message => console.log(`::warning title=Design result cache::${message}`);

export function identityFrom(env) {
  return { repository: env.GITHUB_REPOSITORY, commit: env.GITHUB_SHA, run: env.GITHUB_RUN_ID, attempt: env.GITHUB_RUN_ATTEMPT };
}

function validIdentity(identity) {
  return identity?.repository === repository && sha.test(identity.commit) && number.test(identity.run) && number.test(identity.attempt);
}

function validBatches(batches) {
  return Array.isArray(batches) && batches.length > 0 && batches.length <= 20
    && batches.every((batch, index) => batch === index + 1);
}

function exactFields(value, fields) {
  return value && Object.keys(value).length === fields.length && fields.every(field => Object.hasOwn(value, field));
}

function validEvidence(evidence) {
  return evidence && Object.keys(evidence).length > 0 && Object.entries(evidence).every(([runner, result]) =>
    ['node', 'vitest'].includes(runner) && exactFields(result, ['count', 'counts', 'digest']) && digest.test(result.digest)
    && exactFields(result.counts, ['passed', 'skipped', 'todo', 'pending'])
    && Object.values(result.counts).every(count => Number.isSafeInteger(count) && count >= 0)
    && result.counts.passed > 0 && result.count === Object.values(result.counts).reduce((sum, count) => sum + count, 0));
}

function validateCones(cones) {
  if (!cones || Array.isArray(cones) || Object.keys(cones).length > 19 || !Object.entries(cones).every(([cone, result]) =>
    id.test(cone) && cone !== 'preview' && exactFields(result, ['digest', 'evidence'])
    && digest.test(result.digest) && validEvidence(result.evidence))) throw new Error('invalid manifest cone evidence');
}

function validateManifest(value, producer) {
  if (value?.schema !== schema || !validIdentity(value.producer) || !validBatches(value.batches)
      || !same(value.producer, producer) || !value.runtime) throw new Error('invalid manifest producer or runtime');
  validateCones(value.cones);
  return value;
}

export function markerName(identity, hash) {
  return `${markerPrefix}${identity.commit.slice(0, 12)}-a${identity.attempt}-${hash}`;
}

export function verifyMarker(marker, name, identity, batches) {
  if (marker?.schema !== schema || !same(marker.producer, identity) || !validBatches(marker.batches)
      || !same(marker.batches, batches) || !digest.test(marker.manifestSha256)
      || name !== markerName(identity, marker.manifestSha256)) throw new Error('invalid immutable producer marker');
  return marker.manifestSha256;
}

export async function findProducer(api, token, signal, { get = request, unzip = unzipMarker } = {}) {
  const headers = {
    Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json',
    'User-Agent': 'hq-design-sections-r2', 'X-GitHub-Api-Version': '2022-11-28',
  };
  const options = { method: 'GET', headers, signal };
  const root = api + '/repos/' + repository + '/actions';
  const list = async (route, field) => {
    const reply = JSON.parse(await get(root + route, { ...options, limit: 4 * 1024 * 1024 }));
    if (!Array.isArray(reply[field])) throw new Error('invalid GitHub Actions response');
    return reply[field];
  };
  const runs = await list('/workflows/design-sections.yml/runs?branch=main&event=push&status=success&per_page=10', 'workflow_runs');
  for (const run of runs) {
    if (run.head_branch !== 'main' || run.event !== 'push' || run.status !== 'completed' || run.conclusion !== 'success'
        || !['.github/workflows/design-sections.yml', '.github/workflows/design-sections.yml@refs/heads/main'].includes(run.path)
        || run.repository?.full_name !== repository || run.head_repository?.full_name !== repository
        || !Number.isSafeInteger(run.id) || !Number.isSafeInteger(run.run_attempt)) continue;
    const producer = { repository, commit: run.head_sha, run: String(run.id), attempt: String(run.run_attempt) };
    if (!validIdentity(producer)) continue;
    const runPath = '/runs/' + producer.run;
    const artifacts = await list(runPath + '/artifacts?per_page=100', 'artifacts');
    const prefix = `${markerPrefix}${producer.commit.slice(0, 12)}-a${producer.attempt}-`;
    const markers = artifacts.filter(item => item.expired === false && typeof item.name === 'string'
      && item.name.startsWith(prefix) && digest.test(item.name.slice(prefix.length)));
    if (markers.length === 0) continue;
    if (markers.length !== 1 || artifacts.length >= 100) throw new Error('ambiguous producer artifacts');
    const jobs = await list(`${runPath}/attempts/${producer.attempt}/jobs?per_page=100`, 'jobs');
    if (jobs.length >= 100) throw new Error('incomplete producer job listing');
    const batches = jobs.flatMap(job => {
      const match = /^Design batch \(([1-9][0-9]*)\)$/.exec(job.name);
      return match ? [Number(match[1])] : [];
    }).sort((a, b) => a - b);
    if (!validBatches(batches)) continue;
    const required = ['Design section inventory', ...batches.map(batch => `Design batch (${batch})`), 'Design sections', publisher];
    if (!required.every(name => {
      const matching = jobs.filter(job => job.name === name);
      return matching.length === 1 && matching[0].status === 'completed' && matching[0].conclusion === 'success';
    })) continue;

    const artifact = markers[0];
    if (!Number.isSafeInteger(artifact.id) || artifact.id <= 0) throw new Error('invalid marker artifact ID');
    const location = await get(root + `/artifacts/${artifact.id}/zip`, { ...options, limit: 0 });
    if (typeof location !== 'string' || !URL.canParse(location) || new URL(location).protocol !== 'https:') {
      throw new Error('invalid GitHub artifact download URL');
    }
    // GitHub's redirect is a signed download; never forward the GitHub token.
    const zip = await get(location, { method: 'GET', signal, limit: 16 * 1024 });
    const bytes = unzip(zip);
    const hash = verifyMarker(JSON.parse(bytes), artifact.name, producer, batches);
    return { producer, batches, hash };
  }
  throw new Error('no eligible main producer with a published marker');
}

function unzipMarker(zip) {
  return execFileSync('funzip', [], {
    input: zip, env: {}, maxBuffer: 16 * 1024, timeout: 2000, stdio: ['pipe', 'pipe', 'pipe'],
  });
}

export function readGate(env, event) {
  return env.GITHUB_EVENT_NAME === 'pull_request' && env.GITHUB_REPOSITORY === repository
    && event?.pull_request?.draft === false && event.pull_request.head?.repo?.full_name === repository;
}

function publishGate(env) {
  return env.GITHUB_REPOSITORY === repository && env.GITHUB_EVENT_NAME === 'push'
    && env.GITHUB_REF === 'refs/heads/main' && env.JONES_TASK_CACHE_URL === endpoint;
}

export function auditCone(hits, candidateSha, runId, attempt, batchId) {
  if (!hits.length) return undefined;
  const offset = BigInt('0x' + sha256(candidateSha + runId + attempt + batchId)) % BigInt(hits.length);
  return [...hits].sort()[Number(offset)];
}

export function verifyAudit(cone, expected, actual) {
  if (!same(expected, actual)) throw new Error(`Fresh audit disagreed for Design cone ${cone}`);
}

export async function preparePlan(env, event, fingerprint, { producerFor = findProducer, fetchValue = fetchManifest } = {}) {
  const candidate = identityFrom(env);
  const batch = env.HQD_BATCH_ID;
  const plan = { schema, candidate, batch, hits: {} };
  if (!readGate(env, event)) return plan;
  if (env.JONES_TASK_CACHE_URL !== endpoint || !env.T3_TASK_CACHE_READ_TOKEN || !env.GITHUB_TOKEN || !validIdentity(candidate) || !number.test(batch)) {
    warning('Cache endpoint, read token, or job identity unavailable. Running all cones fresh.');
    return plan;
  }
  if (!fingerprint || !Object.keys(fingerprint.cones).length) {
    warning('No verified cone fingerprints. Running all cones fresh.');
    return plan;
  }
  try {
    const signal = AbortSignal.timeout(18_000);
    const { producer, batches, hash } = await producerFor('https://api.github.com', env.GITHUB_TOKEN, signal);
    const bytes = await fetchValue(endpoint, env.T3_TASK_CACHE_READ_TOKEN, producer, hash, { signal });
    if (bytes.length >= limit || sha256(bytes) !== hash) throw new Error('packed manifest SHA-256 or size mismatch');
    const manifest = validateManifest(JSON.parse(gunzipSync(bytes, { maxOutputLength: limit })), producer);
    if (!same(manifest.batches, batches) || !same(manifest.runtime, fingerprint.runtime)) throw new Error('producer batch or runtime mismatch');
    plan.hits = Object.fromEntries(Object.entries(fingerprint.cones).flatMap(([cone, input]) => {
      const hit = Object.hasOwn(manifest.cones, cone) && manifest.cones[cone];
      if (!hit || hit.digest !== input.digest) return [];
      const runners = [...(input.nodeFiles.length ? ['node'] : []), ...(input.vitestFiles.length ? ['vitest'] : [])];
      return exactFields(hit.evidence, runners) ? [[cone, hit]] : [];
    }));
    console.log(`Design cache: ${Object.keys(plan.hits).length} verified reusable cones.`);
  } catch (error) {
    warning(`Cache read failed (${error.message.split('\n')[0]}). Running all cones fresh.`);
  }
  return plan;
}

function tryRead(file) {
  try { return json(file); }
  catch { return undefined; }
}

function readBatchReceipts(work, attempt, expected) {
  const directory = path.join(work, 'hqd-r2-receipts');
  const filename = 'hqd-r2-receipt.json';
  return expected.map(batch => {
    const artifact = `hqd-r2-receipt-a${attempt}-b${batch.id}`;
    const nested = tryRead(path.join(directory, artifact, filename));
    if (nested !== undefined || expected.length !== 1) return nested;
    // download-artifact extracts a single match directly into the destination.
    return tryRead(path.join(directory, filename));
  });
}

export async function runBatch(env, files, sections, batchRunner = runSectionsAsync) {
  // Explicitly strip credentials from child commands even if a job is miswired.
  for (const name of ['T3_TASK_CACHE_READ_TOKEN', 'GITHUB_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_TOKEN', 'ACTIONS_ID_TOKEN_REQUEST_URL']) {
    delete env[name];
  }
  const candidate = identityFrom(env);
  const fingerprint = tryRead(files.inputs);
  const plan = tryRead(files.plan);
  let hits = {};
  if (plan && fingerprint && same(plan.candidate, candidate) && plan.batch === env.HQD_BATCH_ID && plan.schema === schema) {
    try {
      validateCones(plan.hits);
      if (!Object.entries(plan.hits).every(([cone, hit]) =>
        sections.some(section => section.id === cone) && fingerprint.cones[cone]?.digest === hit.digest)) {
        throw new Error('cache plan lacks matching cone fingerprint');
      }
      hits = plan.hits;
    } catch { warning('Invalid local cache plan. Running all cones fresh.'); }
  }
  const audit = auditCone(Object.keys(hits), candidate.commit, candidate.run, candidate.attempt, env.HQD_BATCH_ID);
  const fresh = sections.filter(section => !Object.hasOwn(hits, section.id) || section.id === audit);
  const produce = publishGate(env) && fingerprint && validIdentity(candidate);
  const concurrency = resolveConcurrency(env);
  if (!produce && !audit) return batchRunner(sections, { concurrency });

  const reporting = produce ? fingerprint.cones : { [audit]: fingerprint.cones[audit] };
  const evidence = createEvidence(env.RUNNER_TEMP, reporting);
  console.log(`Design cache: ${Object.keys(hits).length} hits${audit ? `; rerunning ${audit} for fresh audit` : ''}.`);
  for (const cone of Object.keys(hits).filter(cone => cone !== audit)) console.log(`Design section (${cone}): matched verified main result.`);
  const status = await batchRunner(fresh, { originalBatchSize: sections.length, evidence, concurrency });
  if (status !== 0) return status;
  if (audit) {
    let actual;
    try { actual = evidence.result(audit); }
    catch (error) { throw new Error(`Fresh audit could not verify Design cone ${audit}: ${error.message}`); }
    verifyAudit(audit, hits[audit].evidence, actual);
  }
  if (produce) {
    try {
      const { fingerprintSections } = await import('./design-r2-inputs.mjs');
      const after = await fingerprintSections(sections, env, { runtime: fingerprint.runtime });
      const cones = {};
      for (const [cone, input] of Object.entries(reporting)) {
        try {
          if (after.cones[cone]?.digest !== input.digest) throw new Error('inputs changed during tests');
          cones[cone] = { digest: input.digest, evidence: evidence.result(cone) };
        } catch (error) { warning(`Could not record ${cone} (${error.message}). This cone will run fresh on readers.`); }
      }
      writeFileSync(files.receipt, encode({ schema, producer: candidate, batch: Number(env.HQD_BATCH_ID),
        runtime: fingerprint.runtime, ids: sections.map(section => section.id), cones }), { mode: 0o600 });
    } catch (error) { warning(`Fresh tests passed, but the receipt is unavailable (${error.message}).`); }
  }
  return 0;
}

export function packReceipts(receipts, producer, batches) {
  const ids = new Set();
  const cones = {};
  const runtime = receipts[0]?.runtime;
  if (!validBatches(batches) || !runtime || receipts.length !== batches.length) throw new Error('incomplete batch receipts');
  for (const [index, receipt] of receipts.entries()) {
    if (receipt.schema !== schema || !same(receipt.producer, producer) || receipt.batch !== batches[index]
      || !same(receipt.runtime, runtime) || !Array.isArray(receipt.ids) || !receipt.ids.length) {
      throw new Error('invalid or incompatible batch receipt');
    }
    validateCones(receipt.cones);
    for (const cone of receipt.ids) {
      if (!id.test(cone) || ids.has(cone)) throw new Error('invalid or duplicate receipt cone');
      ids.add(cone);
    }
    for (const [cone, result] of Object.entries(receipt.cones)) {
      if (!receipt.ids.includes(cone)) throw new Error('receipt evidence outside its batch');
      cones[cone] = result;
    }
  }
  if (!ids.has('preview') || !Object.keys(cones).length) throw new Error('incomplete Design inventory evidence');
  const manifest = validateManifest({ schema, producer, batches, runtime, cones }, producer);
  const plain = Buffer.from(encode(manifest));
  if (plain.length >= limit) throw new Error('packed manifest exceeds size budget');
  return gzipSync(plain);
}

export async function publish(env, receipts, expected, marker, { requestToken = oidcToken, store = storeManifest } = {}) {
  if (!publishGate(env)) return;
  const producer = identityFrom(env);
  const batches = expected.map(batch => Number(batch.id));
  try {
    if (!validIdentity(producer) || !expected.every((batch, index) => same(batch.sections.map(cone => cone.id), receipts[index]?.ids))) {
      throw new Error('receipt coverage differs from inventory');
    }
    const value = packReceipts(receipts, producer, batches);
    const jwt = await requestToken(env.ACTIONS_ID_TOKEN_REQUEST_URL, env.ACTIONS_ID_TOKEN_REQUEST_TOKEN, endpoint);
    await store(endpoint, jwt, producer, value);
    const manifestSha256 = sha256(value);
    writeFileSync(marker, encode({ schema, producer, batches, manifestSha256 }), { flag: 'wx', mode: 0o600 });
    appendFileSync(env.GITHUB_OUTPUT, `marker_name=${markerName(producer, manifestSha256)}\n`);
    console.log(`Published ${value.length} bytes of Design cone evidence (${manifestSha256}).`);
  } catch (error) {
    warning(`Manifest publication unavailable (${error.message.split('\n')[0]}).`);
  }
}

export async function cli(command, env, publishOptions) {
  const work = env.RUNNER_TEMP;
  const files = {
    inputs: path.join(work, 'hqd-r2-inputs.json'), plan: path.join(work, 'hqd-r2-plan.json'),
    receipt: path.join(work, 'hqd-r2-receipt.json'),
  };
  if (command === 'fingerprint') {
    try {
      const { fingerprintSections } = await import('./design-r2-inputs.mjs');
      const input = await fingerprintSections(validateSections(JSON.parse(env.HQD_SECTIONS)), env);
      writeFileSync(files.inputs, encode(input), { mode: 0o600 });
    } catch (error) { warning(`Fingerprint unavailable (${error.message}). Running all cones fresh.`); }
  } else if (command === 'fetch') {
    const plan = await preparePlan(env, tryRead(env.GITHUB_EVENT_PATH), tryRead(files.inputs));
    writeFileSync(files.plan, encode(plan), { mode: 0o600 });
  } else if (command === 'run') {
    return runBatch(env, files, validateSections(JSON.parse(env.HQD_SECTIONS)));
  } else if (command === 'publish') {
    const expected = JSON.parse(env.HQD_EXPECTED_BATCHES);
    const receipts = readBatchReceipts(work, env.GITHUB_RUN_ATTEMPT, expected);
    await publish(env, receipts, expected, path.join(work, 'hqd-r2-marker.json'), publishOptions);
  } else throw new Error('expected fingerprint, fetch, run or publish');
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { process.exitCode = await cli(process.argv[2], process.env); }
  catch (error) { console.error(`::error::${error.message}`); process.exitCode = 1; }
}
