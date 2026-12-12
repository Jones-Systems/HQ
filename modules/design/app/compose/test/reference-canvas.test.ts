import assert from 'node:assert/strict';
import { it } from 'node:test';
import { addPlacement, emptyArrangement } from '../../../canvas/src/arrangement.ts';
import { loadArrangement, saveArrangement } from '../../../canvas/src/codec.ts';
import { canvasItemId, providerId } from '../../../canvas/src/contract.ts';
import { versionChoices } from '../../../canvas/src/placement.ts';
import { LIBRARY_DOCUMENT_KEY } from '../../../references/src/contract.ts';
import { HQ_RIGHTS_VOCABULARY } from '../../../references/src/rights.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { SAMPLE_TAG } from '../labels.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from '../project-versions.ts';
import { REFERENCES_PROVIDER_ID } from '../reference-canvas-contract.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { alpha, beta, digestOf, png } from './content-fixtures.ts';

const shot = (seed: number) => ({
  kind: 'screenshot', title: 'Delivery options', capturedAt: '2026-01-02T10:00:00Z', capturedBy: 'owner-judged',
  source: { kind: 'url', url: 'https://store.example.test/checkout?campaign=private' } as const,
  asset: { bytes: png(seed), mediaType: 'image/png', w: 32, h: 20 }, notes: 'Personal study notes',
});

function fixture() {
  const memory = createMemoryTransport();
  const documents = createBridgeWorkspaceDocuments(memory.transport);
  const open = () => {
    const workspace = createDesignWorkspace(documents);
    if (!workspace.bridged) throw new Error('Expected a bridged workspace');
    return workspace;
  };
  return { memory, documents, open, workspace: open() };
}

it('places only exact project uses, keeps screen-version actions separate and persists just the arrangement pin', async () => {
  const { workspace, open, memory } = fixture();
  const { library } = await workspace.closure.references();
  const image = await library.importReference(shot(1));
  const link = await library.saveLink({ title: 'Checkout inspiration', url: 'https://store.example.test/checkout?tracking=private#shipping' });
  assert.ok(image.status === 'created' && link.status === 'created');
  const first = await library.useInProject(image.id, alpha.id);
  assert.ok(first.ok);
  const otherUse = await library.useInProject(image.id, alpha.id, { viewId: 'mobile' });
  assert.ok(otherUse.ok);
  assert.ok((await library.useInProject(link.id, beta.id)).ok);
  const before = memory.writes();
  const pending = workspace.canvasFor(alpha);
  assert.equal(workspace.canvasFor(alpha), pending);
  const board = await pending;
  assert.ok(board);
  const other = await workspace.canvasFor({ ...beta, name: alpha.name });
  assert.ok(other);
  const catalog = () => board.registry.catalog(board.projectId).flatMap((group) => group.items);
  const [item] = catalog();
  assert.equal(catalog().length, 1);
  assert.ok(item);
  assert.equal(item.ref.providerId, REFERENCES_PROVIDER_ID);
  assert.ok(item.ref.entityId.endsWith(image.id));
  assert.equal(item.ref.revision, digestOf(shot(1).asset.bytes));
  assert.equal(item.provenance, 'reference');
  assert.doesNotMatch(JSON.stringify(item), /campaign|private|Personal study notes/u);
  assert.deepEqual(board.references.list(other.projectId), []);
  assert.equal(other.registry.describe(item.ref).status, 'missing-item');
  assert.equal(board.references.describe({ ...item.ref, providerId: providerId(PROJECT_VERSIONS_PROVIDER_ID) }), null);
  assert.equal(board.references.describe({ ...item.ref, revision: digestOf(shot(2).asset.bytes) }), null);
  assert.equal(memory.calls.includes('blob.get'), false, 'opening a picker reads no images');
  const empty = emptyArrangement(board.canvasId, board.projectId);
  assert.deepEqual(versionChoices(empty, catalog()), { latest: [], all: [] });
  const arrangement = addPlacement(empty, { id: canvasItemId('placed'), ref: item.ref, frame: { x: 32, y: 48, width: 320, height: 200 } });
  assert.equal((await saveArrangement(board.storage, arrangement, null)).status, 'saved');
  assert.equal(memory.writes(), before + 1);
  const restarted = open();
  const restored = await restarted.canvasFor(alpha);
  assert.ok(restored);
  const saved = await loadArrangement(restored.storage, restored.canvasId, restored.projectId);
  assert.ok(saved.status === 'loaded');
  assert.deepEqual(saved.arrangement, arrangement);
  assert.doesNotMatch(saved.baseText, /store\.example|Delivery|data:|image\/png|private/u);
  assert.equal(restored.registry.describe(saved.arrangement.items[0]!.ref).status, 'ready');
  assert.deepEqual((await restarted.readContent(alpha)).versions, []);
  assert.equal(memory.writes(), before + 1);

  assert.ok((await library.unlinkUse(first.value.id)).ok);
  assert.equal(catalog().length, 1, 'the second explicit use is still live');
  assert.ok((await library.unlinkUse(otherUse.value.id)).ok);
  assert.deepEqual(catalog(), []);
  assert.equal(board.registry.describe(item.ref).status, 'missing-item');
  await restored.references.refresh(restored.projectId);
  assert.equal(restored.registry.describe(item.ref).status, 'missing-item');
  assert.deepEqual(await loadArrangement(restored.storage, restored.canvasId, restored.projectId), saved);
});

it('updates bookmarks in place and refuses cross-project pins even for an identical URL and display name', async () => {
  const { workspace } = fixture();
  const project = { id: 'project with spaces', name: alpha.name };
  const a = await workspace.canvasFor(project);
  const b = await workspace.canvasFor(alpha);
  assert.ok(a && b);
  const { library } = await workspace.closure.references();
  const link = await library.saveLink({ title: 'Pricing\u202e https://example.test/list?session=private#plans',
    url: 'https://example.test/pricing?session=private#plans' });
  assert.ok(link.status === 'created');
  assert.ok((await library.useInProject(link.id, project.id)).ok);
  assert.ok((await library.useInProject(link.id, alpha.id)).ok);
  const [item] = a.references.list(a.projectId);
  assert.ok(item);
  assert.equal(item.ref.revision, 'sha256:' + link.id.slice(4));
  assert.equal(b.registry.describe(item.ref).status, 'missing-item');
  assert.ok(item.face.kind === 'bookmark');
  assert.equal(item.face.address, 'example.test/pricing');
  assert.equal(item.title, 'Pricing example.test/list · Link only');
  assert.doesNotMatch(JSON.stringify(item), /session|private|#plans/u);
  assert.ok((await library.updateDetails(link.id, { title: 'Plans' })).ok);
  assert.match(a.references.describe(item.ref)!.title, /Plans/u);
  assert.ok((await library.deleteReference(link.id)).ok);
  assert.equal(a.registry.describe(item.ref).status, 'missing-item');
  assert.deepEqual(b.references.list(b.projectId), []);
});

it('keeps a full-screen graph pin on its original capture as newer captures arrive and drops it on unpin', async () => {
  const { workspace } = fixture();
  const { graph } = await workspace.closure.references();
  const importScreen = (seed: number) => graph.importTree({
    kind: 'app', platform: 'ios', appId: 'test.example.store', title: 'Example store',
    screens: [{ key: 'checkout', title: 'Checkout', captures: [{
      kind: 'screenshot', capturedAt: `2026-01-0${seed}T10:00:00Z`, capturedBy: 'observed', asset: shot(seed).asset,
      anchors: [{ kind: 'section', key: 'shipping', label: 'Shipping' }],
    }] }],
  });
  const first = await importScreen(1);
  assert.ok(first.ok);
  const [anchor] = Object.values(graph.state.anchors);
  assert.ok(anchor);
  assert.ok((await graph.pin(first.captures[0]!.id, alpha.id, { anchorId: anchor.id })).ok);
  const board = await workspace.canvasFor(alpha);
  assert.ok(board);
  assert.deepEqual(board.references.list(board.projectId), [], 'a section pin does not expose the full screen');
  const pin = await graph.pin(first.captures[0]!.id, alpha.id);
  assert.ok(pin.ok);
  const [screen] = board.references.list(board.projectId);
  assert.ok(screen);
  assert.equal(screen.ref.revision, pin.value.assetDigest);
  const newer = await importScreen(2);
  assert.ok(newer.ok);
  assert.ok((await graph.pin(newer.captures[0]!.id, beta.id)).ok);
  assert.deepEqual(board.references.list(board.projectId).map((card) => card.ref), [screen.ref]);
  assert.ok((await graph.unpin(pin.value.id)).ok);
  assert.equal(board.registry.describe(screen.ref).status, 'missing-item');
});

it('lists an adopted screenshot once while resolving the two explicit links independently', async () => {
  const { workspace } = fixture();
  const { library, graph } = await workspace.closure.references();
  const image = await library.importReference(shot(5));
  assert.ok(image.status === 'created');
  await graph.adoptFlatLibrary(library.state);
  const capture = Object.values(graph.state.captures).find((item) => item.referenceId === image.id);
  assert.ok(capture);
  assert.ok((await graph.pin(capture.id, alpha.id)).ok);
  const board = await workspace.canvasFor(alpha);
  assert.ok(board);
  const list = () => board.references.list(board.projectId).map((card) => card.ref);
  const [pinned] = list();
  assert.ok(pinned?.entityId.endsWith(capture.id));
  const linked = await library.useInProject(image.id, alpha.id);
  assert.ok(linked.ok);
  assert.equal(list().length, 1);
  const [flat] = list();
  assert.ok(flat?.entityId.endsWith(image.id));
  assert.equal(board.registry.describe(pinned).status, 'ready');
  assert.ok((await graph.setCaptureRights(capture.id, { vocabulary: HQ_RIGHTS_VOCABULARY, value: 'restricted' })).ok);
  assert.equal(board.references.describe(pinned)?.face.kind, 'unavailable');
  assert.equal(board.references.describe(flat)?.face.kind, 'unavailable');
  assert.ok((await library.unlinkUse(linked.value.id)).ok);
  assert.deepEqual(list(), [pinned]);
  assert.equal(board.registry.describe(flat).status, 'missing-item');
  assert.ok((await library.deleteReference(image.id)).ok);
  assert.equal(board.registry.describe(pinned).status, 'missing-item');
});

it('keeps the board usable after a failed first read, drops stale cards on a later failure and recovers on retry', async () => {
  const { workspace, documents, memory } = fixture();
  const { library } = await workspace.closure.references();
  const image = await library.importReference(shot(3));
  assert.ok(image.status === 'created');
  assert.ok((await library.useInProject(image.id, alpha.id)).ok);
  const before = memory.writes();
  let offline = true;
  const reader = createDesignWorkspace({ ...documents, async getDocument(key) {
    if (offline && key === LIBRARY_DOCUMENT_KEY) throw new Error('Synthetic read failure');
    return documents.getDocument(key);
  }, async getBlob() { return null; } });
  assert.ok(reader.bridged);
  const board = await reader.canvasFor(alpha);
  assert.ok(board);
  assert.deepEqual(board.sourceErrors, ['References unavailable']);
  assert.deepEqual(board.references.list(board.projectId), []);
  assert.equal((await loadArrangement(board.storage, board.canvasId, board.projectId)).status, 'missing');
  offline = false;
  assert.deepEqual((await board.references.refresh(board.projectId)).errors, []);
  const [item] = board.references.list(board.projectId);
  assert.ok(item);
  assert.equal(await board.references.preview(item.ref, new AbortController().signal), null, 'missing bytes cannot produce a preview');
  offline = true;
  assert.deepEqual((await board.references.refresh(board.projectId)).errors, ['References unavailable']);
  assert.equal(board.registry.describe(item.ref).status, 'missing-item');
  offline = false;
  await board.references.refresh(board.projectId);
  assert.equal(board.registry.describe(item.ref).status, 'ready');
  assert.equal(memory.writes(), before);
});

it('keeps example references labelled and isolated even when a workspace uses the same project id', async () => {
  const real = fixture();
  const example = createDesignWorkspace(createBridgeWorkspaceDocuments(createMemoryTransport().transport), {}, { storageTag: SAMPLE_TAG });
  assert.ok(example.bridged);
  const { library } = await example.closure.references();
  const image = await library.importReference(shot(4));
  assert.ok(image.status === 'created');
  assert.ok((await library.useInProject(image.id, alpha.id)).ok);
  const board = await example.canvasFor(alpha);
  const other = await real.workspace.canvasFor(alpha);
  assert.ok(board && other);
  const [item] = board.references.list(board.projectId);
  assert.ok(item);
  assert.match(item.title, /\(sample\)/u);
  assert.match(board.references.label, /\(sample\)/u);
  assert.deepEqual(other.references.list(other.projectId), []);
  assert.equal(other.registry.describe(item.ref).status, 'missing-item');
  assert.equal(real.memory.writes(), 0);
});
