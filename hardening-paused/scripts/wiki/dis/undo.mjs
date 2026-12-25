import { tempDir, remove, png, build, versions } from './bench-lib.mjs'; import { importer } from './import-lib.mjs';
const project = { id: 'project-checkout', name: 'Checkout' };
const files = (seed, name, n) => Array.from({ length: n }, (_, i) => ({ name: `${name}-${i}.png`, bytes: png(24, 40, 100000 + seed * 1000 + i) }));
const dir = await tempDir();
try {
  let f = await importer(dir, project); const registered = await versions.registerProject(f.records, project.id, project.name);
  for (let r = 1; r <= 10; r++) { const { collection, source } = build(300, r); await versions.syncScreens(f.records, f.events, source, collection, registered); }
  const reads = async tag => { f.events.notify(project.id); try { const { content } = await f.workspace.contentFor(project); console.log('   project:', content.versions.length, 'versions', Buffer.byteLength(JSON.stringify(content)), 'bytes'); } catch (e) { console.log('   project: FAILS |', e.message, '|', e.description); } };
  const say = (tag, k) => { const s = k.getState(); console.log(`${tag}: ${s.status} | ${s.outcome?.tone} | ${s.outcome?.title} | ${s.outcome?.detail}`); };
  console.log('start'); await reads();
  for (const [seed, name, n] of [[1, 'a', 100], [2, 'a', 100], [3, 'b', 5]]) { const r = await f.run(files(seed, name, n)); console.log(`import ${n} files "${name}" (set ${seed}): ${r.status} | ${r.outcome?.title} | ${r.outcome?.detail}`); await reads(); }
  const k = f.make(); await k.refresh(); const h = k.getState().history; console.log('history:', h.map(x => x.label).join(' ; '));
  for (const x of h) { await k.undo(x.importId); say('undo "' + x.label + '"', k); await reads(); }
  await f.w.host.close(); f = await importer(dir, project); console.log('restart'); await reads(); await f.w.host.close();
} finally { await remove(dir); }
