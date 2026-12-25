const root = '/home/user/hq-wt/design-boards/modules/design/';
const c = await import(root + 'projects/src/content.ts');
const { projectId, viewId, versionId } = await import(root + 'projects/src/ids.ts');
const now = '2026-01-01T00:00:00.000Z';
const id = (p, n) => `${p}_${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
let base = c.createProjectContent(projectId(id('project', 1)), now);
for (let i = 0; i < 40; i++) base = c.addView(base, { id: viewId(id('view', i)), title: `View ${i}`, kind: 'page' }, now);
base = c.addVersion(base, { id: versionId(id('version', 0)), viewId: base.views[0].id, label: 'v', origin: 'owner-created', capture: { route: '/', viewport: { w: 1280, h: 800, dpr: 1 } } }, now);
const sample = base.versions[0];
for (const n of [100, 500, 2000, 5000]) {
  const counts = new Map();
  const versions = Array.from({ length: n }, (_, i) => { const v = base.views[i % 40].id; const o = (counts.get(v) ?? 0) + 1; counts.set(v, o); return { ...sample, id: id('version', i), viewId: v, ordinal: o }; });
  const doc = { ...base, versions };
  const t = performance.now(); const r = c.parseProjectContent(JSON.parse(JSON.stringify(doc)));
  console.log(n, 'versions parse', r.status, r.reason ?? '', (performance.now() - t).toFixed(1), 'ms');
}
