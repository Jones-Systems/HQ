// Phase 1 reproductions (uncommitted). Each test fails on origin/main 44199ee for the reason in its name.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { after, before, describe, test } from 'node:test';
import { createMemoryIndexStore, createNodeGitObjectSource, createWikiHost } from '../src/index.ts';
import { blocks, parse, show } from './md-helpers.ts';
import { createScratch, type Scratch } from './scratch.ts';
import { REMOTE, clock, createBareRepo, isolatedGitEnv, memoryHost, must, profileFor } from './support.ts';

let scratch: Scratch;
before(() => { scratch = createScratch('hardening'); });
after(() => scratch.cleanup());

describe('wiki-missing-objects', () => {
  test('a blobless partial clone is not reported as a ready, empty wiki', async () => {
    const origin = createBareRepo(scratch.root, 'origin', { files: [{ path: 'a.md', content: '# A' }, { path: 'b.md', content: '# B' }] });
    const partial = join(scratch.root, 'partial.git');
    execFileSync('git', [`--git-dir=${origin.gitDir}`, 'config', 'uploadpack.allowFilter', 'true']);
    execFileSync('git', ['clone', '-q', '--bare', '--filter=blob:none', `file://${origin.gitDir}`, partial], { env: isolatedGitEnv() });
    execFileSync('git', [`--git-dir=${partial}`, 'config', 'remote.origin.url', REMOTE]);
    const profile = profileFor('bl', { gitDir: partial });
    const source = createNodeGitObjectSource(profile);
    try {
      const host = createWikiHost({ profiles: [profile], sources: { bl: source }, store: createMemoryIndexStore(), clock });
      const status = must(await host.refresh());
      const entry = status.namespaces[0]!;
      assert.notDeepEqual([entry.state, entry.pageCount], ['ready', 0]);
    } finally { await source.close(); }
  });
  test('a tree with one missing blob does not silently drop that page from a ready index', async () => {
    const repo = createBareRepo(scratch.root, 'gone', { files: [{ path: 'a.md', content: '# A' }, { path: 'b.md', content: '# B' }] });
    // Rebuild the object store without b.md's blob, as an interrupted copy or a pruned alternate leaves it.
    const env = isolatedGitEnv();
    const dir = `--git-dir=${repo.gitDir}`;
    const missing = execFileSync('git', [dir, 'rev-parse', 'main:b.md'], { env, encoding: 'utf8' }).trim();
    const ids = execFileSync('git', [dir, 'rev-list', '--objects', '--no-object-names', 'main'], { env, encoding: 'utf8' }).split('\n').filter((id) => id !== '' && id !== missing);
    const broken = createBareRepo(scratch.root, 'broken', { files: [{ path: 'z.md', content: '# Z' }] });
    const pack = execFileSync('git', [dir, 'pack-objects', '--stdout', '-q'], { env, input: `${ids.join('\n')}\n` });
    execFileSync('git', [`--git-dir=${broken.gitDir}`, 'unpack-objects', '-q'], { env, input: pack });
    execFileSync('git', [`--git-dir=${broken.gitDir}`, 'update-ref', 'refs/heads/main', repo.commit], { env });
    const profile = profileFor('bl', { gitDir: broken.gitDir });
    const source = createNodeGitObjectSource(profile);
    try {
      const host = createWikiHost({ profiles: [profile], sources: { bl: source }, store: createMemoryIndexStore(), clock });
      const entry = must(await host.refresh()).namespaces[0]!;
      assert.notDeepEqual([entry.state, entry.pageCount], ['ready', 1]);
    } finally { await source.close(); }
  });
});

describe('wiki-table-escapes', () => {
  test('GFM: an escaped pipe in a table cell is a pipe for code spans and wiki links', () => {
    assert.equal(show('| a |\n| - |\n| `x\\|y` |'), 'table(-)["a" / `x|y`]');
    assert.deepEqual(parse('| a |\n| - |\n| [[Retry Policy\\|retries]] |').links.map((l) => l.link), [{ kind: 'wiki', target: 'Retry Policy' }]);
  });
  test('an aliased wiki link in a table resolves and gives its target a backlink', async () => {
    const { host } = memoryHost({ bl: { 'index.md': '# Index\n\n| Page |\n| --- |\n| [[Retry Policy\\|retries]] |', 'retry.md': '# Retry Policy' } });
    must(await host.refresh());
    const page = must(await host.service.getPage({ key: { namespace: 'bl', path: 'index.md' } }));
    assert.deepEqual(page.outLinks.map((l) => l.target), [{ kind: 'page', key: { namespace: 'bl', path: 'retry.md' } }]);
    assert.equal(must(await host.service.getBacklinks({ key: { namespace: 'bl', path: 'retry.md' } })).total, 1);
  });
});

describe('wiki-table-after-paragraph', () => {
  test('GFM: a table directly under a paragraph line is a table', () => {
    assert.equal(show('The options are:\n| A | B |\n| --- | --- |\n| 1 | 2 |'), 'p["The options are:"] table(-,-)["A" | "B" / "1" | "2"]');
  });
});
void blocks;
