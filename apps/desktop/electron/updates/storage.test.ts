import { afterAll, describe, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { contract, UpdateFailure } from './contract.js';
import { createUpdateStorage } from './storage.js';
import { candidate, installation, manifest, response, transport, zip } from './fixtures.test-support.js';

const tmpBase = realpath(tmpdir());
const roots: string[] = [];
afterAll(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });
const sampleBytes = zip([{ name: 'HQ.app/Contents/MacOS/HQ', content: 'binary', mode: 0o100755 }]);
const sampleHash = createHash('sha256').update(sampleBytes).digest('hex');
async function fixture() {
  const root = await mkdtemp(join(await tmpBase, 'hq-storage-test-')); roots.push(root);
  const record = installation(root), bytes = sampleBytes;
  const selected = candidate(manifest({ archive: { name: 'hq-darwin-arm64.zip', size: bytes.length, sha256: sampleHash, expandedSize: 6, fileCount: 1 } }));
  await mkdir(record.userData); await mkdir(record.sessionData);
  await writeFile(join(record.userData, 'untouched'), 'profile'); await writeFile(join(record.sessionData, 'untouched'), 'session');
  return { root, record, bytes, selected };
}
it.concurrent('authenticates the streamed archive hash before native verification and writes only its own state', async () => {
  const f = await fixture(), verifyCalls: unknown[] = [];
  let verifyBundleCalls = 0;
  const verify = async (input: unknown) => { verifyCalls.push(input); };
  const verifyBundle = async () => { verifyBundleCalls++; };
  const storage = createUpdateStorage(f.record, transport(f.bytes), verify, verifyBundle);
  await storage.initialize();
  const prepared = await storage.prepare(f.selected, new AbortController().signal, () => {}, () => {});
  expect(verifyCalls).toEqual([expect.objectContaining({ archiveHash: f.selected.manifest.archive.sha256 })]);
  expect(verifyBundleCalls).toBe(1);
  expect(prepared.bundlePath).toBe(join(f.record.stateRoot, 'download-cache', f.selected.candidateId, 'extracted/HQ.app'));
  expect(await readFile(join(f.record.userData, 'untouched'), 'utf8')).toBe('profile');
  expect(await readFile(join(f.record.sessionData, 'untouched'), 'utf8')).toBe('session');
  expect(await readdir(join(f.record.stateRoot, 'download-cache'))).toEqual([f.selected.candidateId]);
});
it.concurrent('removes its exact partial directory after truncation, hash mismatch and cancellation', async () => {
  const f = await fixture();
  for (const mode of ['truncated', 'hash', 'abort']) {
    const controller = new AbortController();
    let verifyCalls = 0;
    const verify = async () => { verifyCalls++; };
    const bytes = mode === 'truncated' ? f.bytes.subarray(0, 5) : Buffer.from(f.bytes);
    if (mode === 'hash') bytes[40] = bytes[40]! ^ 1;
    const transfer = mode === 'abort' ? async () => ({ ...response(bytes), body: (async function* () { yield bytes.subarray(0, 5); controller.abort(); yield bytes.subarray(5); })() }) : transport(bytes);
    const storage = createUpdateStorage(f.record, transfer, verify, async () => {});
    await storage.initialize();
    await expect(storage.prepare(f.selected, controller.signal, () => {}, () => {})).rejects.toMatchObject({ code: mode === 'abort' ? 'cancelled' : 'integrity' });
    expect(await readdir(join(f.record.stateRoot, 'download-cache'))).toEqual([]);
    expect(verifyCalls).toBe(0);
  }
});
it.concurrent('removes preparation on provenance or native seal failure and refuses state inside a profile', async () => {
  const f = await fixture();
  for (const stage of ['provenance', 'native']) {
    const reject = async () => { throw Error(stage); };
    const storage = createUpdateStorage(f.record, transport(f.bytes), stage === 'provenance' ? reject : async () => {}, stage === 'native' ? reject : async () => {});
    await storage.initialize();
    await expect(storage.prepare(f.selected, new AbortController().signal, () => {}, () => {})).rejects.toThrow(stage);
    expect(await readdir(join(f.record.stateRoot, 'download-cache'))).toEqual([]);
  }
  const invalid = createUpdateStorage({ ...f.record, stateRoot: join(f.record.userData, 'updates') }, transport(f.bytes), async () => {}, async () => {});
  await expect(invalid.initialize()).rejects.toMatchObject({ code: 'permission' });
  expect(await readdir(f.record.userData)).toEqual(['untouched']);
});

describe('a cached download that is damaged', () => {
  // Reads the receipt from the extracted files, as the native check does first.
  const receipt = JSON.stringify(contract.receiptOf(manifest()));
  const verifyBundle = async (path: string) => { await contract.readBuildReceipt(path); };
  async function cached() {
    const f = await fixture();
    const bytes = zip([{ name: 'HQ.app/Contents/MacOS/HQ', content: 'binary', mode: 0o100755 }, { name: 'HQ.app/Contents/Resources/app/build-receipt.json', content: receipt }]);
    const selected = candidate(manifest({ archive: { name: 'hq-darwin-arm64.zip', size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), expandedSize: 6 + receipt.length, fileCount: 2 } }));
    let downloads = 0;
    const get = transport(bytes);
    const storage = createUpdateStorage(f.record, (...request) => { downloads++; return get(...request); }, async () => {}, verifyBundle);
    await storage.initialize();
    const prepare = () => storage.prepare(selected, new AbortController().signal, () => {}, () => {});
    const prepared = await prepare();
    return { ...f, selected, storage, prepare, prepared, downloads: () => downloads, receiptPath: join(prepared.bundlePath, 'Contents/Resources/app/build-receipt.json'), folder: join(f.record.stateRoot, 'download-cache', selected.candidateId) };
  }

  it('is reused while it is intact', async () => {
    const f = await cached();
    expect(await f.prepare()).toEqual(f.prepared);
    expect(f.downloads()).toBe(1);
  });
  it.each(['', '{', '{"schemaVersion":1}'])('reports an unreadable build receipt (%j) as damage, not as an invalid request', async text => {
    const f = await cached();
    await writeFile(f.receiptPath, text);
    await expect(f.storage.validatePrepared(f.prepared, f.selected, new AbortController().signal)).rejects.toMatchObject({ code: 'integrity' });
  });
  it.each(['receipt', 'archive', 'bundle'])('is downloaded afresh when its %s is damaged and no saved record names it', async part => {
    const f = await cached();
    if (part === 'receipt') await writeFile(f.receiptPath, '{');
    else if (part === 'archive') await writeFile(join(f.folder, 'archive.zip'), 'short');
    else await rm(f.prepared.bundlePath, { recursive: true });
    expect(await f.prepare()).toEqual(f.prepared);
    expect(f.downloads()).toBe(2);
    expect(await readFile(f.receiptPath, 'utf8')).toBe(receipt);
  });
  it('is left alone while an installation still refers to it', async () => {
    const f = await cached();
    await writeFile(f.receiptPath, '{');
    await writeFile(join(f.record.stateRoot, 'transaction.json'), JSON.stringify({ schemaVersion: 1, candidate: { candidateId: f.selected.candidateId } }));
    await expect(f.prepare()).rejects.toMatchObject({ code: 'integrity' });
    expect(f.downloads()).toBe(1);
    expect(await readFile(f.receiptPath, 'utf8')).toBe('{');
  });
  it('is left alone while an accepted installation still names it', async () => {
    const f = await cached();
    await writeFile(join(f.record.stateRoot, 'scheduled.json'), JSON.stringify({ schemaVersion: 1, candidate: f.prepared }));
    await f.storage.discard(f.prepared);
    expect(await readFile(f.receiptPath, 'utf8')).toBe(receipt);
    await rm(join(f.record.stateRoot, 'scheduled.json'));
    await f.storage.discard(f.prepared);
    await expect(readFile(f.receiptPath, 'utf8')).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it.each([
    ['had no free process', { code: 'EAGAIN', syscall: 'spawn /usr/bin/codesign' }],
    ['was missing', { code: 'ENOENT', syscall: 'spawn /usr/bin/codesign' }],
    ['took too long', { code: null, killed: true, signal: 'SIGTERM' }],
  ])('is kept when the check of its bundle %s', async (_name, failure) => {
    const f = await cached();
    const unchecked = createUpdateStorage(f.record, async () => { throw Error('no download expected'); }, async () => {}, async () => { throw Object.assign(Error('not checked'), failure); });
    await expect(unchecked.prepare(f.selected, new AbortController().signal, () => {}, () => {})).rejects.toMatchObject({ message: 'not checked', downloadKept: true });
    expect(await f.prepare()).toEqual(f.prepared);
    expect(f.downloads()).toBe(1);
  });
  it('is kept when only the release proof could not be checked', async () => {
    const f = await cached();
    const offline = createUpdateStorage(f.record, async () => { throw Error('no download expected'); }, async () => { throw new UpdateFailure('provenance'); }, verifyBundle);
    await expect(offline.prepare(f.selected, new AbortController().signal, () => {}, () => {})).rejects.toMatchObject({ code: 'provenance' });
    expect(await readFile(f.receiptPath, 'utf8')).toBe(receipt);
  });
});
