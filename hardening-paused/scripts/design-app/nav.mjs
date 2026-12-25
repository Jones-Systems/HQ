import { open, tempDir, remove, build, versions, load } from './bench-lib.mjs';
const RELEASES = Number(process.argv[2] ?? 3), SCREENS = 300;
const { createDesignWorkspace } = await load('modules/design/app/compose/workspace.ts');
const dir = await tempDir();
const wait = ms => new Promise(r => setTimeout(r, ms));
try {
  const w = await open(dir);
  const p = await versions.registerProject(w.records, 'project-checkout', 'Checkout');
  for (let r = 1; r <= RELEASES; r++) { const { collection, source } = build(SCREENS, r); await versions.syncScreens(w.records, w.events, source, collection, p); }
  const ws = createDesignWorkspace(w.records, { sources: { list: async () => [] } });
  const project = { id: p.id, name: p.name };
  const step = async (name, run) => { const before = { ...w.calls }; const t = performance.now(); let note = ''; let out; try { out = await run(); } catch (e) { note = ' FAILED ' + e.message; } const ms = performance.now() - t; await wait(400);
    const d = Object.entries(w.calls).map(([k, v]) => [k, v - (before[k] ?? 0)]).filter(([, v]) => v); console.log(name.padEnd(34), ms.toFixed(0).padStart(6), 'ms ', d.map(([k, v]) => `${k} ${v}`).join(', '), note); return out; };
  await step('Projects', () => ws.projectsFor(project));
  await step('content', () => ws.contentFor(project));
  await step('readContent', () => ws.readContent(project));
  await step('Canvas', () => ws.canvasFor(project));
  await step('Flows', () => ws.flowsFor(project));
  await step('Compare', () => ws.compareFor(project));
  await step('Annotations', () => ws.annotationSessionFor(project));
  await step('Canvas again', () => ws.canvasFor(project));
  await step('readContent again', () => ws.readContent(project));
  await step('one change notified, all open', async () => { ws.contentEvents.notify(project.id); await Promise.all([ws.contentFor(project), ws.annotationSessionFor(project), ws.flowsFor(project)]); });
  const closure = ws.closure;
  await step('Requests list (empty)', () => closure.requests.store.listRequests());
  await w.host.close();
} finally { await remove(dir); }
