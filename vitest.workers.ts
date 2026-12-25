import { availableParallelism } from 'node:os';

// Vitest starts one worker per core but one in every run, and several runs share these servers.
// One run takes at most 6; smaller machines keep Vitest's default.
// On a quiet machine: VITEST_MAX_WORKERS=15 (or --maxWorkers=15).
export const localMaxWorkers = Math.max(1, Math.min(6, availableParallelism() - 1));
