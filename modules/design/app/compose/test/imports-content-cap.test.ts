import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { createProjectContentEvents } from '../content-events.ts';
import { authoringDigest } from '../canonical.ts';
import { createImportsController } from '../../../imports/src/controller.ts';
import { projectId as importsProject } from '../../../imports/src/contract.ts';
import { addVersion, addView, createProjectContent, type ProjectContent } from '../../../projects/src/content.ts';
import { projectId as contentProject, versionId, viewId } from '../../../projects/src/ids.ts';
import { contentKey } from '../../../projects/src/repository.ts';
import { createImportsDouble, syntheticImportPng } from './imports-bridge-double.ts';

/** The desktop host refuses to return a document over this many JSON bytes, whatever wrote it. */
const HOST_DOCUMENT_BYTES = 2_000_000;
const project = { id: 'proj-nearly-full', name: 'Nearly full' };
const bytesOf = (value: unknown) => Buffer.byteLength(JSON.stringify(value));

it('an import that would make the project unreadable is refused before anything is written', async () => {
  const double = createImportsDouble();
  const now = '2026-01-01T00:00:00Z';
  let content = addView(createProjectContent(contentProject(project.id), now), { id: viewId('view-main'), title: 'Main', kind: 'screen' }, now);
  content = addVersion(content, { id: versionId('version-0'), viewId: viewId('view-main'), label: 'x'.repeat(300), origin: 'imported',
    capture: { route: '/', viewport: { w: 16, h: 10, dpr: 1 } } }, now);
  const first = content.versions[0]!;
  const versions = [first];
  // Leave less room than one more version needs.
  for (let size = bytesOf(content); ;) {
    const next = { ...first, id: versionId(`version-${versions.length}`), ordinal: versions.length + 1 };
    size += bytesOf(next) + 1;
    if (size > HOST_DOCUMENT_BYTES) break;
    versions.push(next);
  }
  const nearlyFull: ProjectContent = { ...content, versions };
  const key = `design/projects/${contentKey(contentProject(project.id))}`;
  const value = JSON.parse(JSON.stringify(nearlyFull));
  assert.ok(bytesOf(value) <= HOST_DOCUMENT_BYTES);
  double.documents.set(key, { namespace: 'workspace', key, revision: 1, value, valueDigest: await authoringDigest(value), updatedAt: now });

  const workspace = createBridgedWorkspace(createBridgeWorkspaceDocuments(double.transport), { contentEvents: createProjectContentEvents() });
  const env = workspace.importsFor(project);
  const controller = createImportsController(env.deps, importsProject(project.id), env.capabilities);
  double.setPick({ status: 'picked', files: [1, 2, 3, 4].map((seed) => ({ name: `shot-${seed}.png`, mediaType: 'image/png', bytes: syntheticImportPng(16, 10, seed) })) });
  await controller.choose();
  await controller.apply();
  const stored = double.documents.get(key)!;
  assert.ok(bytesOf(stored.value) <= HOST_DOCUMENT_BYTES, `the saved project is ${bytesOf(stored.value)} bytes: the host will not return it again`);
  assert.equal(double.count('import.commit'), 0);
  assert.notEqual(controller.getState().status, 'applied');
});
