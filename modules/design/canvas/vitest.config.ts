import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Section-local runner for React render checks (TSX). Framework-free checks
 * use `node --test modules/design/canvas/test/*.test.ts` instead.
 * Run from the repository root: npx vitest run --config modules/design/canvas/vitest.config.ts
 */
export default defineConfig({
  cacheDir: fileURLToPath(new URL('../../../.t3/cache/design-canvas', import.meta.url)),
  root: fileURLToPath(new URL('.', import.meta.url)),
  test: { include: ['test/view/**/*.test.tsx'], environment: 'happy-dom', isolate: false },
});
