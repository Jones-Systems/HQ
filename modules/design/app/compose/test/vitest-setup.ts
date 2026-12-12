import { afterEach, beforeEach } from 'vitest';

const REDUCED_MOTION = 'data-hq-motion';

function applyReducedMotion(): void {
  if (typeof document !== 'undefined') document.documentElement.setAttribute(REDUCED_MOTION, 'reduce');
}

applyReducedMotion();

beforeEach(() => {
  applyReducedMotion();
});

afterEach(() => {
  if (typeof window !== 'undefined') {
    try { window.localStorage.clear(); } catch { /* ignore restricted storage stubs */ }
  }
  applyReducedMotion();
});
