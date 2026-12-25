import { defineConfig } from 'vitest/config';
import { localMaxWorkers } from '../../../vitest.workers.ts';

export default defineConfig({
  root: import.meta.dirname,
  test: {
    maxWorkers: localMaxWorkers,
    include: ['compose/test/**/*.test.tsx'],
    environment: 'happy-dom',
    pool: 'threads',
    isolate: false,
    setupFiles: ['compose/test/vitest-setup.ts'],
  },
});
