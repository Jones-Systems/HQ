import { beforeEach, expect, it, vi } from 'vitest';
import type { JonesParams, JonesValues } from '@hq/contracts/jones-code';

const fake = vi.hoisted(() => ({
  data: new Map<string, unknown>(), write: vi.fn(), call: vi.fn(), inspect: vi.fn(), openExternal: vi.fn(),
}));
vi.mock('electron', () => ({ app: { isPackaged: true }, safeStorage: {}, shell: { openExternal: fake.openExternal } }));
vi.mock('./storage', () => ({
  jsonStore: (directory: string, name: string) => ({
    read: async () => structuredClone(fake.data.get(directory + '/' + name) ?? null),
    write: async (value: unknown) => { fake.write(name); fake.data.set(directory + '/' + name, structuredClone(value)); },
  }),
}));
vi.mock('./oauth', () => ({
  authorizeJones: async (base: string) => ({ base, sessionLabel: 'fixture', expiresAt: Date.now() + 60000, accessToken: 'fixture-only' }),
}));
vi.mock('./wire', () => ({ createMcpClient: () => ({ call: fake.call, inspect: fake.inspect }) }));
import { createJonesHost } from './host';

const env = { environmentId: 'environment:one', label: 'Studio', serverVersion: 'fixture' };
const project = { id: 'project-in-main', title: 'Website', createdAt: '2026-01-01T00:00:00.000Z' };
const thread = { projectId: project.id, threadId: 'thread:one', title: 'Design review', createdAt: '2026-01-02T00:00:00.123Z',
  providerInstanceId: 'fixture', model: 'fixture', settled: false, link: 'https://never-open.example/' };
const binding = { projectId: project.id, threadId: thread.threadId, threadCreatedAt: thread.createdAt, updatedAt: '2026-01-03T00:00:00Z' };
const slot = { slot: 'primary', revision: 7, status: 'ready', binding, modelSummary: null, previousThreadId: 'never-select' };
const changed = '2026-01-04T00:00:00Z';
const unavailable = { ok: false, kind: 'unavailable' };
const tools = () => fake.call.mock.calls.map(([tool]) => tool);
beforeEach(() => { vi.clearAllMocks(); fake.data.clear(); });

async function fixture() {
  const state = {
    env: { ...env }, descriptor: { ...env }, project: { ...project }, thread: { ...thread },
    slot: { ...slot } as Record<string, unknown>, list: [thread] as unknown[], provenance: undefined as unknown,
    onThread: undefined as (() => void | Promise<void>) | undefined,
  };
  fake.inspect.mockImplementation(async () => ({ descriptor: state.descriptor, tools: { tools: [] } }));
  fake.call.mockImplementation(async (tool: string) => {
    switch (tool) {
      case 't3_environment_read': return { ...state.env };
      case 't3_dispatcher_get': return structuredClone(state.slot);
      case 't3_project_list': return { projects: [{ ...state.project, deletedAt: null }], nextCursor: null };
      case 't3_project_read': return { ...state.project, workspaceRoot: 'do-not-expose', scripts: ['do-not-run'] };
      case 't3_thread_list': return { projectId: project.id, threads: state.list };
      case 't3_thread_read':
        await state.onThread?.();
        return { thread: state.thread, historyProvenance: state.provenance, items: [{ text: 'Never expose this message' }] };
      default: throw Error('Unexpected tool');
    }
  });
  const host = createJonesHost('in-memory');
  async function ok<R extends keyof JonesParams>(route: R, params: JonesParams[R]): Promise<JonesValues[R]> {
    const result = await host.call(route, params);
    if (!result.ok) throw Error(`${route} failed: ${result.kind}`);
    return result.value as JonesValues[R];
  }
  const configured = await ok('jonesCode.configure', { baseUrl: 'https://one.example/', label: 'Saved profile' });
  await ok('jonesCode.authorize', {});
  fake.call.mockClear();
  fake.write.mockClear();
  return { host, ok, state, profile: configured.profiles![0]!.token };
}

it('keeps every enrolled project selectable across pages even when names collide and the thread pool is smaller', async () => {
  const { host, ok } = await fixture();
  const { hostId } = await host.environment();
  const projects = Array.from({ length: 513 }, (_, i) => ({
    ...project, id: 'project-' + i, deletedAt: null, workspaceRoot: '/synthetic/' + i, scripts: [],
  }));
  fake.call.mockImplementation(async (tool: string, args: Record<string, unknown>) => {
    if (tool === 't3_environment_read') return env;
    if (tool === 't3_project_list') {
      const cursor = Number(args.cursor ?? 0), end = cursor + Number(args.limit);
      return { projects: projects.slice(cursor, end), nextCursor: end < projects.length ? end : null };
    }
    if (tool === 't3_thread_list') return { projectId: args.projectId, threads: [] };
    throw Error('Unexpected tool');
  });
  expect(await host.projects(hostId)).toEqual({ projects, nextCursor: null });
  const choices = await ok('jonesCode.projects', {});
  expect(choices).toHaveLength(projects.length);
  expect(new Set(choices.map(choice => choice.token)).size).toBe(projects.length);
  expect(JSON.stringify(choices)).not.toMatch(/workspaceRoot|project-0|project-512/);
  for (const index of [0, 512]) {
    await ok('jonesCode.listThreads', { token: choices[index]!.token });
    expect(fake.call).toHaveBeenLastCalledWith('t3_thread_list', { projectId: projects[index]!.id, limit: 100, historySource: 'live' });
  }
});

it('drops the inventory when the profile switches away and back between pages', async () => {
  const { ok, host, profile } = await fixture();
  const { hostId } = await host.environment();
  fake.call.mockImplementation(async (tool: string) => {
    if (tool === 't3_environment_read') return env;
    if (tool !== 't3_project_list') throw Error('Unexpected tool');
    await ok('jonesCode.configure', { baseUrl: 'https://two.example/', label: 'Other' });
    await ok('jonesCode.selectProfile', { token: profile });
    return { projects: [project], nextCursor: 1 };
  });
  await expect(host.projects(hostId)).rejects.toThrow('Profile changed');
  expect(tools().filter(name => name === 't3_project_list')).toHaveLength(1);
});

it('refuses a second enrollment for the same host and refuses ambiguous persisted host mappings', async () => {
  const { host, ok } = await fixture();
  const { hostId } = await host.environment();
  await ok('jonesCode.configure', { baseUrl: 'https://alias.example/', label: 'Alias' });
  await ok('jonesCode.authorize', {});
  await expect(host.environment()).rejects.toThrow('Ambiguous environment');
  const stored = [...fake.data].find(([key]) => key.endsWith('/profiles.json'))![1] as { profiles: { hostId?: string }[] };
  expect(stored.profiles[1]!.hostId).toBeUndefined();
  stored.profiles[1]!.hostId = hostId;
  const restored = createJonesHost('in-memory');
  fake.call.mockClear();
  await expect(restored.projects(hostId)).rejects.toThrow('ambiguous');
  expect(fake.call).not.toHaveBeenCalled();
});

it('rejects a replacement environment after restart before either project reader requests a page', async () => {
  const { host, state } = await fixture();
  const { hostId } = await host.environment();
  const restored = createJonesHost('in-memory');
  state.env.environmentId = state.descriptor.environmentId = 'replacement';
  fake.call.mockClear();
  await expect(restored.projects(hostId)).rejects.toThrow('Enrolled identity changed');
  expect(await restored.call('jonesCode.projects', {})).toEqual(unavailable);
  expect(tools()).toEqual(['t3_environment_read', 't3_environment_read']);
});

it.each(['ready', 'routing'])('confirms a %s primary twice and returns only display data and an encoded link', async status => {
  const { ok, state } = await fixture();
  state.slot.status = status;
  const result = await ok('jonesCode.reviewTargets', {});
  const target = result.dispatcher!;
  expect(result).toEqual({
    environmentLabel: 'Studio', dispatcherStatus: status, projects: [], threads: [], unavailableCount: 0,
    dispatcher: { kind: 'dispatcher', title: thread.title, projectLabel: 'Website', environmentLabel: 'Studio',
      slotRevision: 7, slotStatus: status, threadCreatedAt: thread.createdAt,
      link: 't3-thread://v2/environment%3Aone/thread%3Aone', token: expect.any(String) },
  });
  expect(fake.call.mock.calls.map(([tool, args]) => [tool, args])).toEqual([
    ['t3_environment_read', {}], ['t3_dispatcher_get', {}], ['t3_project_read', { projectId: project.id }],
    ['t3_thread_read', { threadId: thread.threadId, view: 'messages', limit: 1, runLimit: 1, maxCharsPerItem: 256, historySource: 'live' }],
    ['t3_dispatcher_get', {}], ['t3_environment_read', {}],
  ]);
  fake.call.mockClear();
  expect(await ok('jonesCode.verifyReviewTarget', { token: target.token })).toEqual(target);
  expect(tools()).toEqual(['t3_environment_read', 't3_dispatcher_get', 't3_project_read', 't3_thread_read', 't3_dispatcher_get', 't3_environment_read']);
  expect(await ok('jonesCode.status', {})).toMatchObject({ destinations: [], descriptor: { modes: [], qualification: { level: 'unqualified' } } });
  expect(fake.write).not.toHaveBeenCalled();
  expect(fake.openExternal).not.toHaveBeenCalled();
});

it('opens only the exact freshly verified desktop target without a prompt or network redirect', async () => {
  const { host, ok } = await fixture();
  const { token } = (await ok('jonesCode.reviewTargets', {})).dispatcher!;
  expect(await host.call('jonesCode.openReviewTarget', { token, link: 'https://other.example/' })).toEqual({ ok: false, kind: 'invalid' });
  expect(await host.call('jonesCode.openReviewTarget', { token, prompt: 'private text' })).toEqual({ ok: false, kind: 'invalid' });
  expect(fake.openExternal).not.toHaveBeenCalled();
  expect(await ok('jonesCode.openReviewTarget', { token })).toEqual({ requested: true });
  expect(fake.openExternal.mock.calls).toEqual([['t3code://threads/environment%3Aone/thread%3Aone']]);
  expect(tools()).not.toContain('t3_thread_send');
});

it('does not open a replaced Dispatcher or fall back after an uncertain desktop response', async () => {
  const { host, ok, state } = await fixture();
  const { token } = (await ok('jonesCode.reviewTargets', {})).dispatcher!;
  state.slot.revision = 8;
  expect(await host.call('jonesCode.openReviewTarget', { token })).toEqual(unavailable);
  expect(fake.openExternal).not.toHaveBeenCalled();
  const next = (await ok('jonesCode.reviewTargets', {})).dispatcher!;
  fake.openExternal.mockRejectedValueOnce(Error('lost reply'));
  expect(await host.call('jonesCode.openReviewTarget', { token: next.token })).toEqual({ ok: false, kind: 'unknown' });
  expect(fake.openExternal).toHaveBeenCalledTimes(1);
  expect(tools()).not.toContain('t3_thread_send');
});

it.each([
  { status: 'unbound', binding: null }, { status: 'needs_reset' }, { status: 'unknown' }, { slot: 'secondary' },
  { revision: -1 }, { revision: 1.5 }, { issueReason: 'run_failed' }, { binding: null },
  { binding: { ...binding, threadCreatedAt: 'not-a-time' } }, { binding: { ...binding, updatedAt: '2026-02-30T00:00:00Z' } },
  { binding: { ...binding, threadId: '..' } },
])('offers no guessed, previous or unhealthy Dispatcher for %j', async change => {
  const { ok, state } = await fixture();
  Object.assign(state.slot, change);
  expect((await ok('jonesCode.reviewTargets', {})).dispatcher).toBeNull();
  expect(tools()).toEqual(['t3_environment_read', 't3_dispatcher_get', 't3_environment_read']);
});

it('withholds a Dispatcher that changes while reading and never trusts a stale slot token', async () => {
  const { ok, host, state } = await fixture();
  state.onThread = () => { state.slot.revision = 8; };
  expect((await ok('jonesCode.reviewTargets', {})).dispatcher).toBeNull();
  const { token } = (await ok('jonesCode.reviewTargets', {})).dispatcher!;
  state.onThread = () => { state.slot.binding = { ...binding, updatedAt: changed }; };
  expect(await host.call('jonesCode.verifyReviewTarget', { token })).toEqual(unavailable);
  state.slot.binding = binding;
  fake.call.mockClear();
  expect(await host.call('jonesCode.verifyReviewTarget', { token })).toEqual(unavailable);
  expect(fake.call).not.toHaveBeenCalled();
});

it.each([
  ['env', { environmentId: 'another' }], ['descriptor', { serverVersion: 'different' }],
  ['slot', { revision: 8 }], ['slot', { status: 'needs_reset' }], ['slot', { binding: { ...binding, threadId: 'replacement' } }],
  ['project', { id: 'other' }], ['project', { createdAt: changed }], ['project', { archivedAt: changed }],
  ['thread', { threadId: 'other' }], ['thread', { projectId: 'other' }], ['thread', { createdAt: changed }],
  ['thread', { createdAt: undefined }], ['thread', { settled: true }], ['thread', { title: 'Renamed' }],
] as const)('fails recheck when %s changes to %j', async (field, change) => {
  const { ok, host, state } = await fixture();
  const { token } = (await ok('jonesCode.reviewTargets', {})).dispatcher!;
  Object.assign(state[field], change);
  expect(await host.call('jonesCode.verifyReviewTarget', { token })).toEqual(unavailable);
  expect(fake.write).not.toHaveBeenCalled();
});

it('requires a new selection after the authenticated environment and its descriptor move to a new server version', async () => {
  const { ok, host, state } = await fixture();
  const { token } = (await ok('jonesCode.reviewTargets', {})).dispatcher!;
  state.env.serverVersion = state.descriptor.serverVersion = 'fixture-updated';
  fake.call.mockClear();
  expect(await host.call('jonesCode.verifyReviewTarget', { token })).toEqual(unavailable);
  expect(tools()).toEqual(['t3_environment_read']);
  expect((await ok('jonesCode.reviewTargets', {})).dispatcher?.token).toEqual(expect.any(String));
});

it('rejects mirror history, unsafe labels and a mid-read environment change', async () => {
  const { ok, host, state } = await fixture();
  state.provenance = { source: 'mirror', authoritativeEnvironmentId: env.environmentId };
  expect((await ok('jonesCode.reviewTargets', {})).dispatcher).toBeNull();
  state.provenance = undefined;
  state.thread.title = 'Review\u202espoofed';
  expect((await ok('jonesCode.reviewTargets', {})).dispatcher).toBeNull();
  state.thread.title = thread.title;
  state.onThread = () => { state.env.environmentId = 'moved'; };
  expect(await host.call('jonesCode.reviewTargets', {})).toEqual(unavailable);
});

it('checks the authorized environment even without saved destinations and never starts consent from review', async () => {
  const empty = createJonesHost('other');
  expect(await empty.call('jonesCode.reviewTargets', {})).toEqual(unavailable);
  await empty.call('jonesCode.configure', { baseUrl: 'https://other.example/', label: 'Other' });
  expect(await empty.call('jonesCode.reviewTargets', {})).toEqual(unavailable);
  expect(fake.call).not.toHaveBeenCalled();
  const { host, state } = await fixture();
  state.env.environmentId = state.descriptor.environmentId = 'replaced';
  expect(await host.call('jonesCode.reviewTargets', {})).toEqual(unavailable);
  expect(tools()).toEqual(['t3_environment_read']);
  expect(fake.openExternal).not.toHaveBeenCalled();
});

it('uses only exact saved thread bindings and preserves creation pins across restarts', async () => {
  const { ok, state } = await fixture();
  const [projectChoice] = await ok('jonesCode.projects', {});
  const [choice] = await ok('jonesCode.listThreads', { token: projectChoice!.token });
  await ok('jonesCode.bind', { token: choice!.token, label: 'Saved title', mode: 'existing-thread' });
  state.slot.status = 'needs_reset';
  const restored = createJonesHost('in-memory');
  fake.write.mockClear();
  expect(await restored.call('jonesCode.reviewTargets', {})).toMatchObject({ ok: true, value: {
    dispatcher: null, dispatcherStatus: 'needs_reset', unavailableCount: 0,
    threads: [{ kind: 'thread', title: thread.title, threadCreatedAt: thread.createdAt, slotRevision: null, slotStatus: null }],
  } });
  state.thread.createdAt = changed;
  expect(await restored.call('jonesCode.reviewTargets', {})).toMatchObject({ ok: true, value: { threads: [], unavailableCount: 1 } });
  state.env.environmentId = state.descriptor.environmentId = 'replaced';
  expect(await restored.call('jonesCode.reviewTargets', {})).toEqual(unavailable);
  expect(fake.write).not.toHaveBeenCalled();
});

it('pins a legacy saved thread on its first live review without rewriting it', async () => {
  const { ok, state } = await fixture();
  const [projectChoice] = await ok('jonesCode.projects', {});
  const [choice] = await ok('jonesCode.listThreads', { token: projectChoice!.token });
  await ok('jonesCode.bind', { token: choice!.token, label: 'Saved title', mode: 'existing-thread' });
  const saved = [...fake.data].find(([key]) => key.endsWith('/configuration.json'))![1] as { bindings: Record<string, unknown>[] };
  delete saved.bindings[0]!.threadCreatedAt;
  state.slot.status = 'unbound';
  const restored = createJonesHost('in-memory');
  fake.write.mockClear();
  const result = await restored.call('jonesCode.reviewTargets', {});
  if (!result.ok) throw Error('Legacy review unavailable');
  const [target] = (result.value as JonesValues['jonesCode.reviewTargets']).threads;
  expect(target!.threadCreatedAt).toBe(thread.createdAt);
  state.thread.createdAt = changed;
  expect(await restored.call('jonesCode.verifyReviewTarget', { token: target!.token })).toEqual(unavailable);
  expect(fake.write).not.toHaveBeenCalled();
});

it('allows a saved project to select an exact same-title thread without creating or binding anything', async () => {
  const { ok, host, state } = await fixture();
  const [selected] = await ok('jonesCode.projects', {});
  await ok('jonesCode.bind', { token: selected!.token, label: 'New thread', mode: 'new-thread' });
  state.slot = { ...slot, status: 'unbound', binding: null };
  fake.call.mockClear();
  fake.write.mockClear();
  const result = await ok('jonesCode.reviewTargets', {});
  expect(result.threads).toEqual([]);
  expect(result.projects).toEqual([{ token: expect.any(String), kind: 'project', label: project.title }]);
  const projectToken = result.projects[0]!.token;
  expect(await host.call('jonesCode.bind', { token: projectToken, label: 'No', mode: 'new-thread' })).toEqual(unavailable);
  state.thread.threadId = 'thread:two';
  state.list = [thread, state.thread, { ...thread, projectId: 'wrong' }, { ...thread, createdAt: undefined },
    { ...thread, title: 'Unsafe\u2066direction' }];
  const choices = await ok('jonesCode.listThreads', { token: projectToken });
  expect(choices.map(c => c.label)).toEqual([thread.title, thread.title]);
  const threadToken = choices[1]!.token;
  expect(await host.call('jonesCode.bind', { token: threadToken, label: 'No', mode: 'existing-thread' })).toEqual(unavailable);
  expect(await host.call('jonesCode.reviewTargets', { threadToken: projectToken })).toEqual(unavailable);
  const resolved = await ok('jonesCode.reviewTargets', { threadToken });
  const target = resolved.threads[0]!;
  expect(resolved.dispatcherStatus).toBe('not-requested');
  expect(target).toMatchObject({ kind: 'thread', link: 't3-thread://v2/environment%3Aone/thread%3Atwo' });
  expect(JSON.stringify(resolved)).not.toMatch(/project-in-main|do-not-|Never expose|https:|accessToken|locator/);
  expect(await ok('jonesCode.verifyReviewTarget', { token: target.token })).toEqual(target);
  state.thread.createdAt = changed;
  expect(await host.call('jonesCode.reviewTargets', { threadToken })).toEqual(unavailable);
  expect(await host.call('jonesCode.verifyReviewTarget', { token: target.token })).toEqual(unavailable);
  expect(tools().filter(name => name === 't3_dispatcher_get')).toHaveLength(1);
  expect(tools().every(name => ['t3_environment_read', 't3_dispatcher_get', 't3_project_read', 't3_thread_list', 't3_thread_read'].includes(name))).toBe(true);
  expect(fake.write).not.toHaveBeenCalled();
});

it('drops in-flight results and all prior choices when the active profile changes and changes back', async () => {
  const { ok, host, state, profile } = await fixture();
  const { token } = (await ok('jonesCode.reviewTargets', {})).dispatcher!;
  const [selection] = await ok('jonesCode.projects', {});
  state.onThread = async () => {
    await ok('jonesCode.configure', { baseUrl: 'https://two.example/', label: 'Other' });
    await ok('jonesCode.selectProfile', { token: profile });
  };
  expect(await host.call('jonesCode.reviewTargets', {})).toEqual(unavailable);
  fake.call.mockClear();
  expect(await host.call('jonesCode.verifyReviewTarget', { token })).toEqual(unavailable);
  expect(await host.call('jonesCode.listThreads', { token: selection!.token })).toEqual(unavailable);
  expect(fake.call).not.toHaveBeenCalled();
});

it('accepts only current server choices and invalidates review pins on reauthorization', async () => {
  const { ok, host } = await fixture();
  const [projectChoice] = await ok('jonesCode.projects', {});
  const [choice] = await ok('jonesCode.listThreads', { token: projectChoice!.token });
  const threadToken = choice!.token;
  const [target] = (await ok('jonesCode.reviewTargets', { threadToken })).threads;
  expect(target!.threadCreatedAt).toBe(thread.createdAt);
  expect(await host.call('jonesCode.verifyReviewTarget', { token: threadToken })).toEqual(unavailable);
  await ok('jonesCode.authorize', {});
  fake.call.mockClear();
  expect(await host.call('jonesCode.verifyReviewTarget', { token: target!.token })).toEqual(unavailable);
  expect(await host.call('jonesCode.reviewTargets', { threadToken })).toEqual(unavailable);
  expect(fake.call).not.toHaveBeenCalled();
});

it('rejects caller-supplied routes, IDs and forged choices before any MCP read', async () => {
  const { host } = await fixture();
  for (const params of [{ locator: 'destination' }, { threadId: thread.threadId }, { environmentId: env.environmentId }, { threadToken: 1 }]) {
    expect(await host.call('jonesCode.reviewTargets', params)).toEqual({ ok: false, kind: 'invalid' });
  }
  expect(await host.call('jonesCode.verifyReviewTarget', { token: 'x', link: 'https://never-open.example/' })).toEqual({ ok: false, kind: 'invalid' });
  expect(await host.call('jonesCode.verifyReviewTarget', { token: 'forged' })).toEqual(unavailable);
  expect(await host.call('jonesCode.reviewTargets', { threadToken: 'forged' })).toEqual(unavailable);
  expect(fake.call).not.toHaveBeenCalled();
  expect(fake.write).not.toHaveBeenCalled();
});
