import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';
import { localMaxWorkers } from '../../../vitest.workers.ts';

// Section-local runner for rendered React checks; framework-free checks use `node --test`.
export default defineConfig({
  cacheDir: fileURLToPath(new URL('../../../.t3/cache/design-references', import.meta.url)),
  root: fileURLToPath(new URL('../../../', import.meta.url)),
  test: { maxWorkers: localMaxWorkers, include: ['modules/design/references/**/*.render.test.tsx'], environment: 'node', isolate: false },
});
