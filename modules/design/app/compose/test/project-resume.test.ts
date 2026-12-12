import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addView, addVersion, createProjectContent } from '../../../projects/src/content.ts';
import { versionId, viewId } from '../../../projects/src/ids.ts';
import { contentKey } from '../../../projects/src/repository.ts';
import { memoryFor } from '../../../projects/src/session.ts';
import { PROJECTS_KEY_ROOT, toJson } from '../../storage/index.ts';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createSampleDiscovery } from '../bridged-discovery.ts';
import { SAMPLE_TAG } from '../labels.ts';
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
  return { resume, project, prefs, host, reopen, records, content };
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
  resume.saveBoard('one', { ...position, camera: { ...position.camera, zoom: 0 } });
  resume.saveBoard('one', { ...position, selection: ['https://example.test/private'] });
  assert.deepEqual(resume.board('one'), position);
  const unavailable = createProjectResume({ getItem: () => null, setItem: () => { throw Error('Quota'); } });
  unavailable.saveBoard('one', position);
  assert.equal(unavailable.board('one'), undefined);
});

test('A → B → restart → A restores the older version, loads real counts and keeps B independent', async () => {
  const { records, content, project, prefs, host, reopen } = await fixture();
  const other = await registerProject(records, 'other', project.name);
  const second = versionId('later');
  const changed = addVersion(content, { id: second, viewId: view, label: 'Later', origin: 'imported',
    capture: { ...content.versions[0]!.capture, sourceRevision: 'build-2' } }, now);
  await records.putDocument(PROJECTS_KEY_ROOT + contentKey(project.id), toJson(changed));
  await records.putDocument(PROJECTS_KEY_ROOT + contentKey(other.id), toJson({ ...changed, projectId: other.id }));
  const first = await reopen();
  first.openProject(project.id);
  first.select(view, version);
  first.setDetailFilters({ query: 'never remember this' });
  first.backToGallery();
  first.openProject(other.id);
  first.select(view, second);
  first.dispose();

  host.calls.length = 0;
  const next = await reopen();
  const snapshot = next.getSnapshot();
  assert.equal(snapshot.session.screen, 'gallery');
  assert.equal(snapshot.session.activeProjectId, other.id);
  assert.equal(snapshot.summaries.get(other.id)?.viewCount, 1);
  assert.equal(snapshot.summaries.get(other.id)?.versionCount, 2);
  assert.equal(snapshot.summaries.get(other.id)?.cover, undefined);
  assert.equal(snapshot.summaries.has(project.id), false, 'inactive history does not read every project on startup');
  next.openProject(project.id);
  await next.refreshContent(project.id);
  assert.deepEqual(memoryFor(next.getSnapshot().session, project.id).selection, { viewId: view, versionId: version });
  next.backToGallery();
  next.dispose();

  const again = await reopen();
  assert.equal(again.getSnapshot().session.activeProjectId, project.id);
  assert.equal(memoryFor(again.getSnapshot().session, project.id).selection.versionId, version);
  again.openProject(other.id);
  await again.refreshContent(other.id);
  assert.equal(memoryFor(again.getSnapshot().session, other.id).selection.versionId, second);
  assert.equal(host.calls.some(call => call.route === 'doc.put'), false);
  assert.doesNotMatch(JSON.stringify([...prefs]), /never remember|private-cart|Unpublished|build-2/);
  again.dispose();
});

test('a prior project is restored lazily and never overrides an explicit choice during load', async () => {
  const { project, records, reopen } = await fixture();
  const other = await registerProject(records, 'other', project.name);
  const first = await reopen();
  first.openProject(project.id);
  first.select(view, version);
  first.openProject(other.id);
  first.dispose();
  const next = await reopen();
  next.openProject(project.id);
  next.select(view, null);
  await next.refreshContent(project.id);
  assert.deepEqual(memoryFor(next.getSnapshot().session, project.id).selection, { viewId: view, versionId: null });
  next.dispose();
});

test('history is bounded, ignores duplicate and malformed entries and retains the old single-point format', async () => {
  const { prefs, records, project, reopen } = await fixture();
  const ids = [project.id];
  for (let i = 0; i < 17; i++) ids.push((await registerProject(records, 'id-' + i, 'Same name')).id);
  const first = await reopen();
  for (const id of ids) first.openProject(id);
  first.dispose();
  const history = 'hq.design.continue-history.v1:' + shell.id;
  const recent: { project: string }[] = JSON.parse(prefs.get(history)!);
  assert.deepEqual(recent.map(item => item.project), ids.slice(-16).reverse());
  assert.deepEqual(JSON.parse(prefs.get('hq.design.continue.v1:' + shell.id)!),
    { project: ids.at(-1), view: null, version: null });
  const point = { project: project.id, view, version };
  for (const raw of [[point, point], [{ ...point, extra: 'private' }], Array(17).fill(point)]) {
    prefs.set(history, JSON.stringify(raw));
    const next = await reopen();
    next.openProject(project.id);
    await next.refreshContent(project.id);
    assert.equal(memoryFor(next.getSnapshot().session, project.id).selection.versionId, null);
    next.select(viewId('https://example.test/private'), version);
    assert.doesNotMatch(JSON.stringify([...prefs]), /private/);
    next.dispose();
    prefs.set('hq.design.continue.v1:' + shell.id, JSON.stringify({ project: ids.at(-1), view: null, version: null }));
  }
});

test('fake and sample workspaces cannot consume or overwrite a durable Continue choice', async () => {
  const { project, records, resume, prefs } = await fixture();
  const key = 'hq.design.continue.v1:' + shell.id;
  const value = JSON.stringify({ project: project.id, view, version });
  prefs.set(key, value);
  assert.equal(createDesignWorkspace(null, {}, { resume }).resume, undefined);
  const sample = createDesignWorkspace(records, {}, { resume, storageTag: SAMPLE_TAG, createDiscovery: createSampleDiscovery });
  assert.equal(sample.resume, undefined);
  const controller = await sample.projectsFor(shell);
  assert.equal(controller.getSnapshot().session.activeProjectId, null);
  controller.openProject(project.id);
  controller.select(view, null);
  assert.deepEqual([...prefs], [[key, value]]);
  controller.dispose();
});
