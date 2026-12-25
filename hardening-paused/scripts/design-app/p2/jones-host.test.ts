import { it } from 'vitest';
import { mkdtemp, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSourceHost } from '/home/user/hq-wt/design-app/apps/desktop/electron/sources/host';
import { mapJonesProjects } from '/home/user/hq-wt/design-app/modules/design/discovery/src/adapters/jones-projects.ts';
import { mapJonesProjects as fixA } from './fixed/adapters/jones-projects.ts';
import { mapJonesProjects as fixB } from './fixed2/adapters/jones-projects.ts';
const script = { id: 's', name: 's', command: 'x', icon: 'play', runOnWorktreeCreate: false, previewUrl: 'https://preview.example.test/' };
for (const [name, map] of [['now', mapJonesProjects], ['fix-lead', fixA], ['fix-password-only', fixB]] as const)
for (const remote of ['ssh://git@host.test/x', 'ssh://user:SECRET@host.test/x', 'ssh://SECRET@host.test/x', 'ssh://user%3ASECRET@host.test/x', 'https://SECRET@host.test/x', 'https://user:SECRET@host.test/x', '/srv/git/x.git']) it(name + remote, async () => {
  const userData = await mkdtemp(join(await realpath(tmpdir()), 'hq-sources-'));
  try {
    const p = (id: string, remoteUrl: string) => ({ id, title: id, workspaceRoot: '/s/' + id, scripts: [script], repositoryIdentity: { canonicalKey: id, locator: { source: 'git-remote', remoteName: 'origin', remoteUrl } } });
    const projects = [p('one', 'https://example.test/team/one.git')];
    const host = createSourceHost({ userData, catalog: { call: async () => ({ ok: true as const, value: [] }) },
      jones: { environment: async () => ({ hostId: 'jones:one', fingerprint: 'fp' }), projects: async () => ({ projects, nextCursor: null }) },
      mappers: async () => ({ jones: map as never, gallery: map as never }) });
    const first = await host.call('enrollJones', { label: 'Jones' }) as any;
    projects.push(p('two', remote));
    const second = await host.call('refresh', { sourceId: first.value[0].sourceId }) as any;
    const list = await host.call('list', {}) as any;
    const disk = await readFile(join(userData, 'sources', 'registry.json'), 'utf8');
    const two = JSON.parse(disk).sources[0].snapshot.entries.find((e: any) => e.relativePath === 'two');
    process.stderr.write('RESULT ' + [name, remote, second.value[0].state, second.value[0].detail ?? '-', list.value.map((i: any) => i.entry.relativePath + ':' + i.freshness).join(','), 'stored ' + (two ? JSON.stringify(two.repoIdentity) : 'nothing'), /SECRET/i.test(disk + JSON.stringify(list)) ? 'SECRET FOUND' : 'no secret on disk or in list'].join(' | ') + '\n');
  } finally { await rm(userData, { recursive: true, force: true }); }
});
