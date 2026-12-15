/**
 * Fast deep clone for plain JSON-like records and arrays used throughout Work stores and fixtures.
 * Matches `structuredClone` value semantics for plain objects, arrays, primitives and Dates while
 * avoiding V8 serialization overhead; falls back to `structuredClone` for any other object type.
 */
export function clonePlain<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    const out = new Array(value.length);
    for (let i = 0; i < value.length; i += 1) out[i] = clonePlain(value[i]);
    return out as unknown as T;
  }
  const proto = Object.getPrototypeOf(value);
  if (proto === Object.prototype || proto === null) {
    const out: Record<string, unknown> = proto === null ? Object.create(null) : {};
    const keys = Object.keys(value);
    for (let i = 0; i < keys.length; i += 1) {
      const key = keys[i]!;
      const cloned = clonePlain((value as Record<string, unknown>)[key]);
      if (key === '__proto__') {
        Object.defineProperty(out, key, { value: cloned, enumerable: true, writable: true, configurable: true });
      } else {
        out[key] = cloned;
      }
    }
    return out as T;
  }
  if (value instanceof Date) return new Date(value.getTime()) as unknown as T;
  return structuredClone(value);
}
