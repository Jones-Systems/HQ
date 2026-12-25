import { cp } from 'node:fs/promises';
import { tempDir, remove, png, build, versions, createDesignHost, openEmittedDesignStore, createBridgeWorkspaceDocuments, createProjectsStorage, ProjectContentRepository, load } from './bench-lib.mjs';
import { importer } from './import-lib.mjs';
const project = { id: 'project-checkout', name: 'Checkout' }, other = { id: 'project-other', name: 'Other' };
const size = c => Buffer.byteLength(JSON.stringify(c));
const attempt = async (label, run) => { try { const v = await run(); console.log('  ' + label + ':', v ?? 'ok'); } catch (e) { console.log('  ' + label + ': FAILS', e.name, '|', e.message, '|', e.description ?? ''); } };
const files = (batch, n) => Array.from({ length: n }, (_, i) => ({ name: `shot-${batch}-${i}.png`, bytes: png(24, 40, 100000 + batch * 1000 + i) }));
const dir = await tempDir(); const copy = await tempDir();
try {
  let f = await importer(dir, project);
  const registered = await versions.registerProject(f.records, project.id, project.name);
  await versions.registerProject(f.records, other.id, other.name);
  let last; for (let r = 1; r <= 11; r++) { last = build(300, r); try { await versions.syncScreens(f.records, f.events, last.source, last.collection, registered); } catch (e) { console.log(`release ${r}:`, e.message); } }
  let l = await f.repo.load(project.id); console.log('stuck project: versions', l.content.versions.length, 'bytes', size(l.content));
  const c = f.make; const ctl = [];
  for (let b = 1; b <= 2; b++) { const r = await f.run(files(b, 100)); console.log(`import ${b}:`, r.status, '|', r.outcome?.title, '|', r.outcome?.detail); }
  await cp(dir, copy, { recursive: true });
  const probe = async (g, tag) => {
    console.log(tag);
    await attempt('Projects content', async () => { const { content } = await g.workspace.contentFor(project); return `ok, ${content.versions.length} versions`; });
    await attempt('Canvas', async () => { const e = await g.workspace.canvasFor(project); return 'opens; problems shown: ' + JSON.stringify(e.sourceErrors); });
    await attempt('Annotations', async () => { await g.workspace.annotationSessionFor(project); });
    await attempt('Compare', async () => { const x = await g.workspace.compareFor(project); await x.refreshVersions(); });
    await attempt('Flows', async () => { await g.workspace.flowsFor(project); });
    await attempt('Sync of the folder', async () => { await versions.syncScreens(g.records, g.events, last.source, last.collection, registered); });
    await attempt('Another project', async () => { const { content } = await g.workspace.contentFor(other); return `ok, ${content.versions.length} versions`; });
  };
  await probe(f, 'AFTER IMPORT 2');
  const undo = async (g, which) => { const k = g.make(); await k.load?.(); const h = k.getState().history; await k.undo(h[which].importId); const s = k.getState(); return `${s.outcome?.title} | ${s.outcome?.detail}`; };
  { const k = f.make(); await k.load?.(); console.log('history entries', k.getState().history.map(h => h.label + (h.undone ? ' undone' : ''))); }
  await attempt('Undo newest import', () => undo(f, 0));
  await attempt('  then content', async () => { f.events.notify(project.id); const { content } = await f.workspace.contentFor(project); return content.versions.length; });
  await attempt('Undo older import', () => undo(f, 1));
  await attempt('  then content', async () => { f.events.notify(project.id); const { content } = await f.workspace.contentFor(project); return content.versions.length; });
  await attempt('Import one more picture', async () => { const r = await f.run(files(9, 1)); return r.status + ' | ' + r.outcome?.title + ' | ' + r.outcome?.detail; });
  await attempt('Create the project again', async () => { const p = await versions.registerProject(f.records, project.id, project.name); return JSON.stringify(p).slice(0, 100); });
  await attempt('Export preview', async () => { const r = await f.w.host.call('export.preview', { exportedAt: '2026-12-25T08:00:00.000Z' }); return JSON.stringify(r).slice(0, 200); });
  await f.w.host.close();
  f = await importer(dir, project); await probe(f, 'AFTER RESTART'); await f.w.host.close();
  // Which build would read it again?
  for (const name of ['base', 'readmore']) {
    const mod = await import(`./host-${name}.mjs`);
    const host = mod.createDesignHost(() => openEmittedDesignStore(copy, { imports: 'enabled' }));
    const transport = { call: async (r, p) => structuredClone(await host.call(r, structuredClone(p))) };
    const repo = new ProjectContentRepository(createProjectsStorage(createBridgeWorkspaceDocuments(transport)), { now: () => new Date().toISOString() });
    await attempt(`host-${name} on a copy of the store`, async () => { const x = await repo.load(project.id); return `${x.status}, ${x.content.versions.length} versions, ${size(x.content)} bytes, title of last: ${x.content.views.at(-1).title}`; });
    await attempt(`host-${name}: rename a view`, async () => { const { addView } = await load('modules/design/projects/src/content.ts'); const { viewId } = await load('modules/design/projects/src/ids.ts'); await repo.update(project.id, (k, now) => addView(k, { id: viewId('extra'), title: 'Extra', kind: 'screen' }, now)); });
    await host.close();
  }
} finally { await remove(dir); await remove(copy); }
