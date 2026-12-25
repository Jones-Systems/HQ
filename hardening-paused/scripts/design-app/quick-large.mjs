// Opening a listed project from Quick Open when it holds more than 2,048 versions.
const R = '/home/user/hq-wt/design-app/'; const load = p => import(R + p);
const { createBridgeWorkspaceDocuments } = await load('modules/design/app/compose/bridge-documents.ts');
const { createMemoryTransport } = await load('modules/design/app/compose/sample/memory-transport.ts');
const { createDesignReferenceReads } = await load('modules/design/app/compose/reference-reads.ts');
const { createDesignQuickOpen } = await load('modules/design/app/compose/quick-open.ts');
const { createDesignWorkspace } = await load('modules/design/app/compose/workspace.ts');
const { createSampleDiscovery } = await load('modules/design/app/compose/bridged-discovery.ts');
const { registerProject } = await load('modules/design/app/compose/screen-versions.ts');
const { addVersion, addView, createProjectContent } = await load('modules/design/projects/src/content.ts');
const { contentKey } = await load('modules/design/projects/src/repository.ts');
const { PROJECTS_KEY_ROOT, toJson } = await load('modules/design/app/storage/index.ts');
const now = '2026-01-01T00:00:00.000Z', signal = new AbortController().signal;
for (const count of [2048, 2049]) {
  const documents = createBridgeWorkspaceDocuments(createMemoryTransport().transport);
  await registerProject(documents, 'alpha', 'Storefront');
  let one = addView(createProjectContent('alpha', now), { id: 'home', title: 'Checkout', kind: 'screen' }, now);
  one = addVersion(one, { id: 'v1', viewId: 'home', label: 'Release 1', capture: { route: '/', viewport: { w: 320, h: 600, dpr: 1 } }, origin: 'imported' }, now);
  const versions = Array.from({ length: count }, (_, i) => ({ ...one.versions[0], id: `v${i + 1}`, ordinal: i + 1, label: `Release ${i + 1}`, parentId: undefined }));
  const value = JSON.parse(JSON.stringify({ ...one, versions }));
  await documents.putDocument(PROJECTS_KEY_ROOT + contentKey('alpha'), toJson(value));
  const workspace = createDesignWorkspace(documents, {}, { createDiscovery: () => createSampleDiscovery() });
  const source = createDesignQuickOpen(documents, workspace, { mode: () => 'durable', subscribe: () => () => {} }, createDesignReferenceReads);
  const listed = await source.list('Storefront', signal);
  let result; try { await source.open({ id: 'hq-local', name: 'Local' }, listed.items[0], signal); result = 'opened ' + workspace.activeProject.current()?.id; } catch (e) { result = 'FAILS: ' + e.message; }
  console.log(`${count} versions (${JSON.stringify(value).length} bytes): listed ${listed.items.length}, partial ${listed.partial}; open -> ${result}; Projects itself: ${(await workspace.contentFor({ id: 'alpha', name: 'x' }, { revision: 0 })).content.versions.length} versions`);
}
