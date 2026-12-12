import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { CatalogEntry } from '@hq/contracts/catalog';
import { flowId, projectId, type FlowId } from '../../../flows/src/contract.ts';
import { createFakeFlowStorage } from '../../../flows/src/fakes.ts';
import { createFlowRepository, flowKey } from '../../../flows/src/repository.ts';
import { checkout } from '../../../flows/test/fixtures.ts';
import { otherProjectFlows } from '../flow-lookup.ts';
import { loadInteractiveFlow } from '../interactive-authoring.ts';
import { catalogProject, type InteractiveCatalogItem } from '../runtime-ports.ts';

function source(n: number, project?: string): InteractiveCatalogItem {
  return {
    hostLabel: 'Fixture', freshness: 'fresh', ...(project ? { project: { id: project, name: project } } : {}),
    entry: {
      hostId: 'fixture' as CatalogEntry['hostId'], rootId: 'root' as CatalogEntry['rootId'],
      sourceProjectId: n.toString(16).padStart(64, '0') as CatalogEntry['sourceProjectId'],
      displayName: 'Shop', relativePath: String(n), repoIdentity: { localOnly: true }, previews: [],
      metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.org/' },
    },
  };
}

const original = (item: InteractiveCatalogItem) => flowId(`interactive-${item.entry.sourceProjectId}`);
const walkthrough = (item: InteractiveCatalogItem, id = original(item)) => ({
  ...checkout(), id, projectId: projectId(catalogProject(item).id),
});

test('32,000 sources cost one key listing and only the eligible, stored walkthrough reads', async () => {
  const storage = createFakeFlowStorage();
  const lists: string[] = [], reads: string[] = [];
  const repository = createFlowRepository({
    ...storage,
    listKeys(namespace, prefix) { lists.push(prefix); return storage.listKeys(namespace, prefix); },
    getDocument(namespace, key) { reads.push(key); return storage.getDocument(namespace, key); },
  });
  const items = Array.from({ length: 32_000 }, (_, index) => source(index));
  const current = catalogProject(items[0]!).id;
  const lookup = () => otherProjectFlows(repository, items, current, new AbortController().signal);
  assert.deepEqual(await lookup(), []);
  assert.equal(lists.length, 1);
  assert.deepEqual(reads, []);

  await repository.save(checkout());
  await storage.putDocument('workspace', 'design/flows/interactive-%E0', {});
  items[1] = { ...items[1]!, freshness: 'offline' };
  for (const index of [0, 1, 12, 31_999]) await repository.save(walkthrough(items[index]!));
  items.push(items[12]!);
  const expected = [original(items[12]!), original(items[31_999]!)];
  assert.deepEqual((await lookup()).map(choice => choice.id), expected);
  assert.equal(lists.length, 2);
  assert.deepEqual(reads.sort(), expected.map(flowKey).sort());
});

test('matches the authoring loader for pairs, original precedence, wrong projects and damaged originals', async () => {
  const storage = createFakeFlowStorage();
  const repository = createFlowRepository(storage);
  const paired = source(1, 'shop'), moved = source(2, 'shop'), legacy = source(3, 'shop'), damaged = source(4, 'shop');
  const items = [paired, moved, legacy, damaged, source(5, 'shop')];
  const pairedIds: FlowId[] = [];
  for (const item of items) {
    const { id } = await loadInteractiveFlow(repository, item);
    pairedIds.push(id);
    await repository.save(walkthrough(item, id));
  }
  await repository.save(walkthrough(source(2)));
  await repository.save(walkthrough(legacy));
  await storage.putDocument('workspace', flowKey(original(damaged)), { schema: 'hq.design.flow/v99' });
  await repository.save(walkthrough(source(5, 'wrong'), pairedIds[4]!));
  const reads: FlowId[] = [];
  const choices = await otherProjectFlows({
    listIds: repository.listIds,
    load(id) { reads.push(id); return repository.load(id); },
  }, [...items, source(6, 'shop')], 'current', new AbortController().signal);
  assert.deepEqual(choices.map(choice => choice.id), [pairedIds[0], pairedIds[1], original(legacy)]);
  assert.deepEqual(reads.sort(), [pairedIds[0], original(moved), pairedIds[1], original(legacy), original(damaged), pairedIds[4]].sort());
});

test('bounds concurrent reads, preserves catalog order across failures and stops queued work on cancellation', async () => {
  const repository = createFlowRepository(createFakeFlowStorage());
  const items = Array.from({ length: 10 }, (_, index) => source(10 - index));
  for (const item of items) await repository.save(walkthrough(item));
  for (const cancel of [true, false]) {
    const secondFinished = Promise.withResolvers<void>();
    const abort = new AbortController();
    let active = 0, peak = 0, count = 0;
    const choices = await otherProjectFlows({
      listIds: repository.listIds,
      async load(id) {
        count++;
        peak = Math.max(peak, ++active);
        try {
          if (id !== original(items[1]!)) await secondFinished.promise;
          if (id === original(items[2]!)) throw Error('Read failed');
          return await repository.load(id);
        } finally {
          active--;
          if (id === original(items[1]!)) {
            if (cancel) abort.abort();
            secondFinished.resolve();
          }
        }
      },
    }, items, 'current', abort.signal);
    assert.ok(peak > 1 && peak <= 4);
    if (cancel) {
      assert.deepEqual(choices, []);
      assert.ok(count <= 4);
    } else {
      assert.deepEqual(choices.map(choice => choice.item), items.filter((_, index) => index !== 2));
    }
  }
});
