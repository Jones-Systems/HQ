import { open, tempDir, remove, build, versions, ProjectContentRepository, createProjectsStorage } from './bench-lib.mjs';
const SCREENS = Number(process.argv[2] ?? 300);
const dir = await tempDir();
try {
  const w = await open(dir);
  const project = await versions.registerProject(w.records, 'project-checkout', 'Checkout');
  const repo = new ProjectContentRepository(createProjectsStorage(w.records), { now: () => new Date().toISOString() });
  for (let r = 1; r <= 40; r++) {
    const { collection, source } = build(SCREENS, r); const t = performance.now(); const before = { ...w.calls };
    let outcome;
    try { const x = await versions.syncScreens(w.records, w.events, source, collection, project); outcome = `added ${x.added}`; }
    catch (error) { outcome = `FAILED ${error.name}: ${error.message}`; }
    const ms = performance.now() - t; const t2 = performance.now(); const now = await repo.load(project.id); const read = performance.now() - t2;
    const size = Buffer.byteLength(JSON.stringify(now.content));
    console.log(`release ${r}: ${outcome}; sync ${ms.toFixed(0)} ms; stored versions ${now.content.versions.length}; document ${size} bytes; one load ${read.toFixed(0)} ms; blob.put ${(w.calls['blob.put'] ?? 0) - (before['blob.put'] ?? 0)}`);
    if (outcome.startsWith('FAILED')) {
      const { collection: c2, source: s2 } = build(SCREENS, r); const b = w.calls['blob.put'];
      await versions.syncScreens(w.records, w.events, s2, c2, project).then(() => console.log('retry worked'), e => console.log(`retry: ${e.message}; blob.put again ${w.calls['blob.put'] - b}`));
      const { addView } = await import('/home/user/hq-wt/design-app/modules/design/projects/src/content.ts');
      const ids = await import('/home/user/hq-wt/design-app/modules/design/projects/src/ids.ts');
      // A small owner edit still fits until the cap is really reached; show how much room is left.
      let ok = 0; for (; ok < 5000; ok++) { try { await repo.update(project.id, (c, n) => addView(c, { id: ids.viewId('note-' + ok), title: 'x'.repeat(280), kind: 'screen' }, n)); } catch (e) { console.log(`owner edits after that: ${ok} more, then "${e.message}"`); break; } if (ok > 400) break; }
      break;
    }
  }
  await w.host.close();
} finally { await remove(dir); }
