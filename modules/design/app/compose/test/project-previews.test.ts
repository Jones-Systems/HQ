import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createMemoryTransport } from '../sample/memory-transport.ts';
import { createProjectPreviews, previewAddress } from '../project-previews.ts';
import { catalogProject, interactiveTarget } from '../runtime-ports.ts';
import { registerProject } from '../screen-versions.ts';

async function fixture() {
  const records = createBridgeWorkspaceDocuments(createMemoryTransport().transport);
  const project = await registerProject(records, 'one', 'Studio');
  const other = await registerProject(records, 'two', 'Studio');
  return { records, project, other, sites: createProjectPreviews(records) };
}

describe('project websites', () => {
  it('accepts HTTPS and loopback and keeps credentials, search strings and scripted fragments out of saved addresses', () => {
    assert.equal(previewAddress(' https://EXAMPLE.org '), 'https://example.org/');
    assert.equal(previewAddress('http://[::1]:8080/#/start'), 'http://[::1]:8080/#/start');
    assert.equal(previewAddress('http://localhost:8080/'), 'http://localhost:8080/');
    for (const value of ['file:///tmp/demo', 'http://example.org', 'https://login:secret@example.org',
      'https://example.org/?token=x', 'https://example.org/#token=abc', 'https://ex\nample.org/', 'https://example.org/\\path',
      'https://example.org/' + 'a'.repeat(2048)]) assert.equal(previewAddress(value), null);
  });

  it('restores by project ID, even with identical titles and addresses, and survives a disconnected catalog', async () => {
    const { sites, records, project, other } = await fixture();
    const address = 'https://example.org/shop/';
    const first = await sites.save(project, address, 'a01', null);
    await sites.save(other, address, '', first.revision);
    const reopened = createProjectPreviews(records, { async list() { throw Error('offline'); } });
    const [a, b] = await reopened.list();
    assert.deepEqual(catalogProject(a!), { id: project.id, name: project.name });
    assert.deepEqual(catalogProject(b!), { id: other.id, name: other.name });
    assert.notEqual(a!.entry.sourceProjectId, b!.entry.sourceProjectId);
    assert.deepEqual(interactiveTarget(a!), { url: address, kind: 'website' });
    assert.equal(a!.entry.revision, 'a01');
    assert.equal(b!.entry.revision, undefined);
    const revision = await reopened.read();
    await assert.rejects(sites.save(project, null, '', first.revision), /changed/);
    await sites.save(project, null, '', revision.revision);
    assert.deepEqual(await reopened.list(), [b]);
  });

  it('retains the source across revision updates and retires stale bookmarks when the address changes', async () => {
    const { project, sites } = await fixture();
    await assert.rejects(sites.save({ ...project, id: 'missing' }, 'https://example.org/', '', null));
    await assert.rejects(sites.save(project, 'https://example.org/', 'bad value', null));
    const first = await sites.save(project, 'https://example.org/', 'a', null);
    const second = await sites.save(project, 'https://example.org', 'b', first.revision);
    const third = await sites.save(project, 'https://example.org/other', 'b', second.revision);
    assert.equal(first.links[0]!.id, second.links[0]!.id);
    assert.notEqual(second.links[0]!.id, third.links[0]!.id);
  });
});
