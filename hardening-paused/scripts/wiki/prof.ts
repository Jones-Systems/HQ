// Splits the synchronous index work of the bench corpus into stages.
import { readFileSync } from 'node:fs';
import { parseSnapshot } from '/home/user/hq-wt/wiki/modules/wiki/core/src/snapshot.ts';
import { createNamespaceIndex } from '/home/user/hq-wt/wiki/modules/wiki/core/src/namespace-index.ts';
import { validateLinkTarget, validatePagePath } from '/home/user/hq-wt/wiki/modules/wiki/contract/src/index.ts';
const t = <T,>(l: string, f: () => T): T => { const a = performance.now(); const r = f(); console.log(`${l}: ${(performance.now() - a).toFixed(0)} ms`); return r; };
export function stages(file: string) {
  for (let i = 0; i < 2; i++) {
    const text = t('read', () => readFileSync(file, 'utf8'));
    const raw = t('JSON.parse', () => JSON.parse(text));
    const s = t('parseSnapshot', () => parseSnapshot(raw, { namespace: raw.namespace, commit: raw.commit, profileKey: raw.profileKey }))!;
    t('  of which links', () => { for (const p of raw.pages) for (const l of p.links) validateLinkTarget(l); });
    t('  of which paths', () => { for (const p of raw.pages) validatePagePath(p.path); });
    t('createNamespaceIndex', () => createNamespaceIndex(s, 'field', ['.md']));
    t('JSON.stringify', () => JSON.stringify(raw));
  }
}
