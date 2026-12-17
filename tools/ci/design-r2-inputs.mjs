import { execFileSync } from 'node:child_process';
import { existsSync, globSync, lstatSync, readFileSync, readdirSync, readlinkSync } from 'node:fs';
import { isBuiltin } from 'node:module';
import { availableParallelism } from 'node:os';
import path from 'node:path';
import { commandsFor, commandSlotPlan, resolveConcurrency } from './design-sections.mjs';
import { sha256 } from './design-r2-wire.mjs';

const sourceFile = /\.[cm]?[jt]sx?$/;
const json = bytes => JSON.parse(bytes.toString('utf8').replace(
  /"(?:\\.|[^"\\])*"|\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,
  token => token.startsWith('"') ? token : '',
).replace(/("(?:\\.|[^"\\])*")|,\s*(?=[}\]])/g, (_, string) => string ?? ''));

const envKeys = [
  'CI', 'GITHUB_ACTIONS', 'NODE_ENV', 'NODE_OPTIONS', 'NODE_PATH', 'NODE_EXTRA_CA_CERTS',
  'TZ', 'LANG', 'LC_ALL', 'LC_CTYPE', 'FORCE_COLOR', 'NO_COLOR', 'TERM', 'TERM_PROGRAM',
  'ELECTRON_SKIP_BINARY_DOWNLOAD', 'UV_THREADPOOL_SIZE', 'VITEST_MAX_WORKERS',
];
const excluded = new Set(['.git', 'node_modules', '.t3']);
// CI uses fixed, checked-in inputs, the GitHub runner image, and locked npm
// packages. Builtins that can read unbounded ambient inputs need fresh tests.
const ambient = /^(?:process|fs(?:\/promises)?|child_process|module|worker_threads|vm|cluster|http2?|https|net|tls|dns(?:\/promises)?|dgram|repl|sqlite|wasi)$/;

export function runtimeIdentity(env = process.env) {
  const npm = execFileSync('npm', ['--version'], { encoding: 'utf8', timeout: 4000 }).trim();
  return {
    node: process.versions.node, npm, platform: process.platform, arch: process.arch,
    runnerOS: env.RUNNER_OS ?? null, cores: availableParallelism(),
    environment: sha256(JSON.stringify(envKeys.map(key => [key, env[key] ?? null]))),
  };
}

export function sectionInputs(section, row, concurrency) {
  const [id, dir, , node, , , vitest] = row.split('|');
  if (id !== section.id || dir !== section.dir) throw new Error('inventory row mismatch');
  const files = glob => glob === '-' ? [] : globSync(`${dir}/${glob}`).sort();
  const nodeFiles = files(node);
  const vitestFiles = files(vitest);
  if ((node !== '-' && !nodeFiles.length) || (vitest !== '-' && !vitestFiles.length)) {
    throw new Error('empty test file list');
  }
  return {
    row, nodeFiles, vitestFiles,
    commands: commandsFor(section).map(command => commandSlotPlan(section, command, concurrency).command),
    cwd: '.',
  };
}

function walk(node, visit, parent) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) walk(item, visit, parent);
  } else if (typeof node.type === 'string') {
    visit(node, parent);
    for (const child of Object.values(node)) walk(child, visit, node);
  }
}

function literal(node) {
  if (node?.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node?.type === 'TemplateLiteral' && !node.expressions.length) return node.quasis[0].value.cooked;
  throw new Error('unresolved dynamic workspace input');
}

function property(node) {
  return node.computed ? literal(node.property) : node.property?.name;
}

function sourceEdges(file, bytes, parse, resolve, configPath, compileOnly) {
  const source = bytes.toString('utf8');
  const { program, errors } = parse(file, source);
  if (errors.length) throw new Error('unparsed source');
  for (const match of source.matchAll(/^\s*\/\/\/\s*<reference\s+(path|types)=["']([^"']+)["']/gm)) {
    resolve(match[1] === 'path' ? './' + match[2] : match[2]);
  }
  const readers = new Map();
  const runnerPaths = new Set();
  const pathJoins = new Set();
  if (!compileOnly) for (const declaration of program.body) {
    const source = declaration.source?.value?.replace(/^node:/, '');
    if (declaration.type !== 'ImportDeclaration' || declaration.importKind === 'type') continue;
    if (source === 'path') {
      for (const spec of declaration.specifiers) {
        if (spec.imported?.name === 'join') pathJoins.add(spec.local.name);
      }
    }
    if (!['fs', 'fs/promises'].includes(source)) continue;
    for (const spec of declaration.specifiers) {
      if (spec.importKind === 'type') continue;
      if (!['readFileSync', 'readFile', 'existsSync', 'statSync', 'lstatSync', 'readdirSync', 'readdir'].includes(spec.imported?.name)) {
        throw new Error('unresolved filesystem capability');
      }
      readers.set(spec.local.name, spec.local);
    }
  }
  function meta(node, name) {
    return node?.type === 'MemberExpression' && node.object.type === 'MetaProperty' && property(node) === name;
  }
  function readPath(node) {
    if (node?.type === 'NewExpression' && node.callee.name === 'URL' && meta(node.arguments[1], 'url')) {
      resolve(literal(node.arguments[0]), false, true);
      return;
    }
    if (node?.type === 'CallExpression' && pathJoins.has(node.callee.name) && meta(node.arguments[0], 'dirname')) {
      const parts = node.arguments.slice(1).map(literal);
      if (parts.some(part => path.isAbsolute(part))) throw new Error('unresolved absolute filesystem input');
      resolve(path.join(...parts), false, true);
      return;
    }
    throw new Error('unresolved filesystem path');
  }
  walk(program, (node, parent) => {
    if (['ImportDeclaration', 'ExportNamedDeclaration', 'ExportAllDeclaration', 'ImportExpression'].includes(node.type) && node.source) {
      const imported = node.source.value?.replace(/^node:/, '');
      const checkedReader = node.type === 'ImportDeclaration' && ['fs', 'fs/promises'].includes(imported)
        && node.specifiers.length > 0;
      if (!checkedReader && !(compileOnly && node.type === 'ImportExpression' && node.source.type !== 'Literal')) {
        resolve(literal(node.source));
      }
    }
    if (node.type === 'TSImportType') {
      let argument = node.source ?? node.argument;
      if (argument?.type === 'TSLiteralType') argument = argument.literal;
      resolve(literal(argument));
    }
    if (compileOnly) return;
    if (node.type === 'Identifier' && readers.has(node.name) && node !== readers.get(node.name)
      && !(parent?.type === 'ImportSpecifier' && parent.imported === node)) {
      if (parent?.type !== 'CallExpression' || parent.callee !== node) throw new Error('unresolved filesystem reader');
      readPath(parent.arguments[0]);
    }
    if (node.type === 'ImportAttribute' && node.key?.name !== 'type') throw new Error('unsupported import attribute');
    if (node.type === 'Identifier' && ['require', 'eval', 'Function', 'fetch', 'WebSocket', 'XMLHttpRequest', 'Worker', 'Deno', 'Bun'].includes(node.name)) {
      // A static CommonJS require is handled below. DOM option keys and TS
      // types do not import code, but unknown uses remain conservatively fresh.
      if (!(node.name === 'require' && parent?.type === 'CallExpression' && parent.callee === node)
        && !(['Property', 'MethodDefinition', 'TSMethodSignature', 'TSPropertySignature'].includes(parent?.type)
          && parent.key === node && !parent.computed)
        && !(parent?.type === 'MemberExpression' && parent.property === node && !parent.computed && parent.object.type !== 'Identifier')) {
        throw new Error(`unresolved capability ${node.name}`);
      }
    }
    if (node.type === 'CallExpression' && node.callee?.name === 'require') resolve(literal(node.arguments[0]));
    if (node.type === 'CallExpression' && node.callee?.type === 'MemberExpression'
      && ['vi', 'jest'].includes(node.callee.object.name)
      && ['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'].includes(property(node.callee))) {
      const target = node.arguments[0];
      if (target?.type !== 'ImportExpression') resolve(literal(target));
    }
    if (node.type === 'CallExpression' && node.callee?.type === 'MemberExpression'
      && node.callee.object.type === 'MetaProperty') {
      if (property(node.callee) !== 'glob') throw new Error('unsupported import.meta call');
      const patterns = node.arguments[0]?.type === 'ArrayExpression' ? node.arguments[0].elements : [node.arguments[0]];
      for (const pattern of patterns) resolve(literal(pattern), true);
    }
    if (node.type === 'NewExpression' && node.callee?.name === 'URL' && !runnerPaths.has(node) && meta(node.arguments[1], 'url')) {
      resolve(literal(node.arguments[0]), false, true, false);
    }
    if (node.type === 'MemberExpression' && node.object.type === 'MetaProperty' && property(node) === 'env') {
      throw new Error('unresolved import.meta.env');
    }
    if (node.type === 'Identifier' && node.name === 'process'
      && !(parent?.type === 'MemberExpression' && parent.object === node)) throw new Error('unresolved process reference');
    if (node.type === 'MemberExpression' && node.object.name === 'process') {
      const key = property(node);
      if (key === 'env' && (parent?.type !== 'MemberExpression' || parent.object !== node || !envKeys.includes(property(parent)))) {
        throw new Error('unresolved process environment');
      }
      if (!['env', 'cwd', 'platform', 'arch', 'version', 'versions', 'exit', 'exitCode'].includes(key)) {
        throw new Error('unresolved process capability');
      }
    }
    if (node.type === 'Property' && configPath) {
      const key = node.key.name ?? node.key.value;
      if (['root', 'cacheDir'].includes(key)) {
        const expression = node.value.type === 'CallExpression' && node.value.callee.name === 'fileURLToPath'
          ? node.value.arguments[0] : null;
        if (expression?.type === 'NewExpression' && expression.callee.name === 'URL' && meta(expression.arguments[1], 'url')) {
          configPath(literal(expression.arguments[0]), key);
          runnerPaths.add(expression);
        } else if (key !== 'root' || !meta(node.value, 'dirname')) throw new Error('unresolved runner root or cache path');
      }
      if (['setupFiles', 'globalSetup'].includes(key)) {
        const items = node.value.type === 'ArrayExpression' ? node.value.elements : [node.value];
        for (const entry of items) configPath(literal(entry));
      }
      if (['alias', 'projects', 'workspace', 'plugins', 'envDir', 'publicDir', 'deps', 'resolve'].includes(key)) {
        throw new Error(`unresolved runner configuration ${key}`);
      }
    }
  });
}

export async function fingerprintSections(sections, env, { parse, runtime = runtimeIdentity(env) } = {}) {
  parse ??= (await import('rolldown/utils')).parseSync;
  const rows = new Map((env.HQD_INVENTORY ?? '').split('\n').map(row => [row.split('|')[0], row]));
  const entries = new Map();
  function entry(file) {
    if (!entries.has(file)) {
      const parent = path.dirname(file);
      if (path.isAbsolute(file) || file === '..' || file.startsWith('../')
        || (parent !== '.' && entry(parent).type !== 'dir')) throw new Error('input outside a real workspace directory');
      const stat = lstatSync(file);
      const type = stat.isSymbolicLink() ? 'link' : stat.isDirectory() ? 'dir' : stat.isFile() ? 'file' : 'special';
      const bytes = type === 'file' ? readFileSync(file) : null;
      const target = type === 'link' ? readlinkSync(file) : null;
      entries.set(file, { type, bytes, record: [file, type, stat.mode, target, bytes && sha256(bytes)] });
    }
    return entries.get(file);
  }
  function configJson(file) {
    const info = entry(path.normalize(file));
    if (info.type !== 'file') throw new Error('unresolved configuration file');
    return json(info.bytes);
  }
  const workspace = new Map();
  const rootManifest = configJson('package.json');
  for (const pattern of rootManifest.workspaces ?? []) {
    if (path.isAbsolute(pattern) || pattern.split('/').includes('..')) throw new Error('workspace pattern outside checkout');
    for (const dir of globSync(pattern)) {
      const manifest = configJson(path.join(dir, 'package.json'));
      if (!manifest.name || workspace.has(manifest.name)) throw new Error('ambiguous npm workspace');
      workspace.set(manifest.name, dir);
    }
  }
  const packages = configJson('package-lock.json').packages;
  const results = {};
  for (const section of sections) {
    if (section.id === 'preview') continue;
    try {
      if (env.NODE_OPTIONS || env.NODE_PATH || env.NODE_EXTRA_CA_CERTS
        || Object.keys(env).some(key => /^(?:VITE_|VITEST_|TS_NODE_|TSX_)/.test(key) && !envKeys.includes(key))) {
        throw new Error('unresolved runner environment configuration');
      }
      const concurrency = sections.length === 1 ? 1 : resolveConcurrency(env);
      const inputs = sectionInputs(section, rows.get(section.id), concurrency);
      const seen = new Set();
      const examined = new Set();
      const scanned = new Set();
      const compileScanned = new Set();
      const configs = new Set();
      const parentConfigs = new Set();

      function inside(file) {
        const normal = path.normalize(file).replace(/\/$/, '') || '.';
        if (path.isAbsolute(normal) || normal === '..' || normal.startsWith('../') || normal.split('/').some(part => excluded.has(part))) {
          throw new Error('input outside workspace closure');
        }
        return normal;
      }

      function add(file, recursive = true, scan = true) {
        file = inside(file);
        if (path.basename(file).startsWith('.env') || path.basename(file) === '.npmrc') throw new Error('unresolved environment file');
        const info = entry(file);
        seen.add(file);
        for (let parent = path.dirname(file); ; parent = path.dirname(parent)) {
          const tsconfig = path.join(parent, 'tsconfig.json');
          if (existsSync(tsconfig)) parentConfigs.add(tsconfig);
          if (parent === '.') break;
          if (entry(parent).type !== 'dir') throw new Error('unresolved directory alias');
          seen.add(parent);
          const manifest = path.join(parent, 'package.json');
          if (existsSync(manifest) && manifest !== file && !seen.has(manifest)) add(manifest, false, false);
        }
        if (info.type === 'special') throw new Error('special filesystem input');
        if (info.type === 'link') {
          // Follow neither symlink chains nor directory aliases: they can escape
          // the checkout or change the runtime's resolution base.
          throw new Error('unresolved symlink input');
        }
        const directoryVisit = JSON.stringify([file, scan]);
        if (info.type === 'dir' && recursive && !examined.has(directoryVisit)) {
          examined.add(directoryVisit);
          for (const name of readdirSync(file)) {
            if (name === 'node_modules') continue; // covered by the locked npm installation
            if (excluded.has(name)) throw new Error('unresolved ignored input inside dependency');
            add(path.join(file, name), true, scan);
          }
        }
        const visited = scan === 'compile' ? compileScanned : scanned;
        if (info.type !== 'file' || !scan || visited.has(file)) return;
        visited.add(file);
        const dir = path.dirname(file);
        const resolve = (specifier, glob = false, asset = false, recursive = true) => {
          if (glob || asset) {
            if (path.isAbsolute(specifier)) throw new Error('unresolved absolute asset');
            const target = inside(path.join(dir, decodeURI(specifier)));
            if (glob) {
              const matches = globSync(target, { exclude: [...excluded] }).sort();
              if (!matches.length || specifier.startsWith('!')) throw new Error('unresolved workspace glob');
              matches.forEach(match => add(match));
            } else add(target, recursive, false);
            return;
          }
          if (isBuiltin(specifier)) {
            if (scan !== 'compile' && ambient.test(specifier.replace(/^node:/, ''))) throw new Error(`ambient input via ${specifier}`);
            return;
          }
          if (specifier.startsWith('.')) {
            const target = inside(path.join(dir, specifier));
            const extension = path.extname(target);
            const candidates = [target, ...['.ts', '.tsx', '.js', '.jsx', '.mts', '.cts', '.json'].flatMap(ext =>
              [target + ext, target + '/index' + ext, ...(extension ? [target.slice(0, -extension.length) + ext] : [])])];
            const matches = [...new Set(candidates)].filter(existsSync);
            if (!matches.length) throw new Error('unresolved relative import');
            for (const match of matches) add(match, scan !== true || entry(match).type !== 'dir', scan);
            return;
          }
          const name = specifier.split('/').slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
          if (workspace.has(name)) {
            const workspaceDir = workspace.get(name);
            add(workspaceDir, true, false);
            const manifest = configJson(path.join(workspaceDir, 'package.json'));
            const subpath = '.' + specifier.slice(name.length);
            const target = typeof manifest.exports === 'string' && subpath === '.' ? manifest.exports : manifest.exports?.[subpath];
            // Inspect every condition, since TypeScript, Node and Vite use different ones.
            const visitTarget = value => {
              if (typeof value === 'string' && value.startsWith('./') && !value.includes('*')) {
                add(path.join(workspaceDir, value), true, scan);
              } else if (value && typeof value === 'object') {
                Object.values(value).forEach(visitTarget);
              } else throw new Error('unresolved workspace export');
            };
            visitTarget(target);
          } else if (!Object.hasOwn(packages, 'node_modules/' + name) || packages['node_modules/' + name].link) {
            throw new Error('unresolved bare import');
          }
        };
        if (sourceFile.test(file)) {
          try {
            sourceEdges(file, info.bytes, parse, resolve, file === section.vitestConfig && scan !== 'compile'
              ? (spec, key) => {
                const vitestRoot = rows.get(section.id).split('|')[5] === 'cone' ? section.dir : '.';
                if (key === 'root') {
                  if (path.normalize(path.join(dir, spec)).replace(/\/$/, '') !== vitestRoot) throw new Error('runner root differs from inventory');
                } else if (key === 'cacheDir') {
                  if (!path.normalize(path.join(dir, spec)).startsWith('.t3/cache/')) throw new Error('unresolved runner cache path');
                } else add(path.join(vitestRoot, spec));
              }
              : undefined, scan === 'compile');
          } catch (error) {
            if (!error.inputFile) error.inputFile = file;
            throw error;
          }
        }
        if (file.endsWith('.css')) {
          for (const match of info.bytes.toString('utf8').matchAll(/(?:url\(\s*|@import\s+)['"]?([^'"\s)]+)/g)) {
            if (!match[1].startsWith('data:') && !match[1].startsWith('#')) {
              const value = match[1].split(/[?#]/)[0];
              if (value.includes(':')) throw new Error('external stylesheet asset');
              if (match[0].startsWith('@import') && !value.startsWith('.')) resolve('./' + value);
              else if (value.endsWith('.css') && !value.startsWith('/')) resolve('./' + value);
              else resolve(value, false, true);
            }
          }
        }
      }

      function config(file, expand, stack = new Set()) {
        file = inside(file);
        if (stack.has(file)) throw new Error('recursive tsconfig');
        add(file, false, false);
        const data = configJson(file);
        const options = data.compilerOptions ?? {};
        if (['plugins', 'paths', 'baseUrl', 'typeRoots', 'rootDirs', 'moduleSuffixes'].some(key => Object.hasOwn(options, key))) {
          throw new Error('unresolved tsconfig resolution option');
        }
        const dir = path.dirname(file);
        let includes;
        let files;
        for (const value of [data.extends ?? []].flat()) {
          if (!value.startsWith('.')) throw new Error('unresolved tsconfig extends');
          const target = path.join(dir, value.endsWith('.json') ? value : value + '.json');
          const inherited = config(target, expand, new Set([...stack, file]));
          includes = inherited.includes ?? includes;
          files = inherited.files ?? files;
        }
        if (!expand) return {};
        for (const { path: value } of data.references ?? []) {
          const target = inside(path.join(dir, value));
          includeConfig(target.endsWith('.json') ? target : path.join(target, 'tsconfig.json'));
        }
        return {
          includes: data.include?.map(value => inside(path.join(dir, value))) ?? includes,
          files: data.files?.map(value => inside(path.join(dir, value))) ?? files,
        };
      }

      function includeConfig(file) {
        if (configs.has(file)) return;
        configs.add(file);
        const { includes, files } = config(file, true);
        for (const file of files ?? []) add(file, true, 'compile');
        for (const spec of includes ?? (files ? [] : [path.dirname(file)])) {
          if (!/[?*\[]/.test(spec)) add(spec, true, 'compile');
          else globSync(spec, { exclude: [...excluded] }).forEach(match => {
            if (sourceFile.test(match)) add(match, true, 'compile');
          });
        }
      }

      for (const file of ['package.json', 'package-lock.json', ...globSync('tsconfig*.json'), ...globSync('vitest.config.*'),
        '.github/workflows/design-sections.yml', 'tools/ci/design-sections.mjs', ...globSync('tools/ci/design-r2-*.mjs'),
        ...[...workspace.values()].map(dir => `${dir}/package.json`),
        ...globSync('.env*'), ...globSync('.npmrc')]) add(file, false, false);
      if (existsSync('public')) add('public', true, false);
      for (let dir = path.dirname(section.dir); dir !== '.'; dir = path.dirname(dir)) {
        add(dir, false, false);
        if (existsSync(path.join(dir, 'package.json'))) add(path.join(dir, 'package.json'));
      }
      add(section.dir, true, false);
      for (const file of [...inputs.nodeFiles, ...inputs.vitestFiles, section.vitestConfig].filter(Boolean)) add(file);
      includeConfig(path.join(section.dir, 'tsconfig.json'));
      // Imported files can use another cone's compiler settings. Hash those
      // configs and their bases without adding the other cone's source set.
      for (const file of parentConfigs) {
        if (!configs.has(file)) config(file, false);
      }
      if (section.viteBuild) throw new Error('unresolved Vite build inputs');
      results[section.id] = {
        digest: sha256(JSON.stringify([runtime, inputs, [...seen].sort().map(file => entry(file).record)])),
        nodeFiles: inputs.nodeFiles,
        vitestFiles: inputs.vitestFiles,
      };
    } catch (error) {
      // Details come from local source and aid maintenance. They never cross into the
      // manifest or into the step with network credentials.
      console.log(`Design cache: ${section.id} runs fresh (${error.message}${error.inputFile ? ` in ${error.inputFile}` : ''}).`);
    }
  }
  return { runtime, cones: results };
}
