import fs from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { files, folderBuild, pngSize } from './studio.mjs';

const { checkDirectory, child, entries, inspect, readTarget, Refusal, segment, selectedRoot,
  STUDIO_BUILD_LIMITS: limits } = files;
const usage = [
  'node tools/studio-builds/produce.mjs --project DIR --input DIR --build-id ID [--revision REV]',
  'Read direct PNGs and optional manifest.json from --input. Use a new ID for each build.',
  'Supply the captured revision with --revision or sourceRevision in manifest.json.',
].join('\n');

class BuildError extends Error {}

function directoryPath(value) {
  if (typeof value !== 'string' || !value.trim() || value.split(sep).includes('..')) {
    throw new BuildError('Specify existing --project and --input directories without traversal.');
  }
  return resolve(value);
}

async function readMetadata(input, budget) {
  const target = await inspect(input, ['manifest.json'], limits.metadataBytes, budget);
  const bytes = await readTarget(target);
  try {
    const value = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  } catch { /* Report a fixed diagnostic, never fragments of the input. */ }
  throw new BuildError('Expected a UTF-8 JSON object in manifest.json.');
}

async function prepare(input, project, sourceRevision) {
  const budget = { ...limits };
  const contents = await entries(input, budget);
  const names = contents.filter(entry => !entry.name.startsWith('.') && /\.png$/i.test(entry.name))
    .map(entry => entry.name);
  if (!names.length) throw new BuildError('No visible PNGs directly inside --input.');
  if (names.length >= limits.files) throw new BuildError('Too many PNGs. Reserve one file for manifest.json.');
  const metadata = contents.some(entry => entry.name === 'manifest.json') ? await readMetadata(input, budget) : {};
  if (sourceRevision !== undefined) {
    if (metadata.sourceRevision !== undefined && metadata.sourceRevision !== sourceRevision) {
      throw new BuildError('--revision disagrees with sourceRevision in manifest.json.');
    }
    metadata.sourceRevision = sourceRevision;
  }
  if (metadata.sourceRevision === undefined) {
    throw new BuildError('Supply --revision or sourceRevision in manifest.json for feedback.');
  }

  // A route must not disclose either designated folder. Only carry validated
  // display fields forward, never the reader's internal paths or extra keys.
  folderBuild(names, input.path, metadata);
  const build = folderBuild(names, project.path, metadata);
  const manifest = Buffer.from(JSON.stringify({
    schema: 'hq.studio-build/v1', title: build.title, sourceRevision: build.sourceRevision,
    screens: build.screens.map(({ key, title, route, viewport }, order) =>
      ({ file: key, title, route, viewport, order })),
  }) + '\n');
  if (manifest.length > limits.metadataBytes) throw new BuildError('Generated manifest.json exceeds the metadata limit.');
  budget.totalBytes = Math.min(budget.totalBytes, limits.totalBytes - manifest.length);
  const targets = [];
  for (const name of names) targets.push(await inspect(input, [name], limits.pngBytes, budget));
  return { manifest, targets, revision: build.sourceRevision };
}

async function ensureChild(parent, name) {
  await checkDirectory(parent);
  try { await fs.mkdir(join(parent.path, name), { mode: 0o700 }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  return child(parent, name);
}

async function requireAbsent(destination) {
  try { await fs.lstat(destination); }
  catch (error) {
    if (error.code === 'ENOENT') return;
    throw error;
  }
  throw new BuildError('Build ID already exists. Use a new --build-id.');
}

async function writeNew(stage, created, name, bytes) {
  await checkDirectory(stage);
  const handle = await fs.open(join(stage.path, name), 'wx', 0o600);
  try {
    const initial = await handle.stat({ bigint: true });
    created.set(name, initial);
    if (!initial.isFile() || initial.nlink !== 1n) throw new Refusal('changed');
    await checkDirectory(stage);
    await handle.writeFile(bytes);
    const written = await handle.stat({ bigint: true });
    if (written.size !== BigInt(bytes.length)) throw new Refusal('changed');
    created.set(name, written);
  } finally {
    await handle.close();
  }
}

async function checkOwned(stage, name, stat) {
  await checkDirectory(stage);
  const current = await fs.lstat(join(stage.path, name), { bigint: true });
  if (!current.isFile() || current.nlink !== 1n || current.dev !== stat.dev || current.ino !== stat.ino
    || current.birthtimeNs !== stat.birthtimeNs) throw new Refusal('changed');
  return current;
}

async function discardStage(stage, created) {
  for (const [name, stat] of created) {
    await checkOwned(stage, name, stat);
    await fs.unlink(join(stage.path, name));
  }
  await checkDirectory(stage);
  await fs.rmdir(stage.path);
}

async function publish(builds, buildId, prepared) {
  const destination = join(builds.path, buildId);
  await checkDirectory(builds);
  await requireAbsent(destination);
  await checkDirectory(builds);
  const path = await fs.mkdtemp(join(builds.path, '.pending-'));
  const stage = { ...await selectedRoot(path), parent: builds };
  const created = new Map();
  try {
    // Count the hidden stage as the one slot the published build will use.
    await entries(builds, { ...limits });
    for (const target of prepared.targets) {
      const bytes = await readTarget(target);
      try { pngSize(bytes); }
      catch (error) { throw new BuildError(`${target.name} failed PNG validation (${files.issueOf(error)}).`); }
      await writeNew(stage, created, target.name, bytes);
    }
    await writeNew(stage, created, 'manifest.json', prepared.manifest);
    const contents = await entries(stage, { ...limits });
    if (contents.length !== created.size || contents.some(entry => !created.has(entry.name))) throw new Refusal('changed');
    for (const [name, stat] of created) {
      const current = await checkOwned(stage, name, stat);
      if (current.size !== stat.size || current.ctimeNs !== stat.ctimeNs || current.mtimeNs !== stat.mtimeNs) {
        throw new Refusal('changed');
      }
    }
    await checkDirectory(stage);
    await requireAbsent(destination);
    // A competing producer always publishes a nonempty directory, which a
    // directory rename cannot replace. Until this point Studio ignores us.
    await fs.rename(stage.path, destination);
  } catch (error) {
    try { await discardStage(stage, created); }
    catch { throw new BuildError(`${diagnostic(error)} Hidden staging files may remain. Check the project.`); }
    throw error;
  }
}

function diagnostic(error) {
  if (error instanceof BuildError) return error.message;
  if (error instanceof Refusal) {
    if (error.issue === 'invalid-metadata') return 'Invalid manifest.json fields or source revision (invalid-metadata).';
    if (error.issue === 'missing-file') return 'A manifest.json entry has no matching PNG (missing-file).';
    return `Studio rejected the build (${error.issue}).`;
  }
  if (error.code === 'EEXIST' || error.code === 'ENOTEMPTY') return 'Destination exists. Use a new build ID.';
  return `Check the selected folders and permissions (${error.code ?? 'I/O error'}).`;
}

/** Publish one immutable build from a finished capture directory. */
export async function produceBuild({ project, input, buildId, sourceRevision }) {
  if (typeof buildId !== 'string' || !segment(buildId)) throw new BuildError('Expected a safe --build-id folder name.');
  try {
    const root = await selectedRoot(directoryPath(project));
    const source = await selectedRoot(directoryPath(input));
    const prepared = await prepare(source, root, sourceRevision);
    const hq = await ensureChild(root, '.hq');
    const builds = await ensureChild(hq, 'builds');
    await publish(builds, buildId, prepared);
    return { buildId, sourceRevision: prepared.revision, screens: prepared.targets.length };
  } catch (error) {
    throw new BuildError(diagnostic(error));
  }
}

export async function run(args) {
  const string = { type: 'string' };
  let options;
  try {
    const { values, tokens } = parseArgs({ args, tokens: true, options: {
      project: string, input: string, 'build-id': string, revision: string,
    } });
    if (tokens.length !== Object.keys(values).length) throw new BuildError(usage);
    options = { project: values.project, input: values.input, buildId: values['build-id'], sourceRevision: values.revision };
  } catch { throw new BuildError(usage); }
  return produceBuild(options);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === '--help') console.log(usage);
  else {
    try { console.log(JSON.stringify(await run(args))); }
    catch (error) {
      console.error('Studio build failed. ' + diagnostic(error));
      process.exitCode = 1;
    }
  }
}
