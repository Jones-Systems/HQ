import { createMemoryIndexStore, createWikiHost } from '/home/user/hq-wt/wiki/modules/wiki/core/src/index.ts';
import { clock, commitOf, memorySource, profileFor, must } from '/home/user/hq-wt/wiki/modules/wiki/core/test/support.ts';
const words = Array.from({ length: 110_000 }, (_, i) => `id${i.toString(36)}`).join(' ');
console.log('page bytes', words.length);
const files = { 'dump.md': `# Dump\n\n${words}\n`, 'a.md': '# A' };
const store = createMemoryIndexStore();
for (const run of [1, 2, 3]) {
  const source = memorySource({ files, commit: commitOf('x') });
  const host = createWikiHost({ profiles: [profileFor('bl')], sources: { bl: source }, store, clock });
  const s = must(await host.refresh()); console.log(`launch ${run}: ${s.namespaces[0]!.state}, blobs read ${source.blobReads.length} (0 = stored index used)`);
}
