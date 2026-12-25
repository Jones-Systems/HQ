// The same PNG is saved in Design first (as References, captures and synced screens do), then imported.
import { tempDir, remove, png } from './bench-lib.mjs'; import { importer } from './import-lib.mjs';
const project = { id: 'project-checkout', name: 'Checkout' };
for (const saveFirst of [false, true]) {
  const dir = await tempDir();
  try {
    const f = await importer(dir, project); const bytes = png(24, 40, 7);
    if (saveFirst) await f.records.putBlob(bytes);
    for (let i = 0; i < 2; i++) {
      console.log(`image already saved: ${saveFirst}; try ${i + 1}:`, JSON.stringify(await f.run([{ name: 'home.png', bytes }, { name: 'other.png', bytes: png(24, 40, 9) }])));
      if (!saveFirst) break;
    }
    const c = await f.repo.load(project.id); console.log('versions stored', c.content.versions.length);
    await f.w.host.close();
  } finally { await remove(dir); }
}
