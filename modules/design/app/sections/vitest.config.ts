import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { localMaxWorkers } from '../../../../vitest.workers.ts';

/** Matches the requests lane's React server-render test runner. */
export default defineConfig({
  cacheDir: fileURLToPath(new URL('../../../../.t3/cache/design-app-sections', import.meta.url)),
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: { maxWorkers: localMaxWorkers, include: ['test/**/*.test.tsx'], environment: 'node', pool: 'threads', isolate: false },
});
