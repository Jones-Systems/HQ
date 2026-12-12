'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { sourceDigest, epochFor, inspectRegistry, filesUnder } = require('../compatibility.cjs');
const { withOwnedDirectory } = require('../owned-directory.cjs');
const { ELECTRON_VERSION } = require('../identity.cjs');

const scratch = path.resolve(__dirname, '../.scratch');
function setup(root) {
  fs.mkdirSync(path.join(root, 'apps'), { recursive: true }); fs.mkdirSync(path.join(root, 'modules')); fs.mkdirSync(path.join(root, 'packages'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ name: 'hq', productName: 'HQ', devDependencies: { electron: ELECTRON_VERSION } }));
  const stores = ['profile-binding', 'wiki', 'sources-catalog', 'design-store-compare', 'jones-profiles-credentials', 'service-config', 'renderer-storage'].map(id => {
    const file = `apps/${id}.ts`;
    fs.writeFileSync(path.join(root, file), `export const schema = '${id}/v1';`);
    return { id, roots: [file], sha256: sourceDigest(root, [file]).digest };
  });
  return { schemaVersion: 1, identity: { packageName: 'hq', appName: 'HQ', bundleId: 'org.jones-systems.hq.local', electronMajor: 44 }, profileLayouts: { userData: 'installation-record.userData/v1', sessionData: 'installation-record.sessionData/v1' }, stores, nonProfileSources: [] };
}

test('persisted source drift fails until reviewed registry changes also change the epoch', async () => {
  await withOwnedDirectory(scratch, 'epoch-', async root => {
    const registry = setup(root);
    const before = inspectRegistry(root, registry).compatibilityEpoch;
    fs.appendFileSync(path.join(root, 'apps/wiki.ts'), '\nexport const configSchema = 2;');
    assert.throws(() => inspectRegistry(root, registry), /Compatibility source drift.*wiki/);
    registry.stores.find(entry => entry.id === 'wiki').sha256 = sourceDigest(root, ['apps/wiki.ts']).digest;
    const after = inspectRegistry(root, registry).compatibilityEpoch;
    assert.notEqual(after, before);
    assert.equal(after, epochFor(registry));
  });
});

test('new profile writer must register and metadata mismatch cannot silently reuse an epoch', async () => {
  await withOwnedDirectory(scratch, 'writers-', async root => {
    const registry = setup(root);
    fs.writeFileSync(path.join(root, 'apps/new-store.ts'), 'writeFile(userData, value);');
    assert.throws(() => inspectRegistry(root, registry), /Register new profile writers.*new-store/);
    registry.stores[1].roots.push('apps/new-store.ts');
    registry.stores[1].sha256 = sourceDigest(root, registry.stores[1].roots).digest;
    inspectRegistry(root, registry);
    registry.identity.electronMajor = 45;
    assert.throws(() => inspectRegistry(root, registry), /identity changed/);
  });
});

test('profile binding anchors ignore lifecycle-only edits but detect a changed path binding', async () => {
  await withOwnedDirectory(scratch, 'anchors-', async root => {
    const file = 'bootstrap.cjs';
    fs.writeFileSync(path.join(root, file), "app.setPath('userData', record.userData);\nstart();\n");
    const anchors = { [file]: ["app\\.setPath\\('userData', record\\.userData\\)"] };
    const before = sourceDigest(root, [file], anchors).digest;
    fs.appendFileSync(path.join(root, file), 'newLifecycleOperation();\n');
    assert.equal(sourceDigest(root, [file], anchors).digest, before);
    fs.writeFileSync(path.join(root, file), "app.setPath('userData', otherPath);\n");
    assert.throws(() => sourceDigest(root, [file], anchors), /anchor is missing/);
  });
});

test('registry paths stay inside the root, refuse symlinks and skip tests and omitted directories', async () => {
  await withOwnedDirectory(scratch, 'paths-', async root => {
    const inner = path.join(root, 'inner');
    setup(inner);
    fs.writeFileSync(path.join(root, 'outside.ts'), 'export const outside = 1;');
    for (const relative of ['../outside.ts', 'apps/../../outside.ts', 'apps//wiki.ts', '/apps/wiki.ts']) {
      assert.throws(() => filesUnder(inner, relative), /Invalid registry path/, relative);
    }
    fs.symlinkSync(path.join(root, 'outside.ts'), path.join(inner, 'apps/linked.ts'));
    assert.throws(() => filesUnder(inner, 'apps/linked.ts'), /Registry source is a symlink/);
    fs.unlinkSync(path.join(inner, 'apps/linked.ts'));
    const before = sourceDigest(inner, ['apps']);
    fs.writeFileSync(path.join(inner, 'apps/wiki.test.ts'), 'writeFile(userData, value);');
    fs.mkdirSync(path.join(inner, 'apps/node_modules'));
    fs.writeFileSync(path.join(inner, 'apps/node_modules/dependency.ts'), 'writeFile(userData, value);');
    assert.deepEqual(sourceDigest(inner, ['apps']), before);
    fs.mkdirSync(path.join(inner, 'apps/docs'));
    fs.writeFileSync(path.join(inner, 'apps/docs/README.md'), 'no source here');
    assert.throws(() => sourceDigest(inner, ['apps/docs']), /Empty compatibility source registration/);
  });
});

test('registry shape, package identity, layouts, stores and source registrations are each checked on their own', async () => {
  await withOwnedDirectory(scratch, 'shape-', async root => {
    const registry = setup(root);
    const epoch = inspectRegistry(root, registry).compatibilityEpoch;
    const refuses = (changed, message) => assert.throws(() => inspectRegistry(root, changed), message, JSON.stringify(changed).slice(0, 120));
    refuses({ ...registry, schemaVersion: 2 }, /Invalid compatibility registry/);
    refuses({ ...registry, stores: {} }, /Invalid compatibility registry/);
    refuses({ ...registry, nonProfileSources: {} }, /Invalid compatibility registry/);
    refuses({ ...registry, profileLayouts: { ...registry.profileLayouts, userData: 'installation-record.userData/v2' } }, /Unrecognized profile layout/);
    refuses({ ...registry, stores: registry.stores.filter(entry => entry.id !== 'wiki') }, /Missing compatibility store/);
    refuses({ ...registry, stores: [...registry.stores, { ...registry.stores[1] }] }, /Missing compatibility store/);
    const wiki = registry.stores.find(entry => entry.id === 'wiki');
    const withWiki = changes => ({ ...registry, stores: registry.stores.map(entry => entry === wiki ? { ...entry, ...changes } : entry) });
    for (const changes of [{ roots: 'apps/wiki.ts' }, { roots: [] }, { sha256: 'not-a-digest' }]) refuses(withWiki(changes), /Invalid source registration/);
    const extra = { id: 'build-script', roots: ['packages'], sha256: 'f'.repeat(64) };
    fs.writeFileSync(path.join(root, 'packages/build.ts'), 'export const build = 1;');
    extra.sha256 = sourceDigest(root, extra.roots).digest;
    refuses({ ...registry, nonProfileSources: [extra] }, /Non-profile source needs its ownership reason/);
    const reasoned = { ...extra, reason: 'Build-time only; writes no profile data.' };
    assert.equal(inspectRegistry(root, { ...registry, nonProfileSources: [reasoned] }).compatibilityEpoch, epoch);
    refuses({ ...registry, nonProfileSources: [{ ...reasoned, id: '' }] }, /Invalid source registration/);
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    for (const changes of [{ name: 'other' }, { productName: 'Other' }, { devDependencies: { electron: '0.0.1' } }]) {
      fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ ...pkg, ...changes }));
      refuses(registry, /Package identity or pinned Electron version changed/);
    }
  });
});
