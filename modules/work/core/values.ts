import type { PatchField, PlanningDate } from './types';
import { stripDerived } from './validation';

// How two values of an item's field are compared, wherever Work compares them.

export type Values = Partial<Record<PatchField, unknown>>;

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical((value as Record<string, unknown>)[key])]));
  }
  return value;
}

/** A value as text that is the same for equal values, whatever the order of their members. */
export const canonicalText = (value: unknown): string | undefined => JSON.stringify(canonical(value));

export const sameValue = (a: unknown, b: unknown): boolean => canonicalText(a) === canonicalText(b);

/** A field's write form: dates lose their derived read-only members. A copy, never the value itself. */
export function writableValue(field: PatchField, value: unknown): unknown {
  return field === 'dates' && Array.isArray(value) ? (value as PlanningDate[]).map(stripDerived) : structuredClone(value);
}
