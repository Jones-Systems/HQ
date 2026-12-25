import { afterEach, expect, it, vi } from 'vitest';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const fake = vi.hoisted(() => ({ dead: false, calls: [] as string[] }));
vi.mock('./wire', () => ({ createMcpClient: ({ base }: { base: string }) => ({
  async call(tool: string) {
    fake.calls.push(`${new URL(base).hostname} ${tool}`);
    if (fake.dead && base.includes('dead')) return new Promise(() => {});
    if (tool === 't3_environment_read') return { environmentId: new URL(base).hostname, serverVersion: 'old' };
    if (tool === 't3_project_list') return { projects: [{ id: 'project', title: 'Project', createdAt: '2026-01-01T00:00:00Z', deletedAt: null }], nextCursor: null };
    throw Error('unexpected');
  },
  async inspect() { return { descriptor: { environmentId: new URL(base).hostname, serverVersion: 'old' }, tools: { tools: [] } }; },
}) }));
vi.mock('./oauth', () => ({ authorizeJones: async (base: string) => ({ base, accessToken: 'synthetic-only', expiresAt: Date.now() + 600_000, sessionLabel: 'synthetic-session' }) }));
vi.mock('electron', () => ({ app: { isPackaged: false }, safeStorage: { isEncryptionAvailable: () => true, getSelectedStorageBackend: () => 'gnome_libsecret', encryptString: (value: string) => Buffer.from(value), decryptString: (value: Buffer) => value.toString() }, shell: { openExternal: vi.fn() } }));
import { createJonesHost } from './host';
import type { JonesSelection, JonesStatus } from '@hq/contracts/jones-code';

const roots: string[] = [];
afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

it('finds a destination without asking other environments', async () => {
  const userData = await mkdtemp(join(tmpdir(), 'hq-jones-locator-')); roots.push(userData);
  const host = createJonesHost(userData);
  await host.call('jonesCode.configure', { baseUrl: 'https://dead.example/', label: 'Dead' });
  await host.call('jonesCode.authorize', {});
  await host.call('jonesCode.configure', { baseUrl: 'https://live.example/', label: 'Live' });
  await host.call('jonesCode.authorize', {});
  const choices = await host.call('jonesCode.projects', {}) as { ok: true; value: JonesSelection[] };
  const bound = await host.call('jonesCode.bind', { token: choices.value[0]!.token, mode: 'new-thread', label: 'Destination' }) as { ok: true; value: JonesStatus };
  const { locator } = bound.value.destinations[0]!.endpoint;

  const restarted = createJonesHost(userData);
  fake.dead = true; fake.calls.length = 0;
  const lookup = restarted.call('jonesCode.lookup', { locator, idempotencyKey: 'attempt' });
  const answer = await Promise.race([lookup, new Promise(resolve => setTimeout(() => resolve('still waiting'), 1_500))]);
  expect(fake.calls.filter(call => call.startsWith('dead'))).toEqual([]);
  expect(answer).not.toBe('still waiting');
});
