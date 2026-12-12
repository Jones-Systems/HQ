import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Node } from '@oxc-project/types';
import { parseAst } from 'rolldown/parseAst';
import { expect, it } from 'vitest';

const repo = fileURLToPath(new URL('../../../../', import.meta.url));
const records = join(repo, 'apps/desktop/electron/hq-records');
const generated = new Set(['node_modules', '.git', 'dist', 'dist-electron', 'dist-design-host', 'dist-wiki-host', 'coverage', '.cache']);
const sourceExtension = /\.(?:[cm]?[jt]sx?|html|vue|svelte)$/u;
const testExtension = /\.(?:test|spec)\.[cm]?[jt]sx?$/u;
// Exact lexical pre-filter: a file outside `hq-records/` can only import from `hq-records` if it is markup,
// contains `hq-records` (allowing regex-common identity escapes `\-`, `\d`, `\s`), uses an escape that can
// decode to a letter/path character in `hq-records`/`require` or split a string across lines, or contains any
// `require` reference or dynamic `import(...)` / `import.{defer,source}(...)` call (which allow `+` concatenation).
const ASCII_PATH_HEX = '(?:2[d-fD-F]|4[1-9a-fA-F]|5[0-9aA]|6[1-9a-fA-F]|7[0-9aA])';
const RECORDS_ESCAPE = new RegExp(`\\\\(?:u00${ASCII_PATH_HEX}|u\\{0*${ASCII_PATH_HEX}\\}|x${ASCII_PATH_HEX}|(?:0?5[5-7]|1[0-7][0-7])|[\\r\\n\\u2028\\u2029]|[hqeco])`);
const REQUIRE_TOKEN = /\brequire\b/;
const DYNAMIC_IMPORT = /\bimport\s*(?:\(|\/\*|\/\/|<!--|-->|\.\s*(?:defer|source|\/\*|\/\/|<!--|-->))/;
function mayImportRecords(path: string, source: string): boolean {
  return path.startsWith(records + sep)
    || /\.(?:html|vue|svelte)$/u.test(path)
    || source.includes('hq-records')
    || /hq\\?-recor\\?d\\?s/.test(source)
    || RECORDS_ESCAPE.test(source)
    || REQUIRE_TOKEN.test(source)
    || DYNAMIC_IMPORT.test(source);
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    if (entry.isSymbolicLink() || generated.has(entry.name)) return [];
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return entry.isFile() && sourceExtension.test(entry.name) && !testExtension.test(entry.name) ? [path] : [];
  });
}

// TypeScript 7's root export is version metadata, not the legacy compiler API.
// Vite's locked Rolldown dependency already supplies a JS/TS parser.
function parseSource(path: string, source: string) {
  const lang = /\.d\.[cm]?ts$/u.test(path) ? 'dts'
    : /\.[cm]?tsx?$/u.test(path) ? (path.endsWith('x') ? 'tsx' : 'ts') : 'jsx';
  return parseAst(source, { lang, sourceType: 'unambiguous' }, path);
}

function staticText(node: Node): string | null {
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateLiteral' && node.expressions.length === 0) return node.quasis[0].value.cooked;
  if (node.type === 'ParenthesizedExpression') return staticText(node.expression);
  if (node.type === 'BinaryExpression' && node.operator === '+') {
    const left = staticText(node.left), right = staticText(node.right);
    return left !== null && right !== null ? left + right : null;
  }
  return null;
}

function importSpecifiers(path: string, source: string): string[] {
  if (/\.(?:html|vue|svelte)$/u.test(path)) {
    return [...source.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/giu)].flatMap(script => {
      const src = /\bsrc\s*=\s*["']([^"']+)["']/iu.exec(script[1]);
      return [...(src ? [src[1]] : []), ...importSpecifiers(`${path}.ts`, script[2])];
    });
  }
  const file = parseSource(path, source);
  const specifiers: string[] = [];
  function add(node: Node | null | undefined) {
    if (node) { const value = staticText(node); if (value !== null) specifiers.push(value); }
  }
  function isNode(value: unknown): value is Node {
    return value !== null && typeof value === 'object' && 'type' in value && typeof value.type === 'string';
  }
  function visit(node: Node) {
    if (node.type === 'ImportDeclaration' || node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration'
      || node.type === 'ImportExpression' || node.type === 'TSImportType') add(node.source);
    if (node.type === 'TSExternalModuleReference') add(node.expression);
    if (node.type === 'CallExpression') {
      const callee = node.callee;
      if ((callee.type === 'Identifier' && callee.name === 'require')
        || (callee.type === 'MemberExpression' && !callee.computed && callee.property.type === 'Identifier'
          && (callee.property.name === 'require'
            || (callee.object.type === 'Identifier' && callee.object.name === 'require' && callee.property.name === 'resolve')))) add(node.arguments[0]);
    }
    for (const key in node) {
      const value = (node as unknown as Record<string, unknown>)[key];
      if (Array.isArray(value)) { for (let i = 0; i < value.length; i++) if (isNode(value[i])) visit(value[i]); }
      else if (isNode(value)) visit(value);
    }
  }
  visit(file);
  return specifiers;
}

function isRecordsImport(path: string, specifier: string): boolean {
  if (/(?:^|[/\\])hq-records(?:[/\\]|$)/u.test(specifier)) return true;
  if (!specifier.startsWith('.')) return false;
  const target = resolve(dirname(path), specifier);
  const within = relative(records, target);
  return within === '' || (!within.startsWith('..') && !within.startsWith('/'));
}

function permittedReceiptImport(path: string, specifier: string): boolean {
  return path === join(repo, 'apps/desktop/electron/capture-receipts.ts')
    && specifier === './hq-records/capture-receipt-persist-service.js';
}

function expectInertTopLevel(path: string, source: string) {
  for (const exported of parseSource(path, source).body) {
    const statement = exported.type === 'ExportNamedDeclaration' ? exported.declaration : exported;
    expect(statement?.type).not.toBe('ExpressionStatement');
    if (statement?.type === 'VariableDeclaration') for (const declaration of statement.declarations) {
      if (!declaration.init) continue;
      expect(declaration.init.type).not.toBe('NewExpression');
      if (declaration.init.type === 'CallExpression') {
        expect(relative(records, path)).toBe('write-fence.ts');
        expect(source.slice(declaration.init.callee.start, declaration.init.callee.end)).toBe('Object.freeze');
      }
    }
  }
}

it('recognizes static, re-export, dynamic, CommonJS and type imports without mistaking ordinary strings for imports', () => {
  const imports = importSpecifiers('fixture.ts', [
    "import { x } from './hq-records/canonical.js';",
    "export * from './hq-records/keys.js';",
    "import('./hq-records/projects-registry.js');",
    'import(`./hq-records/write-fence.js`);',
    "require('./hq-' + 'records/adoption-classifier.js');",
    "module.require('./hq-records/canonical.js');",
    "require.resolve('./hq-records/keys.js');",
    "import c = require('./hq-records/canonical.js');",
    "type C = import('./hq-records/canonical.js').Digest;",
    "const documentation = 'hq-records/canonical.js';",
    'const example = "import(\'./hq-records/string.js\')";',
    "const template = `require('./hq-records/template.js')`;",
    "const pattern = /import('hq-records')/;",
    "// import './hq-records/comment.js';",
    "/* export * from './hq-records/block-comment.js'; */",
  ].join('\n'));
  expect(imports).toHaveLength(9);
  expect(imports.every(specifier => isRecordsImport(join(repo, 'apps/fixture.ts'), specifier))).toBe(true);
  expect(isRecordsImport(join(repo, 'apps/fixture.ts'), './unrelated.js')).toBe(false);
  expect(importSpecifiers('fixture.html', '<script type="module" src="./hq-records/keys.js"></script><script>import("./hq-records/canonical.js")</script>'))
    .toEqual(['./hq-records/keys.js', './hq-records/canonical.js']);
  expect(importSpecifiers('fixture.ts', [
    "import type { Digest } from './hq-records/canonical.js';",
    "export { type Digest } from './hq-records/canonical.js';",
    "require(('./hq-' + ('records/keys.js')));",
  ].join('\n'))).toEqual(['./hq-records/canonical.js', './hq-records/canonical.js', './hq-records/keys.js']);
  expect(importSpecifiers('fixture.tsx', 'const view = <div title="hq-records/text.js">{import("./hq-records/keys.js")}</div>;'))
    .toEqual(['./hq-records/keys.js']);
  for (const planted of [
    "import { x } from './hq-\\u0072ecords/canonical.js';",
    "import { x } from './hq-\\u{72}ecords/canonical.js';",
    "import { x } from './hq-\\x72ecords/canonical.js';",
    "import { x } from './hq-\\162ecords/canonical.js';",
    "import { x } from './\\hq-records/canonical.js';",
    "import { x } from './hq\\-recor\\d\\s/canonical.js';",
    "import { x } from './hq-\\\nrecords/canonical.js';",
    "const mod = requ\\u0069re('./hq-' + 'records/canonical.js');",
    "const mod = import/* comment */('./hq-' + 'records/canonical.js');",
    "const m = import\n--> comment\n('./hq-' + 'records/keys.js');",
    "const mod = import.defer('./hq-' + 'records/keys.js');",
    "const mod = import.\n--> comment\ndefer('./hq-' + 'records/keys.js');",
    "const mod = require/* comment */.resolve('./hq-' + 'records/keys.js');",
    "const mod = (require)('./hq-' + 'records/keys.js');",
    "const mod = require?.('./hq-' + 'records/keys.js');",
    "const mod = require<unknown>('./hq-' + 'records/keys.js');",
    "const mod = module?.require?.('./hq-' + 'records/canonical.js');",
    "const mod = require.resolve?.('./hq-' + 'records/keys.js');",
    "const mod = (require.resolve)('./hq-' + 'records/keys.js');",
  ]) {
    expect(mayImportRecords(join(repo, 'apps/fixture.ts'), planted), planted).toBe(true);
    expect(importSpecifiers('fixture.ts', planted).some(specifier => isRecordsImport(join(repo, 'apps/fixture.ts'), specifier)), planted).toBe(true);
  }
});

it('admits only the exact capture receipt composition importer under apps, modules or packages', () => {
  const violations: string[] = [];
  const files = ['apps', 'modules', 'packages'].flatMap(root => sourceFiles(join(repo, root)));
  expect(files.length).toBeGreaterThan(0);
  for (const path of files) {
    if (dirname(path) === records) continue;
    const source = readFileSync(path, 'utf8');
    if (!mayImportRecords(path, source)) continue;
    for (const specifier of importSpecifiers(path, source)) {
      if (isRecordsImport(path, specifier) && !permittedReceiptImport(path, specifier)) violations.push(`${relative(repo, path)} -> ${specifier}`);
    }
  }
  expect(violations).toEqual([]);
});

it('does not extend the receipt import exception to another importer, contract or spelling', () => {
  const path = join(repo, 'apps/desktop/electron/capture-receipts.ts');
  const specifier = './hq-records/capture-receipt-persist-service.js';
  expect(permittedReceiptImport(path, specifier)).toBe(true);
  for (const other of ['main.ts', 'design-host.ts', 'preview/host.ts', 'capture-receipts.tsx']) {
    expect(permittedReceiptImport(join(repo, 'apps/desktop/electron', other), specifier)).toBe(false);
  }
  for (const other of ['./hq-records/capture-evidence.js', './hq-records/keys.js', './hq-records/../hq-records/capture-receipt-persist-service.js', './hq-records/capture-receipt-persist-service', './hq-records/capture-receipt-persist-service.ts']) {
    expect(isRecordsImport(path, other)).toBe(true);
    expect(permittedReceiptImport(path, other)).toBe(false);
  }
  expectInertTopLevel(path, readFileSync(path, 'utf8'));
  expect(() => expectInertTopLevel(path, 'export const persister = createCaptureReceiptPersistService({ backing });')).toThrow();
});

it('permits only local contract imports and node:crypto, with no host/store construction on import', () => {
  expect(() => expectInertTopLevel(join(records, 'canonical.ts'), 'openStore();')).toThrow();
  expect(() => expectInertTopLevel(join(records, 'canonical.ts'), 'export const store = new Store();')).toThrow();
  expect(() => expectInertTopLevel(join(records, 'canonical.ts'), 'export const plan = Object.freeze([]);')).toThrow();
  expect(() => expectInertTopLevel(join(records, 'write-fence.ts'), 'export const store = createStore();')).toThrow();
  expectInertTopLevel(join(records, 'write-fence.ts'), 'export const plan = Object.freeze([]);');
  const files = sourceFiles(records);
  expect(files.map(path => relative(records, path)).sort()).toEqual([
    'adoption-classifier.ts', 'adoption-preflight-service.ts', 'canonical.ts', 'capture-accept-service.ts', 'capture-evidence.ts', 'capture-receipt-persist-service.ts', 'capture-receipt-read-service.ts', 'keys.ts', 'projects-registry-service.ts', 'projects-registry.ts', 'write-fence.ts',
  ]);
  for (const path of files) {
    const source = readFileSync(path, 'utf8');
    for (const specifier of importSpecifiers(path, source)) {
      expect(specifier).toMatch(/^(?:node:crypto|\.\/(?:canonical|keys|projects-registry|adoption-classifier|write-fence|capture-evidence)\.js)$/u);
    }
    expectInertTopLevel(path, source);
  }
});
