import { afterEach, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const fake = vi.hoisted(() => ({ call: vi.fn(), inspect: vi.fn(), authorize: vi.fn() }));
vi.mock('./wire', () => ({ createMcpClient: () => fake }));
vi.mock('./oauth', () => ({ authorizeJones: fake.authorize }));
vi.mock('electron', () => ({ app: { isPackaged: false }, safeStorage: { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: (value: string) => Buffer.from(value), decryptString: (value: Buffer) => value.toString() }, shell: { openExternal: vi.fn() } }));
import { createJonesHost } from './host';

const roots: string[] = [];
afterEach(async () => { vi.resetAllMocks(); await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

it('keeps one sign-in pending while the browser is open and status is checked', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'hq-jones-authorizing-')); roots.push(userData);
  const finish: (() => void)[] = [];
  fake.authorize.mockImplementation((base: string) => new Promise(resolve => {
    finish.push(() => resolve({ base, accessToken: 'synthetic-only', expiresAt: Date.now() + 60_000, sessionLabel: `synthetic-${finish.length}` }));
  }));
  const host = createJonesHost(userData);
  await host.call('jonesCode.configure', { baseUrl: 'https://one.example/', label: 'First' });
  const first = host.call('jonesCode.authorize', {});
  await vi.waitFor(() => expect(finish).toHaveLength(1));

  // Settings offers Check status while the browser sign-in is open.
  const checked = await host.call('jonesCode.status', {});
  const second = host.call('jonesCode.authorize', {});
  await Promise.race([second, vi.waitFor(() => expect(finish).toHaveLength(2)).catch(() => {})]);
  const started = finish.length;
  finish.forEach(done => done());
  await Promise.all([first, second]);
  expect({ started, checked }).toMatchObject({ started: 1, checked: { ok: true, value: { state: 'authorizing' } } });
});
