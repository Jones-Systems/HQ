// Builds the synthetic committed-Git corpus: the checked-in fixture text under ../fixtures/corpus becomes one bare
// repository per namespace with a single commit (fixed identity and dates, isolated Git config), plus a few non-page
// tree entries. The tests then read it only through the core's committed-object adapter. Synthetic content only.

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { WikiNamespace } from '../../contract/src/index.ts';
import { createBareRepo, git } from '../../core/test/bare-repo.ts';

export { FIXED_EPOCH } from '../../core/test/bare-repo.ts';

export const CORPUS_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'fixtures', 'corpus');
export const REMOTE = 'https://example.invalid/synthetic/wiki.git';
export const FIXED_ISO = '2026-01-02T03:04:05Z';
export const CLOCK_MS = Date.UTC(2026, 0, 3, 4, 5, 6, 250);

export interface TreeFile {
  readonly path: string;
  readonly content: Uint8Array;
  readonly mode: '100644' | '120000';
}

/** Every regular file below `dir`, as `/`-separated paths relative to it, sorted. */
export function readFixtureTree(dir: string): TreeFile[] {
  const files: TreeFile[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current).sort()) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else files.push({ path: relative(dir, full).split(sep).join('/'), content: readFileSync(full), mode: '100644' });
    }
  };
  walk(dir);
  return files;
}

export interface CommittedRepo {
  readonly gitDir: string;
  readonly commit: string;
}

/** One bare repository with a single commit on `main`. `gitlinks` are submodule-style entries with made-up ids. */
export function commitRepo(root: string, name: string, files: readonly TreeFile[], gitlinks: readonly string[] = []): CommittedRepo {
  const { gitDir, commit } = createBareRepo(root, name, { files, gitlinks, remote: REMOTE, message: 'synthetic fixture' });
  return { gitDir, commit };
}

export interface SyntheticCorpus {
  readonly repos: Readonly<Record<WikiNamespace, CommittedRepo>>;
  /** Data-only source profiles, one per namespace, pointing at the committed repositories. */
  readonly profiles: readonly Record<string, unknown>[];
}

/** Both namespaces: `bl` at the repository root, `appdev` under `rootPrefix: notes`. */
export function buildCorpus(root: string): SyntheticCorpus {
  const blFiles = readFixtureTree(join(CORPUS_ROOT, 'bl'));
  // Non-page tree entries the adapter must skip: a symlink (never followed) and a submodule-style link.
  blFiles.push({ path: 'link-to-index.md', content: Buffer.from('index.md'), mode: '120000' });
  blFiles.push({ path: 'assets/diagram.bin', content: Buffer.from([0, 1, 2, 3]), mode: '100644' });
  const bl = commitRepo(root, 'bl', blFiles, ['vendor/submodule']);
  const appdev = commitRepo(root, 'appdev', readFixtureTree(join(CORPUS_ROOT, 'appdev')));
  const common = { expectedRemote: REMOTE, ref: 'main', pageExtensions: ['.md'], fieldMappings: { title: 'title', aliases: ['aliases'], topics: ['tags'], relationships: ['related'] } };
  return {
    repos: { bl, appdev },
    profiles: [
      { namespace: 'bl', gitDir: bl.gitDir, rootPrefix: '', topicMode: 'field', ...common },
      { namespace: 'appdev', gitDir: appdev.gitDir, rootPrefix: 'notes', topicMode: 'directory', ...common },
    ],
  };
}

/** Move `main` to a new commit with the same tree (a later commit for the host to discover). Returns the new commit id. */
export function advanceMain(gitDir: string, message: string): string {
  const [parent, tree] = git([`--git-dir=${gitDir}`, 'rev-parse', 'refs/heads/main', 'refs/heads/main^{tree}']).split('\n');
  const commit = git([`--git-dir=${gitDir}`, '-c', 'core.fsync=none', 'commit-tree', tree as string, '-p', parent as string, '-m', message]);
  git([`--git-dir=${gitDir}`, '-c', 'core.fsync=none', 'update-ref', 'refs/heads/main', commit, parent as string]);
  return commit;
}

/** `git rev-parse` of `main`, as an independent check of what the host pinned. */
export function mainOf(gitDir: string): string {
  return git([`--git-dir=${gitDir}`, 'rev-parse', 'refs/heads/main']);
}
