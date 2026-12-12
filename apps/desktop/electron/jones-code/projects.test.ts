import { expect, it, vi } from 'vitest';
import { readProjectInventory } from './projects';
import { environmentIdentity } from './identity';

const environment = { environmentId: 'fixture-environment', serverVersion: 'fixture-release' };
const createdAt = '2026-01-01T00:00:00.000Z';
const project = (index: number) => ({
  id: 'project-' + index, title: 'Example ' + index, workspaceRoot: '/synthetic/' + index, scripts: [],
  createdAt, updatedAt: createdAt, deletedAt: null, defaultModelSelection: null,
});
const first = { projects: Array.from({ length: 100 }, (_, i) => project(i)), nextCursor: 100 };
const last = { projects: [project(100)], nextCursor: null };

function fixture(pages: unknown[], environments = [environment]) {
  let page = 0, observation = 0;
  const call = vi.fn(async (tool: string, _args: Record<string, unknown>, signal?: AbortSignal) => {
    signal?.throwIfAborted();
    if (tool === 't3_environment_read') return environments[observation++] ?? environment;
    if (tool !== 't3_project_list' || page >= pages.length) throw Error('Unexpected read');
    return pages[page++];
  });
  const run = () => readProjectInventory({ client: { call }, current: () => true, checkIdentity: vi.fn() });
  return { run, calls: call.mock.calls };
}

it('reads all 101 projects with omitted repository identity using exact offsets on one bounded read', async () => {
  const { run, calls } = fixture([first, last]);
  expect(await run()).toEqual({ identity: environmentIdentity(environment), listing: { projects: [...first.projects, ...last.projects], nextCursor: null } });
  expect(calls.map(([tool, args]) => [tool, args])).toEqual([
    ['t3_environment_read', {}], ['t3_project_list', { limit: 100 }], ['t3_environment_read', {}],
    ['t3_project_list', { limit: 100, cursor: 100 }], ['t3_environment_read', {}],
  ]);
  expect(calls[0]![2]).toBeInstanceOf(AbortSignal);
  expect(calls.every(([, , signal]) => signal === calls[0]![2])).toBe(true);
});

it('counts archived and removed rows in the offset without offering them as projects', async () => {
  const page = { projects: [{ ...project(0), archivedAt: createdAt }, { ...project(1), deletedAt: createdAt },
    { ...project(2), removedAt: createdAt }, ...first.projects.slice(3)], nextCursor: 100 };
  const { run, calls } = fixture([page, last]);
  expect((await run()).listing.projects).toEqual([...first.projects.slice(3), ...last.projects]);
  expect(calls[3]![1]).toEqual({ cursor: 100, limit: 100 });
});

it('rejects missing, repeated, regressing, jumping or malformed cursors and empty continuations without retrying', async () => {
  for (const page of [
    { projects: last.projects }, { projects: [], nextCursor: null }, { projects: [], nextCursor: 100 },
    ...[0, 99, 100, 102, -1, 100.5, '101', Number.MAX_SAFE_INTEGER + 1].map(nextCursor => ({ ...last, nextCursor })),
  ]) {
    const { run, calls } = fixture([first, page]);
    await expect(run()).rejects.toThrow('Invalid project page');
    expect(calls.filter(([tool]) => tool === 't3_project_list')).toHaveLength(2);
  }
});

it('rejects an oversized page and stops at the catalog limit without returning a partial listing', async () => {
  await expect(fixture([{ projects: [...first.projects, ...last.projects], nextCursor: null }]).run()).rejects.toThrow('Invalid project page');
  const pages = Array.from({ length: 10 }, (_, n) => ({
    projects: first.projects.map((_, i) => project(n * 100 + i)), nextCursor: (n + 1) * 100,
  }));
  const { run, calls } = fixture(pages);
  await expect(run()).rejects.toThrow('page limit');
  expect(calls.filter(([tool]) => tool === 't3_project_list')).toHaveLength(10);
});

it('rejects a collision across pages even with a different creation time or an archived row', async () => {
  for (const duplicate of [project(0), { ...project(0), createdAt: '2026-01-02T00:00:00Z' }, { ...project(0), archivedAt: createdAt }]) {
    await expect(fixture([first, { projects: [duplicate], nextCursor: null }]).run()).rejects.toThrow('Invalid project identity');
  }
});

it('rejects mixed environment, non-live and incomplete identities without exposing a prefix', async () => {
  const live = { source: 'live', authoritativeEnvironmentId: environment.environmentId, syncState: 'fresh' };
  for (const fields of [
    { environmentId: 'other' }, { historyProvenance: { ...live, authoritativeEnvironmentId: 'other' } },
    { historyProvenance: { ...live, source: 'mirror' } }, { historyProvenance: { ...live, syncState: 'stale' } }, { isError: true },
  ]) {
    await expect(fixture([first, { ...last, ...fields }]).run()).rejects.toThrow('Invalid project page');
    await expect(fixture([first, { projects: [{ ...project(100), ...fields }], nextCursor: null }]).run()).rejects.toThrow('Invalid project identity');
  }
  for (const fields of [{ id: undefined }, { createdAt: undefined }, { title: '' }]) {
    await expect(fixture([first, { projects: [{ ...project(100), ...fields }], nextCursor: null }]).run()).rejects.toThrow('Invalid project');
  }
  for (const changed of [{ ...environment, environmentId: 'other' }, { ...environment, serverVersion: 'another-release' }]) {
    await expect(fixture([first, last], [environment, environment, changed]).run()).rejects.toThrow('Environment changed');
  }
});
