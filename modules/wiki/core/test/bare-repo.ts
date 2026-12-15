// Real, single-commit repositories for the synthetic Wiki fixtures. The caller owns the scratch root.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const FIXED_EPOCH = 1767323045; // 2026-01-02T03:04:05Z
export const REMOTE = 'https://example.invalid/synthetic/wiki.git';

export interface RepoFile {
  readonly path: string;
  readonly content: string | Uint8Array;
  readonly mode?: '100644' | '100755' | '120000';
}

export interface RepoOptions {
  readonly files: readonly RepoFile[];
  readonly message?: string;
  readonly remote?: string | null;
  readonly branch?: string;
  /** Submodule-style gitlink entries (mode 160000) with a made-up commit id. */
  readonly gitlinks?: readonly string[];
}

export interface SyntheticRepo {
  readonly gitDir: string;
  readonly commit: string;
  readonly tree: string;
}

export function isolatedGitEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  return {
    PATH: process.env['PATH'] ?? '',
    HOME: '/nonexistent',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
    GIT_AUTHOR_NAME: 'Synthetic Author',
    GIT_AUTHOR_EMAIL: 'author@example.invalid',
    GIT_COMMITTER_NAME: 'Synthetic Committer',
    GIT_COMMITTER_EMAIL: 'committer@example.invalid',
    GIT_AUTHOR_DATE: `${FIXED_EPOCH} +0000`,
    GIT_COMMITTER_DATE: `${FIXED_EPOCH} +0000`,
    ...extra,
  };
}

export function git(args: readonly string[], input?: Uint8Array): string {
  return execFileSync('git', [...args], { env: isolatedGitEnv(), encoding: 'utf8', ...(input === undefined ? {} : { input }) }).trim();
}

/** Import the whole tree in one Git process, including binary blobs, symlinks and missing gitlink targets. */
export function createBareRepo(root: string, name: string, options: RepoOptions): SyntheticRepo {
  const gitDir = join(root, `${name}.git`);
  const dir = `--git-dir=${gitDir}`;
  const ref = `refs/heads/${options.branch ?? 'main'}`;
  if (/[\0\r\n]/.test(ref)) throw new Error('Invalid fixture branch');
  mkdirSync(join(gitDir, 'objects'), { recursive: true });
  mkdirSync(join(gitDir, 'refs', 'heads'), { recursive: true });
  writeFileSync(join(gitDir, 'HEAD'), 'ref: refs/heads/main\n');
  const remote = options.remote === null ? null : (options.remote ?? REMOTE);
  const needsGitConfig = remote !== null && /[\s"\\]/.test(remote);
  writeFileSync(
    join(gitDir, 'config'),
    `[core]\n\trepositoryformatversion = 0\n\tfilemode = true\n\tbare = true\n${remote !== null && !needsGitConfig ? `[remote "origin"]\n\turl = ${remote}\n` : ''}`,
  );
  if (needsGitConfig) git([dir, 'config', 'remote.origin.url', remote]);

  const env = isolatedGitEnv();
  const chunks: Uint8Array[] = [];
  const line = (text: string) => chunks.push(Buffer.from(`${text}\n`));
  // Lengths are byte counts. The following LF is a protocol separator, never part of the blob.
  const data = (content: string | Uint8Array) => {
    const bytes = typeof content === 'string' ? Buffer.from(content) : content;
    line(`data ${bytes.byteLength}`);
    chunks.push(bytes);
    line('');
  };
  line(`commit ${ref}`);
  line(`author ${env.GIT_AUTHOR_NAME} <${env.GIT_AUTHOR_EMAIL}> ${env.GIT_AUTHOR_DATE}`);
  line(`committer ${env.GIT_COMMITTER_NAME} <${env.GIT_COMMITTER_EMAIL}> ${env.GIT_COMMITTER_DATE}`);
  data(`${options.message ?? 'synthetic'}\n`);
  for (const file of options.files) {
    line(`M ${file.mode ?? '100644'} inline ${JSON.stringify(file.path)}`);
    data(file.content);
  }
  for (const path of options.gitlinks ?? []) line(`M 160000 ${'c'.repeat(40)} ${JSON.stringify(path)}`);
  line('done');
  // Keep one uncompressed pack without fsync per disposable scratch fixture.
  git([dir, '-c', 'core.fsync=none', '-c', 'core.compression=0', '-c', 'fastimport.unpackLimit=0', 'fast-import', '--quiet', '--done', '--depth=0'], Buffer.concat(chunks));

  const [commit, tree] = git([dir, 'rev-parse', ref, `${ref}^{tree}`]).split('\n');
  if (!commit || !tree) throw new Error('Missing fixture commit or tree');
  return { gitDir, commit, tree };
}
