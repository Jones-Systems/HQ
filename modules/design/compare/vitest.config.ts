import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { localMaxWorkers } from '../../../vitest.workers.ts';

/** Section-local runner for the design-compare check group; root config is unchanged. */
export default defineConfig({
  cacheDir: fileURLToPath(new URL('../../../.t3/cache/design-compare', import.meta.url)),
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: { maxWorkers: localMaxWorkers, include: ['src/**/*.test.ts'], environment: 'node', isolate: false },
});
