// The palette's own search (searchWithDesign) over real compose code, on the tree given as argument 1.
import { registerHooks } from 'node:module'; import { existsSync } from 'node:fs'; import { fileURLToPath, pathToFileURL } from 'node:url';
registerHooks({ resolve(spec, ctx, next) { if (spec.startsWith('.') && ctx.parentURL) { const u = new URL(spec, ctx.parentURL); for (const e of ['.ts', '.tsx']) if (!existsSync(fileURLToPath(u)) && existsSync(fileURLToPath(u) + e)) return next(u.href + e, ctx); } return next(spec, ctx); } });
const R = process.argv[2]; const load = p => import(pathToFileURL(R + '/' + p).href);
const { searchWithDesign } = await load('apps/desktop/src/design-search.ts');
const { createBridgeWorkspaceDocuments } = await load('modules/design/app/compose/bridge-documents.ts');
const { createMemoryTransport } = await load('modules/design/app/compose/sample/memory-transport.ts');
const { createClosureWorkspace } = await load('modules/design/app/compose/closure-workspace.ts');
const { createDesignReferenceReads } = await load('modules/design/app/compose/reference-reads.ts');
const { createDesignQuickOpen } = await load('modules/design/app/compose/quick-open.ts');
const { createDesignWorkspace } = await load('modules/design/app/compose/workspace.ts');
const { createSampleDiscovery } = await load('modules/design/app/compose/bridged-discovery.ts');
const documents = createBridgeWorkspaceDocuments(createMemoryTransport().transport);
const workspace = createDesignWorkspace(documents, {}, { createDiscovery: () => createSampleDiscovery() });
const source = createDesignQuickOpen(documents, workspace, { mode: () => 'durable', subscribe: () => () => {} }, createDesignReferenceReads);
const closure = createClosureWorkspace(documents); const port = { find: async () => [] };
for (let n = 1; n <= 8; n++) {
  await closure.requests.create({ title: `Checkout request ${n}`, sources: [{ projectId: 'alpha', viewId: 'v', versionId: 'x', sourceRevision: 'r' }] });
  if (n < 5) continue;
  const state = await new Promise(done => searchWithDesign(source, port, 'alpha', 'Checkout request', 20, new AbortController(), s => { if (s.status === 'done') done(s); }));
  console.log(`${n} requests: found ${state.results.length}; notices ${JSON.stringify(state.gaps)}`);
}
