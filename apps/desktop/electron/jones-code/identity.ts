import { createHash } from 'node:crypto';
import type { JonesIdentity } from '@hq/contracts/jones-code';
import { record } from '../services.js';

export const hash = (value: string) => createHash('sha256').update(value).digest('hex');

export function jonesId(value: unknown): value is string {
  return typeof value === 'string' && value !== '.' && value !== '..'
    && value.length <= 256 && /^[a-zA-Z0-9:._-]+$/.test(value);
}

export function safeLabel(value: unknown, max = 160): value is string {
  return typeof value === 'string' && value.length <= max && value.trim().length > 0
    && !/[\p{Cc}\p{Cs}\p{Bidi_Control}\u2028\u2029]/u.test(value);
}

export function timestamp(value: unknown): value is string {
  if (typeof value !== 'string'
    || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(value)
    || !Number.isFinite(Date.parse(value))) return false;
  const day = value.slice(0, 10);
  return new Date(day).toISOString().slice(0, 10) === day;
}

export function environmentIdentity(value: unknown) {
  if (!record(value) || !jonesId(value.environmentId)) throw Error('Identity unavailable');
  const digest = hash(value.environmentId);
  return { hostId: `jones:${digest.slice(0, 32)}` as JonesIdentity['hostId'], fingerprint: `sha256:${digest}` };
}

export function receiverId(hostId: string, mode: 'new-thread' | 'existing-thread', id: string): JonesIdentity['receiverId'] {
  const kind = mode === 'new-thread' ? 'jones-project' : 'jones-thread';
  return `${kind}:${hash(hostId + '\0' + id).slice(0, 32)}` as JonesIdentity['receiverId'];
}

export function liveRead(value: unknown, environmentId: string): value is Record<string, unknown> {
  if (!record(value) || value.code !== undefined || value.isError === true
    || (value.environmentId !== undefined && value.environmentId !== environmentId)) return false;
  const provenance = value.historyProvenance;
  return provenance == null || (record(provenance) && provenance.source === 'live'
    && provenance.authoritativeEnvironmentId === environmentId
    && (provenance.syncState == null || provenance.syncState === 'fresh'));
}
