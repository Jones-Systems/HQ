import { appendFile, mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export const SYNTHETIC_REMOTE = 'https://example.invalid/synthetic/wiki.git';
export async function createWikiCorpus(runtime, repo, profile) {
  const root = join(runtime.root, 'wiki-corpus');
  await mkdir(root);
  const env = { PATH: process.env.PATH, HOME: root, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0', GIT_AUTHOR_NAME: 'Synthetic Author', GIT_AUTHOR_EMAIL: 'author@example.invalid',
    GIT_COMMITTER_NAME: 'Synthetic Committer', GIT_COMMITTER_EMAIL: 'committer@example.invalid',
    GIT_AUTHOR_DATE: '1767323045 +0000', GIT_COMMITTER_DATE: '1767323045 +0000' };
  const git = async (args, input) => {
    const child = runtime.spawn('git', args, { cwd: root, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let output = '', diagnostic = '';
    child.stdout.on('data', chunk => { output = (output + chunk).slice(-65536); });
    child.stderr.on('data', chunk => { diagnostic = (diagnostic + chunk).slice(-4096); });
    child.stdin.on('error', () => {});
    child.stdin.end(input);
    await child.done;
    await runtime.stop(child);
    if (child.launchError || child.exitCode !== 0) throw new Error(`Synthetic Git failed: ${diagnostic}`, { cause: child.launchError });
    return output.trim();
  };
  const sources = [], commits = {};
  const quotePath = value => '"' + value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';
  async function collectFiles(directory, prefix = '') {
    const out = [];
    for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(directory, entry.name);
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) out.push(...await collectFiles(full, rel));
      else if (entry.isFile()) out.push({ rel, bytes: await readFile(full) });
      else throw new Error('Synthetic source contains unsupported file type');
    }
    return out;
  }
  const built = await Promise.all(['bl', 'appdev'].map(async namespace => {
    const gitDir = join(root, `${namespace}.git`);
    const files = await collectFiles(join(repo, 'modules/wiki/app/fixtures/corpus', namespace));
    await git(['init', '--bare', '--quiet', '--initial-branch=main', gitDir]);
    // Inert provenance metadata required by the landed reader; never contacted.
    await appendFile(join(gitDir, 'config'), `[remote "origin"]\n\turl = ${SYNTHETIC_REMOTE}\n`);
    const message = Buffer.from('synthetic acceptance corpus\n');
    const chunks = [Buffer.from(
      'commit refs/heads/main\n' +
      'author Synthetic Author <author@example.invalid> 1767323045 +0000\n' +
      'committer Synthetic Committer <committer@example.invalid> 1767323045 +0000\n' +
      `data ${message.length}\n`,
    ), message, Buffer.from('\n')];
    for (const { rel, bytes } of files) {
      chunks.push(Buffer.from(`M 100644 inline ${quotePath(rel)}\ndata ${bytes.length}\n`), bytes, Buffer.from('\n'));
    }
    chunks.push(Buffer.from('done\n'));
    await git([`--git-dir=${gitDir}`, 'fast-import', '--quiet', '--done'], Buffer.concat(chunks));
    const commit = (await readFile(join(gitDir, 'refs/heads/main'), 'utf8')).trim();
    return {
      namespace, commit,
      source: { namespace, gitDir, expectedRemote: SYNTHETIC_REMOTE, ref: 'main',
        rootPrefix: namespace === 'bl' ? '' : 'notes', topicMode: namespace === 'bl' ? 'field' : 'directory',
        pageExtensions: ['.md'], fieldMappings: { title: 'title', aliases: ['aliases'], topics: ['tags'], relationships: ['related'] } },
    };
  }));
  for (const { namespace, commit, source } of built) {
    commits[namespace] = commit;
    sources.push(source);
  }
  await mkdir(join(profile, 'wiki'), { recursive: true });
  await writeFile(join(profile, 'wiki/config.json'), JSON.stringify({ version: 1, sources }));
  const absent = new Set();
  async function setAvailable(namespace, available) {
    if (!['bl', 'appdev'].includes(namespace) || typeof available !== 'boolean') throw new Error('Invalid synthetic Wiki control');
    const source = join(root, `${namespace}.git`), parked = join(root, `${namespace}.parked`);
    if (available && absent.has(namespace)) { await rename(parked, source); absent.delete(namespace); }
    if (!available && !absent.has(namespace)) { await rename(source, parked); absent.add(namespace); }
  }
  runtime.own('restore synthetic Wiki repositories', async () => {
    for (const namespace of [...absent]) await setAvailable(namespace, true);
  });
  return { commits, sources, setAvailable };
}
