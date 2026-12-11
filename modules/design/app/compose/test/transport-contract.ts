import assert from 'node:assert/strict';
import type { DesignServiceTransport, DesignStorageResult, JsonValue, StoredDocument } from '@hq/contracts/services';
import { authoringDigest } from '../canonical.ts';

/**
 * The Design document transport's shared contract: revisions, compare-and-set conflicts, and stored content and
 * digest consistency. Every case runs against `createTransportDouble()` and against the real desktop main-process
 * Design host over a temporary store (`apps/desktop/electron/design-transport-contract.test.ts`), so the double the
 * renderer tests rely on cannot drift from production unnoticed. Assertions use `node:assert` so the suite runs
 * under both node:test and Vitest.
 *
 * Only behaviour both sides promise belongs here. Key validation, value caps and storage failures are the real
 * host's own and stay in its tests; the cases use keys under a root the real host accepts.
 */

export const CONTRACT_ROOT = 'design/projects/';

export interface TransportContractCase {
  readonly name: string;
  /** Runs against a fresh, empty transport. */
  run(transport: DesignServiceTransport): Promise<void>;
}

async function value<T>(pending: Promise<DesignStorageResult<T>>, what: string): Promise<T> {
  const result = await pending;
  if (!result.ok) assert.fail(`${what}: expected ok, got ${JSON.stringify(result)}`);
  return result.value;
}

async function conflict(pending: Promise<DesignStorageResult<unknown>>, what: string): Promise<void> {
  assert.deepEqual(await pending, { ok: false, kind: 'conflict' }, `${what}: expected a conflict`);
}

const put = (transport: DesignServiceTransport, key: string, document: JsonValue, expectedRevision?: number | null) =>
  value(transport.call('doc.put', expectedRevision === undefined ? { key, value: document } : { key, value: document, expectedRevision }), `doc.put ${key}`);
const get = (transport: DesignServiceTransport, key: string) => value(transport.call('doc.get', { key }), `doc.get ${key}`);

/** A stored document describes exactly the value written: key, workspace namespace, canonical digest and a timestamp. */
async function assertStored(document: StoredDocument | null, key: string, written: JsonValue, revision: number): Promise<void> {
  assert.ok(document, `${key}: expected a stored document`);
  assert.deepEqual(Object.keys(document).sort(), ['key', 'namespace', 'revision', 'updatedAt', 'value', 'valueDigest']);
  assert.equal(document.key, key);
  assert.equal(document.namespace, 'workspace');
  assert.equal(document.revision, revision, `${key}: revision`);
  assert.deepEqual(document.value, written, `${key}: stored value`);
  assert.equal(document.valueDigest, await authoringDigest(written), `${key}: valueDigest must be the canonical digest of the stored value`);
  assert.equal(document.valueDigest, await authoringDigest(document.value));
  assert.equal(typeof document.updatedAt, 'string');
  assert.ok(Number.isFinite(Date.parse(document.updatedAt)), `${key}: updatedAt must be a timestamp, got ${document.updatedAt}`);
}

export const TRANSPORT_CONTRACT: readonly TransportContractCase[] = [
  {
    name: 'a missing document reads as null and lists as absent',
    async run(transport) {
      assert.equal(await get(transport, `${CONTRACT_ROOT}missing`), null);
      assert.deepEqual(await value(transport.call('doc.list', { prefix: CONTRACT_ROOT }), 'doc.list'), []);
    },
  },
  {
    name: 'each write increments the revision from 1, and reads return what the write returned',
    async run(transport) {
      const key = `${CONTRACT_ROOT}revisions`;
      const values: JsonValue[] = [{ step: 1 }, { step: 2, tags: ['a'] }, { step: 3, nested: { ok: true, n: null } }];
      for (const [index, written] of values.entries()) {
        const stored = await put(transport, key, written);
        await assertStored(stored, key, written, index + 1);
        assert.deepEqual(await get(transport, key), stored);
      }
    },
  },
  {
    name: 'a matching numeric expectedRevision writes the next revision',
    async run(transport) {
      const key = `${CONTRACT_ROOT}compare-and-set`;
      const first = await put(transport, key, { v: 1 }, null);
      await assertStored(first, key, { v: 1 }, 1);
      const second = await put(transport, key, { v: 2 }, first.revision);
      await assertStored(second, key, { v: 2 }, 2);
      await assertStored(await put(transport, key, { v: 3 }, second.revision), key, { v: 3 }, 3);
    },
  },
  {
    name: 'a stale expectedRevision conflicts and leaves the stored document unchanged',
    async run(transport) {
      const key = `${CONTRACT_ROOT}stale`;
      await put(transport, key, { v: 1 });
      const current = await put(transport, key, { v: 2 });
      for (const stale of [1, 3, 0]) await conflict(transport.call('doc.put', { key, value: { v: 'lost' }, expectedRevision: stale }), `expectedRevision ${stale} against revision 2`);
      assert.deepEqual(await get(transport, key), current);
      await assertStored(await put(transport, key, { v: 3 }, 2), key, { v: 3 }, 3);
    },
  },
  {
    name: 'expectedRevision null is create-only, and a numeric expectedRevision on a missing document conflicts',
    async run(transport) {
      const key = `${CONTRACT_ROOT}create-only`;
      await conflict(transport.call('doc.put', { key, value: { v: 0 }, expectedRevision: 1 }), 'expectedRevision 1 against a missing document');
      assert.equal(await get(transport, key), null);
      const created = await put(transport, key, { v: 1 }, null);
      await assertStored(created, key, { v: 1 }, 1);
      await conflict(transport.call('doc.put', { key, value: { v: 2 }, expectedRevision: null }), 'expectedRevision null against an existing document');
      assert.deepEqual(await get(transport, key), created);
    },
  },
  {
    name: 'the digest is canonical: key order does not change it, content does',
    async run(transport) {
      const a = await put(transport, `${CONTRACT_ROOT}order-a`, { b: 1, a: [2, { d: 'x', c: 'y' }] });
      const b = await put(transport, `${CONTRACT_ROOT}order-b`, { a: [2, { c: 'y', d: 'x' }], b: 1 });
      assert.equal(a.valueDigest, b.valueDigest);
      const c = await put(transport, `${CONTRACT_ROOT}order-c`, { a: [2, { c: 'y', d: 'x' }], b: 2 });
      assert.notEqual(c.valueDigest, a.valueDigest);
      for (const document of [a, b, c]) await assertStored(document, document.key, document.value, 1);
    },
  },
  {
    name: 'stored content is detached from the written and returned objects',
    async run(transport) {
      const key = `${CONTRACT_ROOT}detached`;
      const written = { list: [1, 2], inner: { text: 'kept' } };
      const stored = await put(transport, key, written);
      written.list.push(3);
      written.inner.text = 'changed after write';
      (stored.value as { list: number[] }).list.push(4);
      await assertStored(await get(transport, key), key, { list: [1, 2], inner: { text: 'kept' } }, 1);
    },
  },
  {
    name: 'doc.list returns exactly the written keys under the prefix, sorted',
    async run(transport) {
      for (const key of ['b', 'a/two', 'a/one', 'c']) await put(transport, `${CONTRACT_ROOT}list/${key}`, { key });
      await put(transport, `${CONTRACT_ROOT}other`, {});
      assert.deepEqual(await value(transport.call('doc.list', { prefix: `${CONTRACT_ROOT}list/` }), 'doc.list'), ['a/one', 'a/two', 'b', 'c'].map((key) => `${CONTRACT_ROOT}list/${key}`));
      assert.deepEqual(await value(transport.call('doc.list', { prefix: `${CONTRACT_ROOT}list/a/` }), 'doc.list'), [`${CONTRACT_ROOT}list/a/one`, `${CONTRACT_ROOT}list/a/two`]);
    },
  },
];
