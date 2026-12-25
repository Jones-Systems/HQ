import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { localMaxWorkers } from '../../../vitest.workers.ts';

/** Section-local rendered checks (React server rendering). Framework-free checks use `node --test`. */
export default defineConfig({
  cacheDir: fileURLToPath(new URL('../../../.t3/cache/design-requests', import.meta.url)),
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: { maxWorkers: localMaxWorkers, include: ['test/**/*.test.tsx'], environment: 'happy-dom', isolate: false },
});
