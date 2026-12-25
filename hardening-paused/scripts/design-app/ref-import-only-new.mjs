// Saving one screenshot into a library that already has N. Real host, store, bridge, library and graph; only the pixel decoder is replaced.
import { open, load, tempDir, remove } from './bench-lib.mjs'; import { randomBytes } from 'node:crypto'; import zlib from 'node:zlib';
const { createClosureWorkspace } = await load('modules/design/app/compose/closure-workspace.ts');
const { createReferencesEnvironment } = await load('modules/design/app/sections/references/env.ts');
const { createReferencesStorage } = await load('modules/design/app/storage/index.ts');
const { png } = await import('./bench-lib.mjs');
const MB = Number(process.argv[3] ?? 1); const counts = (process.argv[2] ?? '0,50,100,200').split(',').map(Number);
// A PNG header followed by unique filler: the store and the library treat it as an opaque image of a realistic size.
const image = () => { const b = new Uint8Array(Math.round(MB * 1048576)); b.set(png(24, 40, 1).subarray(0, 33)); for (let i = 64; i < b.length; i += 65536) b.set(randomBytes(Math.min(65536, b.length - i)), i); return b; };
const dir = await tempDir();
try {
  const w = await open(dir); let n = 0;
  const ids = { label: 'x', next: k => k + '_' + globalThis.crypto.randomUUID() }; const clock = { label: 'c', now: () => new Date().toISOString() };
  const env = await createReferencesEnvironment({ storage: createReferencesStorage(w.records), clock, ids, compareSlot: () => null, previewUrl: () => null,
    imageDecoder: async () => ({ w: 24, h: 40 }) });
  const save = async () => { const bytes = image(); n++; const f = { name: `shot-${n}.png`, size: bytes.length, type: 'image/png', lastModified: 1.7e12 + n, arrayBuffer: async () => bytes.slice().buffer };
    return env.importScreenshot(f, { title: `Shot ${n}`, source: { kind: 'url', url: `https://example.com/page-${n % 40}` } }); };
  for (const target of counts) {
    // Fill without the grouping step so the set-up itself is quick, then time ordinary saves.
    const adopt = env.graph.adoptFlatLibrary; env.graph.adoptFlatLibrary = async () => ({ outcomes: [], skipped: [] });
    while (n < target) { const r = await save(); if (r.status !== 'saved') throw Error(JSON.stringify(r)); }
    env.graph.adoptFlatLibrary = adopt; delete env.graph.adoptFlatLibrary; await env.graph.adoptFlatLibrary(env.library.state); { const real = env.graph.adoptFlatLibrary.bind(env.graph); env.graph.adoptFlatLibrary = lib => { const known = new Set(Object.values(env.graph.state.captures).map(c => c.referenceId)); return real({ ...lib, references: Object.fromEntries(Object.entries(lib.references).filter(([id]) => !known.has(id))) }); }; }
    const rows = [];
    for (let i = 0; i < 3; i++) { const before = { ...w.calls }, spent = { ...w.spent }; const t = performance.now(); const r = await save(); const ms = performance.now() - t;
      rows.push({ status: r.status, graphReady: r.graphReady, ms: Math.round(ms), 'blob.has': (w.calls['blob.has'] ?? 0) - (before['blob.has'] ?? 0), hasMs: Math.round((w.spent['blob.has'] ?? 0) - (spent['blob.has'] ?? 0)), put: w.calls['doc.put'] - before['doc.put'] }); }
    console.log(`${target} saved images of ${MB} MiB:`, JSON.stringify(rows));
  }
  await w.host.close();
} finally { await remove(dir); }
