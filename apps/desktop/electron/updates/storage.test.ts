import { afterAll, expect, it } from 'vitest';
import { mkdtemp, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
