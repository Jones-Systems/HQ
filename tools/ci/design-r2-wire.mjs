// The Jones-Code task-cache Worker accepts a CBOR map of text keys to byte
// strings, raw for fetch and in a multipart metadata part for inline store.
import { createHash, randomBytes } from 'node:crypto';

export const schema = 'hq-design-sections-v1';
export const endpoint = 'https://jones-task-cache.jacejones1313.workers.dev/projects/hq';
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const userAgent = 'vite-task/1.9.0';
const valueLimit = 4 * 1024 * 1024;

function head(major, length) {
  if (length < 24) return Buffer.of((major << 5) | length);
  if (length <= 0xff) return Buffer.of((major << 5) | 24, length);
  if (length <= 0xffff) return Buffer.of((major << 5) | 25, length >> 8, length & 0xff);
  const buffer = Buffer.alloc(5);
  buffer[0] = (major << 5) | 26;
  buffer.writeUInt32BE(length, 1);
  return buffer;
}

export function encodeEnvelope(fields) {
  const entries = Object.entries(fields);
  return Buffer.concat([head(5, entries.length), ...entries.flatMap(([name, value]) => {
    const key = Buffer.from(name);
    return [head(3, key.length), key, head(2, value.length), value];
  })]);
}

export function decodeFetchResponse(bytes) {
  let offset = 0;
  function take(length) {
    if (offset + length > bytes.length) throw new Error('truncated CBOR');
    const value = bytes.subarray(offset, offset + length);
    offset += length;
    return value;
  }
  function read(major, limit) {
    const first = take(1)[0];
    const info = first & 31;
    if (first >> 5 !== major || info > 26) throw new Error('invalid CBOR type');
    const length = info < 24 ? info : take(2 ** (info - 24)).readUIntBE(0, 2 ** (info - 24));
    if (length > limit) throw new Error('oversized CBOR field');
    return length;
  }
  const string = () => take(read(3, 64)).toString('utf8');
  const value = limit => take(read(2, limit));
  function map(fields, size) {
    if (read(5, size) !== size) throw new Error('wrong CBOR map size');
    const record = Object.create(null);
    for (let i = 0; i < size; i++) {
      const key = string();
      if (!Object.hasOwn(fields, key) || Object.hasOwn(record, key)) throw new Error('unexpected CBOR key');
      record[key] = fields[key]();
    }
    return record;
  }

  const response = map({
    kind: string,
    key: () => value(16 * 1024),
    entries: () => Array.from({ length: read(4, 16) }, () => map({
      value: () => value(valueLimit),
      blob_id: () => bytes[offset] === 0xf6 ? (take(1), null) : string(),
    }, 2)),
  }, 2);
  if (offset !== bytes.length) throw new Error('trailing CBOR bytes');
  if (response.kind === 'exact' && response.entries) return response.entries;
  if (response.kind === 'fallback' && response.key) return [];
  throw new Error('invalid CBOR response');
}

export function manifestKey({ repository, commit, run, attempt }) {
  return Buffer.from(JSON.stringify([schema, repository, commit, String(run), String(attempt)]));
}

export function storeBody(identity, value, boundary) {
  const metadata = encodeEnvelope({ key: manifestKey(identity), secondary_key: Buffer.from(schema), value });
  return Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="metadata"\r\nContent-Type: application/cbor\r\n\r\n`),
    metadata,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
}

// Never follow a redirect carrying either cache credential. Limits include
// response streaming, so a stalled or oversized body also falls back.
export async function request(url, { timeoutMs = 5000, signal, limit = 256 * 1024, ...options } = {}) {
  const deadline = AbortSignal.timeout(timeoutMs);
  try {
    const response = await fetch(url, { ...options, redirect: 'manual', signal: signal ? AbortSignal.any([signal, deadline]) : deadline });
    if (response.status === 302 && options.method === 'GET' && limit === 0) return response.headers.get('location');
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`HTTP ${response.status}`);
    }
    const chunks = [];
    let size = 0;
    for await (const chunk of response.body ?? []) {
      size += chunk.length;
      if (size > limit) throw new Error('response too large');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks);
  } catch (error) {
    if (signal?.aborted || deadline.aborted) throw new Error('request timed out');
    if (error instanceof TypeError) throw new Error('network request failed');
    throw error;
  }
}

export async function fetchManifest(base, token, identity, digest, options = {}) {
  const bytes = await request(base + '/fetch', {
    ...options, method: 'POST', limit: 5 * 1024 * 1024,
    headers: {
      'Content-Type': 'application/cbor', Accept: 'application/cbor',
      'User-Agent': userAgent, 'X-Jones-Task-Cache-Read-Token': token,
    },
    body: encodeEnvelope({ key: manifestKey(identity), secondary_key: Buffer.from(schema) }),
  });
  const entry = decodeFetchResponse(bytes).find(item => item.blob_id === null && sha256(item.value) === digest);
  if (!entry) throw new Error('manifest missing or SHA-256 mismatch');
  return entry.value;
}

export async function storeManifest(base, oidcToken, identity, value, options = {}) {
  if (value.length >= valueLimit) throw new Error('inline manifest exceeds limit');
  let boundary;
  do { boundary = 'jones-' + randomBytes(16).toString('hex'); } while (value.includes(boundary) || manifestKey(identity).includes(boundary));
  await request(base + '/store', {
    ...options, method: 'POST',
    headers: {
      'Content-Type': `multipart/form-data; boundary=${boundary}`,
      Authorization: 'Bearer ' + oidcToken, 'User-Agent': userAgent,
    },
    body: storeBody(identity, value, boundary),
  });
}

export async function oidcToken(url, token, audience, options = {}) {
  if (!url || !token) throw new Error('missing OIDC request credentials');
  const target = new URL(url);
  target.searchParams.set('audience', audience);
  const bytes = await request(target, {
    ...options, method: 'GET', limit: 64 * 1024,
    headers: { Authorization: 'Bearer ' + token, 'User-Agent': 'jones-server-result-cache' },
  });
  const { value } = JSON.parse(bytes);
  if (typeof value !== 'string' || value.length > 16 * 1024 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(value)) {
    throw new Error('invalid OIDC response');
  }
  return value;
}
