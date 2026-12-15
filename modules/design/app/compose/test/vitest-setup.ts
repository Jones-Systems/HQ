import { toastStore } from '@hq/ui';
import { afterEach } from 'vitest';

afterEach(() => {
  toastStore.dismiss();
  if (typeof window !== 'undefined') {
    try { window.localStorage.clear(); } catch { /* ignore restricted storage stubs */ }
  }
  if (typeof document !== 'undefined') {
    document.documentElement.removeAttribute('data-hq-motion');
  }
});
