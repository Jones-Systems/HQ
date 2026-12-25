import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostId, rootId, isoTime } from '../../src/contract.ts';
import { mapJonesProjects, type RegistryContext } from '../../src/adapters/jones-projects.ts';

const context: RegistryContext = { hostId: hostId('synthetic-host'), rootId: rootId('synthetic-root'),
  generation: 4, observedAt: isoTime('2026-10-20T00:00:00Z'), hostFingerprint: 'synthetic-fingerprint' };
const project = (id: string, remoteUrl: string | null) => ({ id, title: `Project ${id}`, workspaceRoot: `/synthetic/${id}`, scripts: [],
  repositoryIdentity: remoteUrl === null ? null : { canonicalKey: `synthetic-${id}`, locator: { source: 'git-remote', remoteName: 'origin', remoteUrl } } });

test('an ssh:// Git remote names its repository', async () => {
  const snapshot = await mapJonesProjects({ projects: [project('one', 'ssh://git@example.test/team/app.git')], nextCursor: null }, context, { complete: true });
  assert.deepEqual(snapshot.entries[0]!.repoIdentity, { localOnly: false, normalizedRemote: 'example.test/team/app' });
});

test('a project with a local folder as its Git remote does not hide the other projects', async () => {
  const snapshot = await mapJonesProjects({ projects: [project('one', null), project('two', '/srv/git/app.git')], nextCursor: null }, context, { complete: true });
  assert.ok(snapshot.entries.some((entry) => entry.relativePath === 'one'));
});

test('a space at the end of one project title does not hide the other projects', async () => {
  const snapshot = await mapJonesProjects({ projects: [project('one', null), { ...project('two', null), title: 'Project two ' }], nextCursor: null }, context, { complete: true });
  assert.ok(snapshot.entries.some((entry) => entry.relativePath === 'one'));
});
