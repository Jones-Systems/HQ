// End to end through the desktop source host with the real mapper. Scratch only: run from apps/desktop with vitest --dir.
import { expect, it } from 'vitest';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSourceHost } from '/home/user/hq-wt/design-library/apps/desktop/electron/sources/host';
import { mapJonesProjects } from '/home/user/hq-wt/design-library/modules/design/discovery/src/adapters/jones-projects.ts';
for (const remote of ['title-space', 'git@example.test:team/app.git', 'ssh://git@example.test/team/app.git']) it(remote, async () => {
  const userData = await mkdtemp(join(await realpath(tmpdir()), 'hq-sources-'));
  try {
    const p = (id: string, remoteUrl: string) => ({ id, title: id, workspaceRoot: '/s/' + id, scripts: [], repositoryIdentity: { canonicalKey: id, locator: { source: 'git-remote', remoteName: 'origin', remoteUrl } } });
    const host = createSourceHost({ userData, catalog: { call: async () => ({ ok: true as const, value: [] }) },
      jones: { environment: async () => ({ hostId: 'jones-one', fingerprint: 'fp' }), projects: async () => ({ projects: [p('one', 'https://example.test/team/one.git'), remote === 'title-space' ? { ...p('two', 'https://example.test/team/two.git'), title: 'two ' } : p('two', remote)], nextCursor: null }) },
      mappers: async () => ({ jones: mapJonesProjects as never, gallery: mapJonesProjects as never }) });
    const status = await host.call('enrollJones', { label: 'Jones' }) as any;
    const list = await host.call('list', {}) as any;
    process.stderr.write('RESULT ' + [remote, status.value[0].state, status.value[0].detail, 'projects listed ' + list.value.length].join(' | ') + '\n');
  } finally { await rm(userData, { recursive: true, force: true }); }
});
