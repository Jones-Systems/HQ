/** What the library accepts must be readable again, and adding one image must not re-read the others. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fakePorts } from '../src/fakes.ts';
import { ReferenceGraph } from '../src/graph-service.ts';
import { ReferenceLibrary } from '../src/service.ts';
import { bytes, screenshot } from './fixtures.ts';

test('an address that grows past the limit when encoded is refused, not saved into an unreadable library', async () => {
  const ports = fakePorts();
  const library = await ReferenceLibrary.open(ports);
  assert.equal((await library.importReference(screenshot())).status, 'created');
  const url = `https://example.com/${'\u8a2d'.repeat(300)}`;
  const outcome = await library.importReference(screenshot({ source: { kind: 'url', url }, asset: { bytes: bytes('long'), mediaType: 'image/png' } }));
  const reopened = await ReferenceLibrary.open(ports);
  assert.deepEqual(reopened.access, { mode: 'writable' });
  assert.equal(Object.keys(reopened.state.references).length, 1);
  assert.equal(outcome.status, 'rejected');
});

test('adding one image to the graph checks that image, not every image already there', async () => {
  const ports = fakePorts();
  const library = await ReferenceLibrary.open(ports);
  const graph = await ReferenceGraph.open(ports);
  const add = (index: number) => library.importReference(screenshot({
    source: { kind: 'url', url: `https://example.com/${index}` }, asset: { bytes: bytes(String(index)), mediaType: 'image/png' },
  }));
  for (let index = 0; index < 20; index += 1) await add(index);
  await graph.adoptFlatLibrary(library.state);
  await add(20);
  const before = ports.storage.operations.length;
  await graph.adoptFlatLibrary(library.state);
  const checks = ports.storage.operations.slice(before).filter((item) => item.op === 'hasBlob');
  assert.equal(checks.length, 1);
});
