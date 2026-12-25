import { open, load, png, ProjectContentRepository, createProjectsStorage, createProjectContentEvents, createBridgeWorkspaceDocuments } from './bench-lib.mjs';
const { createBridgedWorkspace } = await load('modules/design/app/compose/bridged-workspace.ts');
const { createImportsController } = await load('modules/design/imports/src/controller.ts');
const { projectId: importsProject } = await load('modules/design/imports/src/contract.ts');
/** The real host and store; only the native picker is replaced. */
export async function importer(dir, project) {
  const w = await open(dir); let picked = [];
  const transport = { call: (route, params) => route === 'import.pick'
    ? Promise.resolve({ ok: true, value: { status: 'picked', files: structuredClone(picked) } }) : w.transport.call(route, params) };
  const records = createBridgeWorkspaceDocuments(transport); const events = createProjectContentEvents();
  const workspace = createBridgedWorkspace(records, { contentEvents: events });
  const env = workspace.importsFor(project);
  const make = () => createImportsController(env.deps, importsProject(project.id), env.capabilities);
  const repo = new ProjectContentRepository(createProjectsStorage(records), { now: () => new Date().toISOString() });
  return { w, records, events, workspace, env, repo, make, png, async run(files) {
    picked = files.map(f => ({ name: f.name, mediaType: 'image/png', bytes: f.bytes })); const c = make();
    await c.choose(); const planned = c.getState(); await c.apply(); const s = c.getState();
    return { planned: planned.status, headline: planned.summary?.headline, rows: planned.summary?.rows.map(r => r.action), status: s.status, message: s.message, outcome: s.outcome };
  } };
}
