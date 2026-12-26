import { createRequire } from 'node:module';

// The Design host emits the same browser-safe module used by source tests.
// Load it synchronously so the request hook has its policy before navigation.
export const { isNonPublicAddress }: { isNonPublicAddress(url: URL): boolean } = createRequire(import.meta.url)(
  import.meta.url.endsWith('.ts')
    ? '../../../../modules/design/discovery/src/non-public-address.ts'
    : '../design-host/modules/design/discovery/src/non-public-address.js',
);

export function previewTarget(value: unknown): URL | null {
  if (typeof value !== 'string' || value.length > 2048 || /\s|\\/.test(value)) return null;
  try {
    const url = new URL(value);
    return !url.username && !url.password && (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))) ? url : null;
  } catch { return null; }
}
export function requestAllowed(value: string, target: URL, mainFrame: boolean): boolean {
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) return false;
    if (mainFrame && url.origin !== target.origin) return false;
    return url.origin === target.origin || !isNonPublicAddress(url);
  } catch { return false; }
}
