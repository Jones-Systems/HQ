// A project near the cap, then an ordinary import through the real host.
import { tempDir, remove, png, build, versions } from './bench-lib.mjs'; import { importer } from './import-lib.mjs';
const project = { id: 'project-checkout', name: 'Checkout' };
const dir = await tempDir(); const size = l => l.status === 'ok' ? Buffer.byteLength(JSON.stringify(l.content)) : 0;
try {
  let f = await importer(dir, project);
  const registered = await versions.registerProject(f.records, project.id, project.name);
  for (let r = 1; r <= 10; r++) { const { collection, source } = build(300, r); await versions.syncScreens(f.records, f.events, source, collection, registered); }
  let l = await f.repo.load(project.id); console.log('before import: versions', l.content.versions.length, 'bytes', size(l));
  for (let batch = 1; batch <= 3; batch++) {
    const files = Array.from({ length: 100 }, (_, i) => ({ name: `shot-${batch}-${i}.png`, bytes: png(24, 40, 100000 + batch * 1000 + i) }));
    const r = await f.run(files); console.log(`import ${batch} of 100 images:`, r.status, r.message ?? '', JSON.stringify(r.outcome ?? null)?.slice(0, 300));
    try { l = await f.repo.load(project.id); console.log('  project loads:', l.status, l.content?.versions.length, size(l)); }
    catch (e) { console.log('  PROJECT DOES NOT LOAD:', e.name, e.message); break; }
  }
  await f.w.host.close();
  f = await importer(dir, project);
  try { l = await f.repo.load(project.id); console.log('after restart:', l.status, size(l)); } catch (e) { console.log('after restart: PROJECT DOES NOT LOAD:', e.name, e.message); }
  const c = f.make(); await c.load?.(); console.log('imports history', JSON.stringify(c.getState().history?.map(h => ({ ...h })).slice(0, 2)));
  await f.w.host.close();
} finally { await remove(dir); }
