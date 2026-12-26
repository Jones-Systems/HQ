import { afterEach, expect, it, vi } from 'vitest';
import { join } from 'node:path';
import type { PreparedCandidate } from '@hq/contracts/updates';
import { createUpdateHost, type UpdateClock } from './host.js';
import { candidate, installed, installation, manifest, publication } from './fixtures.test-support.js';
import type { SavedState, UpdateStorage } from './storage.js';
import { UpdateFailure } from './contract.js';

const hosts: ReturnType<typeof createUpdateHost>[] = [];
afterEach(async () => { for (const host of hosts.splice(0)) await host.dispose(); });
function fixture() {
  const root = join(import.meta.dirname, 'unread-fixture'), record = installation(root), selected = candidate();
  let persisted: SavedState | null = null, now = Date.parse('2026-10-22T12:00:00.000Z'), handle = 0;
  const timers = new Map<number, { callback: () => void; milliseconds: number }>();
  const clock: UpdateClock = {
    now: () => now, random: () => 0.5,
    setTimeout(callback, milliseconds) { const id = ++handle; timers.set(id, { callback, milliseconds }); return id; },
    clearTimeout(value) { timers.delete(value as number); },
  };
  const storage = {
    trustCache: join(record.stateRoot, 'trust-cache'), initialize: vi.fn(async () => {}), read: vi.fn(async (): Promise<unknown> => persisted),
    write: vi.fn(async (value: SavedState) => { persisted = structuredClone(value); }),
    prepare: vi.fn<UpdateStorage['prepare']>(async value => ({ schemaVersion: 1, candidateId: value.candidateId, manifest: value.manifest, bundlePath: join(record.stateRoot, 'download-cache', value.candidateId, 'extracted/HQ.app') })),
    validatePrepared: vi.fn(async () => {}), discard: vi.fn(async () => {}),
  } satisfies UpdateStorage;
  const discover = vi.fn(async () => selected), schedule = vi.fn(async (_candidate: PreparedCandidate) => {}), cancelScheduled = vi.fn(async () => {});
  function make() {
    const host = createUpdateHost({ installed: installed(), record, schedule, cancelScheduled, platform: 'darwin', architecture: 'arm64', adapters: { storage, discover, clock } });
    hosts.push(host); return host;
  }
  return { host: make(), make, record, storage, discover, schedule, cancelScheduled, selected, timers, clock, advance: (milliseconds: number) => { now += milliseconds; } };
}

it('keeps an unconfigured or non-macOS host inert without touching storage or the network', async () => {
  const storage = { initialize: vi.fn() } as unknown as UpdateStorage, transport = vi.fn();
  for (const platform of ['darwin', 'linux']) {
    const host = createUpdateHost({ installed: installed(), record: platform === 'darwin' ? null : installation('/unread'), schedule: vi.fn(), cancelScheduled: vi.fn(), platform, architecture: 'arm64', adapters: { storage, transport } });
    hosts.push(host); host.start();
    expect(host.status()).toMatchObject({ supported: false, phase: 'unavailable' });
    expect(await host.call('check', {})).toMatchObject({ ok: false, code: 'unavailable' });
  }
  expect(storage.initialize).not.toHaveBeenCalled(); expect(transport).not.toHaveBeenCalled();
});
it('keeps a finished download when every release that a check reads belongs to the other channel', async () => {
  const f = fixture(), release = publication();
  const host = createUpdateHost({ installed: installed(), record: f.record, schedule: f.schedule, cancelScheduled: f.cancelScheduled, platform: 'darwin', architecture: 'arm64', adapters: { storage: f.storage, transport: release.get, verifyProvenance: async () => {}, clock: f.clock } });
  hosts.push(host);
  await host.call('check', {});
  const { candidateId } = host.status().candidate!;
  expect(await host.call('download', { candidateId })).toMatchObject({ ok: true, status: { phase: 'ready' } });
  release.releases.splice(0, 1, ...Array.from({ length: 200 }, () => ({ ...release.releases[0]!, prerelease: false })));
  expect(await host.call('check', {})).toMatchObject({ ok: true, status: { phase: 'ready', candidate: { candidateId } } });
  expect(f.storage.discard).not.toHaveBeenCalled();
  expect(await host.call('schedule', { candidateId })).toMatchObject({ ok: true, status: { phase: 'scheduled' } });
});
it('requires consent for the exact current candidate and keeps scheduling cancellable without ending the session', async () => {
  const f = fixture();
  expect(await f.host.call('check', {})).toMatchObject({ ok: true, status: { phase: 'available' } });
  expect(await f.host.call('download', { candidateId: '0'.repeat(64) })).toMatchObject({ ok: false, code: 'stale-candidate' });
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'invalid' });
  expect(await f.host.call('download', { candidateId: f.selected.candidateId })).toMatchObject({ ok: true, status: { phase: 'ready' } });
  expect(f.schedule).not.toHaveBeenCalled();
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: true, status: { phase: 'scheduled' } });
  expect(f.schedule).toHaveBeenCalledOnce(); expect(f.storage.validatePrepared).toHaveBeenCalledOnce();
  expect(await f.host.call('cancelScheduled', {})).toMatchObject({ ok: true, status: { phase: 'ready' } });
  expect(f.cancelScheduled).toHaveBeenCalledOnce();
  const next = candidate(manifest({ buildSequence: 3, runId: '3', sourceSha: '1'.repeat(40) }));
  f.discover.mockResolvedValueOnce(next);
  await f.host.call('check', {});
  expect(f.storage.discard).toHaveBeenCalledOnce();
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'stale-candidate' });
  expect(f.schedule).toHaveBeenCalledOnce();
});
it('allows only one check or transfer and fully awaits cancellation before returning', async () => {
  const f = fixture();
  await f.host.call('check', {});
  f.storage.prepare.mockImplementationOnce(async (_selected, signal, progress) => {
    progress(1);
    await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(new UpdateFailure('cancelled')), { once: true }));
    throw Error('unreachable');
  });
  const download = f.host.call('download', { candidateId: f.selected.candidateId });
  await Promise.resolve(); await Promise.resolve();
  expect(await f.host.call('check', {})).toMatchObject({ ok: false, code: 'busy' });
  expect(await f.host.call('download', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'busy' });
  expect(await f.host.call('cancelDownload', {})).toMatchObject({ ok: true, status: { phase: 'available', progress: null } });
  expect(await download).toMatchObject({ ok: false, code: 'cancelled' });
  expect(f.schedule).not.toHaveBeenCalled();
});
it('persists preferences and ready state, with automatic download disabled by default', async () => {
  const f = fixture();
  expect(f.host.status().preferences.backgroundDownload).toBe(false);
  await f.host.call('preferences', { automaticChecks: false, backgroundDownload: true });
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  const resumed = f.make();
  expect(await resumed.call('status', {})).toMatchObject({ ok: true, status: { phase: 'ready', preferences: { automaticChecks: false, backgroundDownload: true } } });
});
it('delays automatic checks with jitter and releases timers, listeners and transfers on disposal', async () => {
  const f = fixture(), listener = vi.fn();
  f.host.subscribe(listener); f.host.start(); await f.host.call('status', {});
  expect(f.discover).not.toHaveBeenCalled();
  expect([...f.timers.values()].some(timer => timer.milliseconds === 60000)).toBe(true);
  expect(f.host.status().nextCheckAt).toBe('2026-10-22T12:01:00.000Z');
  await f.host.call('check', {});
  f.storage.prepare.mockImplementationOnce(async (_selected, signal) => {
    await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(new UpdateFailure('cancelled')), { once: true }));
    throw Error('unreachable');
  });
  const pending = f.host.call('download', { candidateId: f.selected.candidateId });
  await Promise.resolve(); await Promise.resolve();
  const count = listener.mock.calls.length;
  await f.host.dispose(); await pending;
  expect(f.timers.size).toBe(0); expect(listener).toHaveBeenCalledTimes(count);
  expect(await f.host.call('check', {})).toMatchObject({ ok: false, code: 'unavailable' });
});
it('rejects extra payloads and redacts transport errors and recovery paths', async () => {
  const f = fixture();
  for (const [route, params] of [['status', { path: '/private' }], ['preferences', { automaticChecks: true, backgroundDownload: false, url: 'https://attacker' }], ['download', { candidateId: f.selected.candidateId, path: '/private' }], ['quit', {}]] as const) expect(await f.host.call(route, params)).toMatchObject({ ok: false, code: 'invalid' });
  f.discover.mockRejectedValueOnce(Error('/private/profile/password'));
  const result = await f.host.call('check', {});
  expect(JSON.stringify(result)).not.toContain('/private');
  const recovery = createUpdateHost({ installed: installed(), record: f.record, schedule: f.schedule, cancelScheduled: f.cancelScheduled, platform: 'darwin', architecture: 'arm64', recovery: { state: '/private/state', message: '/private/profile' }, adapters: { storage: f.storage } });
  hosts.push(recovery);
  expect(JSON.stringify(recovery.status())).not.toContain('/private');
});
it('checks, saves settings and installs again after an update that did not start was rolled back', async () => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId }); await f.host.call('schedule', { candidateId: f.selected.candidateId });
  // The next launch used up the acceptance, the new HQ never became healthy, and the prior one was restored.
  const restart = () => {
    const host = createUpdateHost({ installed: installed(), record: f.record, schedule: f.schedule, cancelScheduled: f.cancelScheduled, platform: 'darwin', architecture: 'arm64', recovery: { state: 'restored', message: '/private/profile' }, adapters: { storage: f.storage, discover: f.discover, clock: f.clock } });
    hosts.push(host); return host;
  };
  const restored = restart();
  const recovery = { state: 'restored', message: 'The last update was not completed. HQ went back to the version before it, and your data was kept.' };
  expect(await restored.call('status', {})).toMatchObject({ ok: true, status: { phase: 'ready', error: null, recovery } });
  expect(await restored.call('preferences', { automaticChecks: true, backgroundDownload: true })).toMatchObject({ ok: true });
  expect(await restored.call('check', {})).toMatchObject({ ok: true, status: { phase: 'ready', recovery } });
  expect(f.discover).toHaveBeenCalledTimes(2);
  // Automatic checks run again too, on this start and the next.
  const next = restart();
  f.timers.clear(); next.start();
  await vi.waitFor(() => expect(f.timers.size).toBe(1));
  expect(await next.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: true, status: { phase: 'scheduled' } });
  expect(f.schedule).toHaveBeenCalledTimes(2);
});
const start = (f: ReturnType<typeof fixture>, failure: { code: string; syscall?: string }, accepted = f.selected) => {
  const candidate: PreparedCandidate = { schemaVersion: 1, candidateId: accepted.candidateId, manifest: accepted.manifest, bundlePath: join(f.record.stateRoot, 'download-cache', accepted.candidateId, 'extracted/HQ.app') };
  const host = createUpdateHost({ installed: installed(), record: f.record, schedule: f.schedule, cancelScheduled: f.cancelScheduled, platform: 'darwin', architecture: 'arm64', notInstalled: { ...failure, candidate }, adapters: { storage: f.storage, discover: f.discover, clock: f.clock } });
  hosts.push(host); return host;
};
it.each([
  ['it did not pass its check', { code: 'ENOENT' }, 'integrity', 'The scheduled update did not pass HQ’s check, so it was not installed. HQ tries again at its next start, or you can cancel it and install it again.'],
  ['its check could not run', { code: 'ENOENT', syscall: 'spawn /usr/bin/codesign' }, 'unverified', 'The scheduled update could not be installed at this start. HQ tries again at its next start, or you can cancel it.'],
  ['the disk is too full', { code: 'space' }, 'space', 'There was not enough free space to install the scheduled update. HQ tries again at its next start, or you can cancel it.'],
  ['HQ may not write to its folder', { code: 'permission' }, 'permission', 'HQ may not change the folder it is installed in, so the scheduled update could not be installed. HQ tries again at its next start, or you can cancel it.'],
  ['too many earlier versions are kept', { code: 'retained' }, 'space', 'The scheduled update could not be installed because HQ already keeps as many earlier versions as it may. Cancel it to stay on this version.'],
])('says why a scheduled update was not installed, and lets it be cancelled, when %s', async (_name, failure, code, message) => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  // The answer to scheduling was lost, so only the installation itself knows that it was accepted.
  f.schedule.mockRejectedValueOnce(Error('unknown durable result'));
  await f.host.call('schedule', { candidateId: f.selected.candidateId });
  const next = start(f, failure);
  expect(await next.call('status', {})).toMatchObject({ ok: true, status: { phase: 'scheduled', error: { code, message } } });
  expect(await next.call('check', {})).toMatchObject({ ok: false, code: 'busy' });
  expect(await next.call('cancelScheduled', {})).toMatchObject({ ok: true, status: { phase: 'ready', error: null } });
  expect(f.cancelScheduled).toHaveBeenCalledExactlyOnceWith(f.selected.candidateId);
  // From here on it is an ordinary update again, whose files are checked in full before it is accepted.
  expect(await next.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: true, status: { phase: 'scheduled' } });
  expect(await next.call('cancelScheduled', {})).toMatchObject({ ok: true, status: { phase: 'ready' } });
});
it.each(['older', 'missing', 'damaged', 'unreadable'])('shows and cancels the update that is really scheduled when the saved record is %s', async record => {
  const f = fixture(), really = candidate(manifest({ version: '0.3.0', buildSequence: 9, releaseTag: 'hq-desktop-0.3.0' }));
  if (record === 'older') { await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId }); }
  if (record === 'damaged') f.storage.read.mockResolvedValue({ schemaVersion: 1 });
  if (record === 'unreadable') f.storage.read.mockRejectedValue(new SyntaxError('Unexpected end of JSON input'));
  const next = start(f, { code: 'ENOENT' }, really);
  await next.call('status', {});
  expect(next.status()).toMatchObject({ phase: 'scheduled', candidate: { candidateId: really.candidateId, version: '0.3.0' }, error: { code: 'integrity', message: expect.stringContaining('The scheduled update') } });
  const settings = { automaticChecks: false, backgroundDownload: true }, readable = record === 'older' || record === 'missing';
  expect(await next.call('preferences', settings)).toMatchObject({ ok: readable, status: { phase: 'scheduled' } });
  if (readable) expect(await start(f, { code: 'ENOENT' }, really).call('status', {})).toMatchObject({ ok: true, status: { phase: 'scheduled', preferences: settings } });
  expect(await next.call('cancelScheduled', {})).toMatchObject({ ok: true });
  expect(f.cancelScheduled).toHaveBeenCalledExactlyOnceWith(really.candidateId);
  // The saved record is shown again, as far as it can be read, and one that can't be read is not written over.
  if (record === 'older') expect(next.status()).toMatchObject({ phase: 'ready', candidate: { candidateId: f.selected.candidateId }, error: null });
  if (record === 'missing') expect(await next.call('check', {})).toMatchObject({ ok: true, status: { phase: 'available' } });
  if (!readable) {
    expect(next.status()).toMatchObject({ phase: 'error', candidate: null, error: { code: record === 'damaged' ? 'integrity' : 'unverified' } });
    expect(f.storage.write).not.toHaveBeenCalled();
    for (const route of ['check', 'cancelScheduled']) expect(await next.call(route, {})).toMatchObject({ ok: false });
  }
});
it.each(['held', 'awaiting-health', 'prepared'])('changes nothing while a recovery is unfinished (%s)', async state => {
  const f = fixture();
  const held = createUpdateHost({ installed: installed(), record: f.record, schedule: f.schedule, cancelScheduled: f.cancelScheduled, platform: 'darwin', architecture: 'arm64', recovery: { state, message: 'held' }, adapters: { storage: f.storage, discover: f.discover, clock: f.clock } });
  hosts.push(held);
  for (const [route, params] of [['check', {}], ['preferences', { automaticChecks: false, backgroundDownload: false }]] as const) expect(await held.call(route, params)).toMatchObject({ ok: false, code: 'recovery-required', status: { phase: 'held' } });
  expect(f.discover).not.toHaveBeenCalled(); expect(f.storage.write).not.toHaveBeenCalled();
});
it('holds ambiguous scheduling failures instead of blindly scheduling again', async () => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  f.schedule.mockRejectedValueOnce(Error('unknown durable result'));
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'recovery-required', status: { phase: 'held' } });
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'recovery-required' });
  expect(f.schedule).toHaveBeenCalledOnce();
});
it.each(['schedule', 'cancelScheduled'] as const)('stays held when %s ends uncertain after its deadline passed', async route => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  if (route === 'cancelScheduled') await f.host.call('schedule', { candidateId: f.selected.candidateId });
  let lose!: () => void;
  const uncertain = new Promise<void>((_resolve, reject) => { lose = () => reject(Error('unknown durable result')); });
  f[route].mockImplementationOnce(() => uncertain);
  const pending = f.host.call(route, route === 'schedule' ? { candidateId: f.selected.candidateId } : {});
  await vi.waitFor(() => expect(f[route]).toHaveBeenCalledOnce());
  for (const timer of [...f.timers.values()].filter(timer => timer.milliseconds === 60000)) timer.callback();
  lose();
  expect(await pending).toMatchObject({ ok: false, code: 'recovery-required', status: { phase: 'held', error: { code: 'recovery-required' } } });
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'recovery-required' });
  expect(f[route]).toHaveBeenCalledOnce();
});
it('keeps a scheduled installation and its cancellation when a setting cannot be saved', async () => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  await f.host.call('schedule', { candidateId: f.selected.candidateId });
  for (const failure of [{ code: 'ENOSPC' }, { code: 'EIO', unknownEffect: true }]) {
    f.storage.write.mockRejectedValueOnce(Object.assign(Error('not saved'), failure));
    expect(await f.host.call('preferences', { automaticChecks: false, backgroundDownload: false })).toMatchObject({ ok: false, status: { phase: 'scheduled', preferences: { automaticChecks: true } } });
  }
  expect(await f.host.call('cancelScheduled', {})).toMatchObject({ ok: true, status: { phase: 'ready' } });
});
it('keeps a running download and its progress when a setting cannot be saved', async () => {
  const f = fixture();
  await f.host.call('check', {});
  let finish!: () => void;
  const waiting = new Promise<void>(resolve => { finish = resolve; });
  const prepare = f.storage.prepare.getMockImplementation()!;
  f.storage.prepare.mockImplementationOnce(async (value, signal, progress, verifying) => { progress(1); await waiting; return prepare(value, signal, progress, verifying); });
  const download = f.host.call('download', { candidateId: f.selected.candidateId });
  await vi.waitFor(() => expect(f.host.status().progress).toMatchObject({ received: 1 }));
  f.storage.write.mockRejectedValueOnce(Object.assign(Error('full'), { code: 'ENOSPC' }));
  const failed = await f.host.call('preferences', { automaticChecks: false, backgroundDownload: false });
  finish();
  expect(failed).toMatchObject({ ok: false, code: 'space', status: { phase: 'downloading', progress: { received: 1 } } });
  expect(await download).toMatchObject({ ok: true, status: { phase: 'ready' } });
});
it('keeps a verified download installable after a later check cannot reach the service', async () => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  f.discover.mockRejectedValueOnce(new UpdateFailure('network'));
  expect(await f.host.call('check', {})).toMatchObject({ ok: false, code: 'network', status: { phase: 'ready', error: { code: 'network' } } });
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: true, status: { phase: 'scheduled', error: null } });
});
it('offers the download again after a prepared copy no longer passes validation', async () => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  f.storage.validatePrepared.mockRejectedValueOnce(Object.assign(Error('missing'), { code: 'ENOENT' }));
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'integrity', status: { phase: 'available' } });
  expect(f.storage.discard).toHaveBeenCalledOnce(); expect(f.schedule).not.toHaveBeenCalled();
  expect(await f.host.call('download', { candidateId: f.selected.candidateId })).toMatchObject({ ok: true, status: { phase: 'ready' } });
  expect(f.storage.prepare).toHaveBeenCalledTimes(2);
});
it('starts normally when a signed build was installed over a saved unsigned update', async () => {
  const f = fixture();
  await f.host.call('check', {});
  const signed = { ...installed(), buildSequence: 3, signingPolicy: { schemaVersion: 1, mode: 'developer-id', teamId: '2CUPSQS986', identifier: 'org.jones-systems.hq.local', hardenedRuntime: true, secureTimestamp: true, notarized: true, stapled: true } } as const;
  const upgraded = createUpdateHost({ installed: signed, record: { ...f.record, installed: signed }, schedule: f.schedule, cancelScheduled: f.cancelScheduled, platform: 'darwin', architecture: 'arm64', adapters: { storage: f.storage, discover: f.discover, clock: f.clock } });
  hosts.push(upgraded);
  expect(await upgraded.call('status', {})).toMatchObject({ ok: true, status: { phase: 'idle', candidate: null, error: null } });
});
it('lets a signed build check and change settings over a newer saved unsigned update, and never installs that one', async () => {
  const f = fixture();
  const newer = candidate(manifest({ buildSequence: 3, runId: '3', sourceSha: '1'.repeat(40) }));
  f.discover.mockResolvedValueOnce(newer);
  await f.host.call('check', {}); await f.host.call('download', { candidateId: newer.candidateId });
  const signed = { ...installed(), buildSequence: 2, signingPolicy: { schemaVersion: 1, mode: 'developer-id', teamId: '2CUPSQS986', identifier: 'org.jones-systems.hq.local', hardenedRuntime: true, secureTimestamp: true, notarized: true, stapled: true } } as const;
  const over = () => {
    const host = createUpdateHost({ installed: signed, record: { ...f.record, installed: signed }, schedule: f.schedule, cancelScheduled: f.cancelScheduled, platform: 'darwin', architecture: 'arm64', adapters: { storage: f.storage, discover: f.discover, clock: f.clock } });
    hosts.push(host); return host;
  };
  const upgraded = over();
  expect(await upgraded.call('status', {})).toMatchObject({ ok: true, status: { phase: 'idle', candidate: null, error: null } });
  expect(await upgraded.call('schedule', { candidateId: newer.candidateId })).toMatchObject({ ok: false, code: 'stale-candidate' });
  expect(await upgraded.call('preferences', { automaticChecks: false, backgroundDownload: false })).toMatchObject({ ok: true });
  f.discover.mockRejectedValueOnce(new UpdateFailure('incompatible'));
  expect(await upgraded.call('check', {})).toMatchObject({ ok: false, code: 'incompatible' });
  expect(f.schedule).not.toHaveBeenCalled();
});
it('sets aside an incompatible update that was saved as scheduled, because its acceptance ended with that session', async () => {
  const f = fixture();
  const newer = candidate(manifest({ buildSequence: 3, runId: '3', sourceSha: '1'.repeat(40) }));
  f.discover.mockResolvedValueOnce(newer);
  await f.host.call('check', {}); await f.host.call('download', { candidateId: newer.candidateId }); await f.host.call('schedule', { candidateId: newer.candidateId });
  const signed = { ...installed(), buildSequence: 2, signingPolicy: { schemaVersion: 1, mode: 'developer-id', teamId: '2CUPSQS986', identifier: 'org.jones-systems.hq.local', hardenedRuntime: true, secureTimestamp: true, notarized: true, stapled: true } } as const;
  const upgraded = createUpdateHost({ installed: signed, record: { ...f.record, installed: signed }, schedule: f.schedule, cancelScheduled: f.cancelScheduled, platform: 'darwin', architecture: 'arm64', adapters: { storage: f.storage, discover: f.discover, clock: f.clock } });
  hosts.push(upgraded);
  expect(await upgraded.call('status', {})).toMatchObject({ ok: true, status: { phase: 'idle', candidate: null, error: null } });
  f.discover.mockRejectedValueOnce(new UpdateFailure('incompatible'));
  expect(await upgraded.call('check', {})).toMatchObject({ ok: false, code: 'incompatible' });
  expect(f.schedule).toHaveBeenCalledOnce();
});
it.each([['check', false], ['schedule', false], ['check', true], ['schedule', true]] as const)('stores a setting as it was reported when a %s is saved right after it (setting saved: %s)', async (route, works) => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  let answer!: () => void;
  f.storage.write.mockImplementationOnce(() => new Promise<void>((resolve, reject) => { answer = () => works ? resolve() : reject(Object.assign(Error('full'), { code: 'ENOSPC' })); }));
  const setting = f.host.call('preferences', { automaticChecks: false, backgroundDownload: true });
  await vi.waitFor(() => expect(answer).toBeDefined());
  const saved = f.host.call(route, route === 'schedule' ? { candidateId: f.selected.candidateId } : {});
  await new Promise(resolve => setTimeout(resolve));
  answer();
  expect(await setting).toMatchObject({ ok: works });
  expect(await saved).toMatchObject({ ok: true });
  const next = f.make();
  await next.call('status', {});
  expect(next.status().preferences).toEqual({ automaticChecks: !works, backgroundDownload: works });
});
it.each(['schedule', 'cancelScheduled'] as const)('stays held when a setting fails to save after %s ended uncertain', async route => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  if (route === 'cancelScheduled') await f.host.call('schedule', { candidateId: f.selected.candidateId });
  let full!: () => void;
  f.storage.write.mockImplementationOnce(() => new Promise<void>((_resolve, reject) => { full = () => reject(Object.assign(Error('full'), { code: 'ENOSPC' })); }));
  const setting = f.host.call('preferences', { automaticChecks: false, backgroundDownload: false });
  await vi.waitFor(() => expect(full).toBeDefined());
  f[route].mockRejectedValueOnce(Error('unknown durable result'));
  expect(await f.host.call(route, route === 'schedule' ? { candidateId: f.selected.candidateId } : {})).toMatchObject({ ok: false, code: 'recovery-required' });
  full();
  expect(await setting).toMatchObject({ ok: false, code: 'space', status: { phase: 'held', error: { code: 'recovery-required' }, preferences: { automaticChecks: true } } });
  const next = candidate(manifest({ buildSequence: 3, runId: '3', sourceSha: '1'.repeat(40) }));
  f.discover.mockResolvedValue(next);
  for (const [again, params] of [['schedule', { candidateId: f.selected.candidateId }], ['cancelScheduled', {}], ['check', {}]] as const) expect(await f.host.call(again, params)).toMatchObject({ ok: false, code: 'recovery-required', status: { phase: 'held' } });
  expect(f[route]).toHaveBeenCalledOnce();
  expect(f.storage.discard).not.toHaveBeenCalled();
});
it('keeps the download for another try when its check does not finish in time', async () => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  f.storage.validatePrepared.mockImplementationOnce((async (_prepared: unknown, _candidate: unknown, signal: AbortSignal) => {
    await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(new UpdateFailure('cancelled')), { once: true }));
  }) as () => Promise<void>);
  const pending = f.host.call('schedule', { candidateId: f.selected.candidateId });
  await vi.waitFor(() => expect(f.storage.validatePrepared).toHaveBeenCalledOnce());
  for (const timer of [...f.timers.values()].filter(timer => timer.milliseconds === 60000)) timer.callback();
  expect(await pending).toMatchObject({ ok: false, code: 'unverified', status: { phase: 'ready' } });
  expect(f.storage.discard).not.toHaveBeenCalled(); expect(f.schedule).not.toHaveBeenCalled();
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: true, status: { phase: 'scheduled' } });
});
it('says what became of the download when an action on it fails', async () => {
  const f = fixture();
  const words = async (route: string, failure: object) => {
    const target = { check: f.discover, download: f.storage.prepare, schedule: f.storage.validatePrepared }[route]!;
    target.mockRejectedValueOnce(Object.assign(Error('failed'), failure));
    return (await f.host.call(route, route === 'check' ? {} : { candidateId: f.selected.candidateId })).status.error!.message;
  };
  const unchecked = { code: 'EAGAIN', syscall: 'spawn /usr/bin/codesign' };
  expect(await words('check', unchecked)).toBe('HQ could not check the update just now. Try again.');
  expect(await words('check', { code: 'integrity' })).toBe('The details of the latest update did not pass validation. Try again later.');
  await f.host.call('check', {});
  // A new download that could not be checked is removed; a copy that was already here stays.
  expect(await words('download', unchecked)).toBe('HQ could not check the download, so it was not kept. Download it again.');
  expect(await words('download', { ...unchecked, downloadKept: true })).toBe('HQ could not check the update just now. Your download was kept. Try again.');
  expect(await words('download', { code: 'integrity' })).toBe('The downloaded update did not pass validation. Download it again.');
  await f.host.call('download', { candidateId: f.selected.candidateId });
  for (const route of ['schedule', 'check']) expect(await words(route, unchecked)).toBe('HQ could not check the update just now. Your download was kept. Try again.');
  expect(await words('schedule', { code: 'integrity' })).toBe('The downloaded update did not pass validation. Download it again.');
});
it.each([
  ['has no free process', { code: 'EAGAIN', syscall: 'spawn /usr/bin/codesign' }],
  ['is missing', { code: 'ENOENT', syscall: 'spawn /usr/bin/codesign' }],
  ['takes too long', { code: null, killed: true, signal: 'SIGTERM' }],
  ['needs a developer tool this Mac lacks', { code: 'unverified' }],
])('keeps the download for another try when its check %s', async (_name, failure) => {
  const f = fixture();
  await f.host.call('check', {}); await f.host.call('download', { candidateId: f.selected.candidateId });
  f.storage.validatePrepared.mockRejectedValueOnce(Object.assign(Error('not checked'), failure));
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'unverified', status: { phase: 'ready' } });
  // The last check, just before the installation is accepted, may fail to run too.
  f.schedule.mockRejectedValueOnce(Object.assign(Error('not checked'), failure, { nothingScheduled: true }));
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: false, code: 'unverified', status: { phase: 'ready' } });
  expect(f.storage.discard).not.toHaveBeenCalled();
  expect(await f.host.call('schedule', { candidateId: f.selected.candidateId })).toMatchObject({ ok: true, status: { phase: 'scheduled', error: null } });
});
