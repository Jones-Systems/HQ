// Quick Open's Design link search with N ordinary requests and one linked reference. Real host and store.
import { open, load, tempDir, remove, png } from './bench-lib.mjs';
const { createClosureWorkspace } = await load('modules/design/app/compose/closure-workspace.ts');
const { createDesignReferenceReads } = await load('modules/design/app/compose/reference-reads.ts');
const { findDesignLinks } = await load('modules/design/app/compose/quick-open-links.ts');
const { registerProject } = await load('modules/design/app/compose/screen-versions.ts');
const dir = await tempDir();
try {
  const w = await open(dir); const alpha = 'alpha', other = 'other';
  const closure = createClosureWorkspace(w.records);
  const env = await closure.references();
  const saved = await env.library.saveLink({ title: 'Checkout inspiration', url: 'https://example.com/checkout', rights: { status: 'reference-only' } }).catch(e => e);
  console.log('reference', JSON.stringify(saved).slice(0, 200));
  if (saved.id) console.log('use', JSON.stringify(await env.library.useInProject(saved.id, alpha)).slice(0, 120));
  for (let n = 0; n <= 12; n++) {
    if (n) await closure.requests.create({ title: `Checkout request ${n}`, sources: [{ projectId: n % 2 ? alpha : other, viewId: 'view', versionId: 'v' + n, sourceRevision: 'r' + n }] });
    const before = Object.values(w.calls).reduce((a, b) => a + b, 0);
    let out; try { out = (await findDesignLinks(w.records, createDesignReferenceReads, alpha, 'Checkout', 20, () => true)).map(r => r.kind); } catch (e) { out = 'FAILS: ' + e.message; }
    console.log(`${n} requests on the device, ${Object.values(w.calls).reduce((a, b) => a + b, 0) - before} host calls ->`, JSON.stringify(out));
  }
  await w.host.close();
} finally { await remove(dir); }
