import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addView, addVersion, createProjectContent } from '../../../projects/src/content.ts';
import { versionId, viewId } from '../../../projects/src/ids.ts';
import { contentKey } from '../../../projects/src/repository.ts';
import { memoryFor } from '../../../projects/src/session.ts';
import { PROJECTS_KEY_ROOT, toJson } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createSampleDiscovery } from '../bridged-discovery.ts';
import { createProjectResume } from '../project-resume.ts';
import { registerProject } from '../screen-versions.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { createTransportDouble } from './bridge-double.ts';

const shell = { id: 'hq-local', name: 'Local' };
const view = viewId('checkout');
const version = versionId('revised');
const now = '2026-08-01T00:00:00.000Z';

async function fixture() {
  const host = createTransportDouble();
  const records = createBridgeWorkspaceDocuments(host.transport);
  const project = await registerProject(records, 'shop', 'Unpublished storefront');
  const screen = addView(createProjectContent(project.id, now), { id: view, title: 'Cart', kind: 'screen' }, now);
  const content = addVersion(screen, { id: version, viewId: view, label: 'Cart detail', origin: 'imported',
    capture: { route: '/private-cart', viewport: { w: 375, h: 812, dpr: 1 } } }, now);
  await records.putDocument(PROJECTS_KEY_ROOT + contentKey(project.id), toJson(content));
  const prefs = new Map<string, string>();
  const resume = createProjectResume({ getItem: key => prefs.get(key) ?? null, setItem: (key, value) => { prefs.set(key, value); } });
  const reopen = () => createDesignWorkspace(records, {}, { createDiscovery: () => createSampleDiscovery(), resume }).projectsFor(shell);
  return { resume, project, prefs, host, reopen };
}

test('Continue restores an exact selection in the gallery without launching or writing content', async () => {
  const { resume, project, prefs, host, reopen } = await fixture();
  const first = await reopen();
  first.openProject(project.id);
  first.select(view, version);
  first.backToGallery();
  first.dispose();
  assert.equal(resume.has(shell.id), true);
  assert.equal(resume.has('other-workspace'), false);
  assert.doesNotMatch(JSON.stringify([...prefs]), /private-cart|Unpublished|Cart detail/);
  host.calls.length = 0;
  const next = await reopen();
  const { session } = next.getSnapshot();
  assert.equal(session.screen, 'gallery');
  assert.deepEqual(resume.verifiedProject(next), { id: project.id, name: project.name });
  assert.deepEqual(memoryFor(session, project.id).selection, { viewId: view, versionId: version });
  assert.equal(host.calls.some(call => call.route === 'doc.put'), false);
  next.dispose();
});

test('an unavailable project or stale version cannot become a different selection', async () => {
  const { resume, project, prefs, reopen } = await fixture();
  const key = 'hq.design.continue.v1:' + shell.id;
  prefs.set(key, JSON.stringify({ project: 'removed', view, version }));
  const missing = await reopen();
  assert.equal(resume.verifiedProject(missing), null);
  missing.dispose();
  prefs.set(key, JSON.stringify({ project: project.id, view, version: 'missing-version' }));
  const next = await reopen();
  assert.deepEqual(memoryFor(next.getSnapshot().session, project.id).selection, { viewId: view, versionId: null });
  next.dispose();
  for (const raw of ['{', '{}', '{"project":"x","view":null,"version":"other"}', ' '.repeat(3000)]) {
    prefs.set(key, raw);
    assert.equal(resume.has(shell.id), false);
  }
});

test('board camera, focus and selection stay local to the saved project even when storage fails', async () => {
  const { resume } = await fixture();
  const position = { camera: { x: 12, y: 18, zoom: 0.6 }, selection: ['card'], focusId: 'card' };
  resume.saveBoard('one', position);
  assert.deepEqual(resume.board('one'), position);
  assert.equal(resume.board('two'), undefined);
  const unavailable = createProjectResume({ getItem: () => null, setItem: () => { throw Error('Quota'); } });
  unavailable.saveBoard('one', position);
  assert.equal(unavailable.board('one'), undefined);
});
