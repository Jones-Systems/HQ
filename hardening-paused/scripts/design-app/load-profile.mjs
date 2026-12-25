import { open, tempDir, remove, build, versions, load, ProjectContentRepository, createProjectsStorage } from './bench-lib.mjs';
const RELEASES = Number(process.argv[2] ?? 5), SCREENS = 300;
const { parseProjectContent } = await load('modules/design/projects/src/content.ts');
const { brandWireDocument } = await load('modules/design/app/compose/bridge-documents.ts');
const { canonicalize } = await load('modules/design/app/compose/canonical.ts');
const { createProjectVersionsProvider } = await load('modules/design/app/compose/project-versions.ts');
const med = async (n, run) => { const xs = []; for (let i = 0; i < n; i++) { const t = performance.now(); await run(); xs.push(performance.now() - t); } return xs.sort((a, b) => a - b)[n >> 1].toFixed(1) + ' ms'; };
const dir = await tempDir();
try {
  const w = await open(dir);
  const project = await versions.registerProject(w.records, 'project-checkout', 'Checkout');
  for (let r = 1; r <= RELEASES; r++) { const { collection, source } = build(SCREENS, r); await versions.syncScreens(w.records, w.events, source, collection, project); }
  const repo = new ProjectContentRepository(createProjectsStorage(w.records), { now: () => new Date().toISOString() });
  const key = 'design/projects/' + (await load('modules/design/projects/src/repository.ts')).contentKey(project.id);
  const wire = (await w.host.call('doc.get', { key })).value;
  console.log(SCREENS * RELEASES, 'versions,', Buffer.byteLength(JSON.stringify(wire.value)), 'bytes');
  console.log('whole load           ', await med(15, () => repo.load(project.id)));
  console.log('  host doc.get       ', await med(15, () => w.host.call('doc.get', { key })));
  console.log('  bridge check       ', await med(15, () => brandWireDocument(structuredClone(wire), { namespace: 'workspace', key })), '(clone', await med(15, () => structuredClone(wire)), ', canonicalize', await med(15, () => canonicalize(wire.value)) + ')');
  console.log('  parseProjectContent', await med(15, () => parseProjectContent(wire.value)));
  const provider = createProjectVersionsProvider({ repository: repo, storageTag: { status: 'workspace', text: 'x' } });
  await provider.refresh(project.id);
  const all = provider.list(project.id);
  console.log('canvas provider list ', await med(15, () => provider.list(project.id)));
  const heads = all.slice(-SCREENS);
  console.log(`canvas describe x${heads.length}`, await med(15, () => heads.map(item => provider.describe(item.ref))));
  console.log('doc.list all projects', await med(15, () => w.records.listDocuments('design/projects/')));
  await w.host.close();
  const before = performance.now(); const again = await open(dir); await again.host.ready(); console.log('reopen store', (performance.now() - before).toFixed(0), 'ms');
  await again.host.close();
} finally { await remove(dir); }
