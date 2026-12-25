import { readFileSync } from 'node:fs';
import { parseSnapshot } from '/home/user/hq-wt/wiki/modules/wiki/core/src/snapshot.ts';
import { createNamespaceIndex } from '/home/user/hq-wt/wiki/modules/wiki/core/src/namespace-index.ts';
const gc = globalThis.gc!; const mb = () => { gc(); gc(); return (process.memoryUsage().heapUsed / 1e6).toFixed(0) + ' MB'; };
export function memory(file: string) {
  console.log('baseline heap', mb());
  let raw: any = JSON.parse(readFileSync(file, 'utf8'));
  let index: any = createNamespaceIndex(parseSnapshot(raw, { namespace: raw.namespace, commit: raw.commit, profileKey: raw.profileKey })!, 'field', ['.md']);
  raw = null; console.log('live index as held today', mb());
  for (const p of index.pages) { p.terms = null; } for (const p of index.snapshot.pages) p.terms = null;
  console.log('same index without the per-page term tables', mb());
  void index.postings.size; index = null; console.log('released', mb());
}
