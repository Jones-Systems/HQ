import { mkdtemp, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
const [dist, base] = process.argv.slice(2);
const { jsonStore } = await import(`file://${dist}/jones-code/storage.js`);
const root = await mkdtemp(join(base, 'ledger-'));
try {
  const store = jsonStore(root, 'ledger.json'); let ledger = {}, n = 0, start = 0;
  const handoff = 'x'.repeat(119_000);
  for (;;) {
    try { ledger = await store.read() ?? {}; } catch (e) { console.log(`read refused after ${n} saved entries, file ${(await stat(join(root, 'ledger.json'))).size} bytes: ${e.message}`); break; }
    const t = performance.now(); await store.write({ ...ledger, [`attempt-${n}`]: { handoff } }); start = performance.now() - t; n++;
    if (n > 200) { console.log('no limit reached'); break; }
  }
  console.log(`last write took ${start.toFixed(0)} ms`);
} finally { await rm(root, { recursive: true, force: true }); }
