#!/usr/bin/env node
// HQ static ratchet: a zero-dependency, comment- and string-aware scan of the
// JS/TS sources under apps/, modules/, packages/ and tools/ for high-signal
// footguns. Zero-tolerance rules always fail; ratcheted rules may only keep or
// lower the exact per-file counts recorded in tools/static-ratchet-baseline.json.
// Raising or moving a ceiling is a deliberate, reviewed hand edit of that file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SCHEMA = 'hq-static-ratchet/v1';
export const SCAN_ROOTS = Object.freeze(['apps', 'modules', 'packages', 'tools']);
export const BASELINE_RELATIVE_PATH = 'tools/static-ratchet-baseline.json';
const DEFAULT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const SOURCE_EXTENSIONS = new Set(['.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts']);
const JSX_EXTENSIONS = new Set(['.jsx', '.tsx']);
// Dependency, build-output and generated/vendored directory names; every
// dot-directory (.git, .t3, .vite, ...) is skipped as well.
const EXCLUDED_DIRECTORIES = new Set(['node_modules', 'dist', 'dist-electron', 'build', 'out', 'coverage',
  'vendor', 'vendored', 'third_party', 'third-party', 'generated', '__generated__']);
const CONFIG_JSON = /^(?:package\.json|tsconfig.*\.json)$/;
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;
const TEST_DIRECTORIES = new Set(['test', 'tests', '__tests__', 'e2e']);

export const RULES = Object.freeze({
  'as-any': { kind: 'ratchet', summary: '`as any` assertion discards type checking' },
  'empty-catch': { kind: 'ratchet', summary: 'empty `catch {}` block silently swallows errors' },
  'eval': { kind: 'ratchet', summary: '`eval(` executes dynamic code' },
  'new-function': { kind: 'ratchet', summary: '`new Function(` compiles dynamic code' },
  'test-skip': { kind: 'ratchet', summary: '`.skip(` disables a test' },
  'test-todo': { kind: 'ratchet', summary: '`.todo(` leaves a test unimplemented' },
  'ts-ignore': { kind: 'ratchet', summary: '`@ts-ignore` suppresses a type error' },
  'ts-nocheck': { kind: 'ratchet', summary: '`@ts-nocheck` disables type checking for a whole file' },
  'duplicate-json-key': { kind: 'zero-tolerance', summary: 'duplicate key in a config/manifest JSON file; the last value silently wins' },
  'invalid-config-json': { kind: 'zero-tolerance', summary: 'config/manifest JSON file cannot be parsed, so it cannot be checked' },
  'pass-with-no-tests': { kind: 'zero-tolerance', summary: '`--passWithNoTests` in a package.json script lets an empty test run pass' },
  'test-only': { kind: 'zero-tolerance', summary: '`.only(` focuses a test run and silently drops every other test' },
});
export const RATCHET_RULES = Object.freeze(Object.keys(RULES).filter(id => RULES[id].kind === 'ratchet').sort());
export const ZERO_TOLERANCE_RULES = Object.freeze(Object.keys(RULES).filter(id => RULES[id].kind === 'zero-tolerance').sort());

const USAGE = `Usage: node tools/static-ratchet.mjs [--check | --update-baseline] [--json] [--root <dir>] [--baseline <file>]

  --check            (default) exit 1 if a zero-tolerance rule fires, a per-file count
                     rises above its baseline ceiling, or a violation appears in a file
                     or rule the baseline does not list
  --update-baseline  lower ceilings to the current counts and drop cleared entries;
                     never raises or adds a ceiling, initializes only a missing baseline
                     or a rule the baseline does not cover yet, and refuses to write
                     while any zero-tolerance finding exists
  --json             deterministic machine-readable report on stdout
  --root <dir>       repository root (default: this checkout)
  --baseline <file>  baseline path (default: <root>/${BASELINE_RELATIVE_PATH})

Exit codes: 0 clean, 1 findings or refusal, 2 usage error, missing or corrupt
baseline, no files scanned, or an unreadable tree.
`;

class UsageError extends Error {}
class BaselineError extends Error {}

const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// ---------------------------------------------------------------------------
// Lexer: separates code tokens from comments, string/template/regex literals
// and JSX text so that rules only ever match real code (or real directives).

const SPACE = new Set([' ', '\t', '\n', '\r', '\v', '\f', '\u00a0', '\ufeff', '\u1680', '\u2000', '\u2001', '\u2002',
  '\u2003', '\u2004', '\u2005', '\u2006', '\u2007', '\u2008', '\u2009', '\u200a', '\u2028', '\u2029', '\u202f', '\u205f', '\u3000']);
const EXPRESSION_KEYWORDS = new Set(['return', 'typeof', 'instanceof', 'in', 'of', 'new', 'delete', 'void', 'throw',
  'case', 'do', 'else', 'yield', 'await']);
const NO_EXPRESSION_AFTER = new Set([')', ']', '++', '--']);
const isLineTerminator = c => c === '\n' || c === '\r' || c === '\u2028' || c === '\u2029';
const isDigit = c => c >= '0' && c <= '9';
const isIdentifierStart = c => c !== undefined && ((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || c === '_' || c === '$'
  || c === '\\' || (c > '\u007f' && !SPACE.has(c)));
const isIdentifierPart = c => isIdentifierStart(c) || isDigit(c);

/**
 * Tokenizes JS/TS(X) source. Returns code tokens ({ type: 'name' | 'punct' |
 * 'literal', value, pos }) and comments ({ pos, bodyStart, bodyEnd, block,
 * before }), where `before` is the index of the first code token after it.
 */
export function lexSource(text, { jsx = false } = {}) {
  const tokens = [];
  const comments = [];
  const n = text.length;
  let i = 0;
  let regionStart = 0;

  function expressionAllowed() {
    if (tokens.length === regionStart) return true;
    const t = tokens[tokens.length - 1];
    if (t.type === 'literal') return false;
    if (t.type === 'name') return EXPRESSION_KEYWORDS.has(t.value);
    return !NO_EXPRESSION_AFTER.has(t.value);
  }
  function skipLineComment() {
    const pos = i;
    i += 2;
    while (i < n && !isLineTerminator(text[i])) i++;
    comments.push({ pos, bodyStart: pos + 2, bodyEnd: i, block: false, before: tokens.length });
  }
  function skipBlockComment() {
    const pos = i;
    const close = text.indexOf('*/', i + 2);
    i = close < 0 ? n : close + 2;
    comments.push({ pos, bodyStart: pos + 2, bodyEnd: close < 0 ? n : close, block: true, before: tokens.length });
  }
  function skipString(quote) {
    i++;
    while (i < n) {
      const c = text[i];
      if (c === '\\') i += 2;
      else if (c === quote) { i++; return; }
      else if (c === '\n' || c === '\r') return; // unterminated: recover at the line end
      else i++;
    }
  }
  function skipTemplate() {
    i++;
    while (i < n) {
      const c = text[i];
      if (c === '\\') i += 2;
      else if (c === '`') { i++; return; }
      else if (c === '$' && text[i + 1] === '{') { i += 2; scanCode(true); }
      else i++;
    }
  }
  function tryRegex() {
    let j = i + 1;
    let inClass = false;
    while (j < n) {
      const c = text[j];
      if (isLineTerminator(c)) return false;
      if (c === '\\') { j += 2; continue; }
      if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if (c === '/' && !inClass) {
        j++;
        while (j < n && isIdentifierPart(text[j])) j++;
        i = j;
        return true;
      }
      j++;
    }
    return false;
  }
  function skipNumber() {
    const hex = text[i] === '0' && (text[i + 1] === 'x' || text[i + 1] === 'X');
    while (i < n) {
      const c = text[i];
      if (isIdentifierPart(c) || c === '.') i++;
      else if ((c === '+' || c === '-') && !hex && (text[i - 1] === 'e' || text[i - 1] === 'E')) i++;
      else break;
    }
  }
  function skipJsxSpace() {
    while (i < n) {
      const c = text[i];
      if (SPACE.has(c)) i++;
      else if (c === '/' && text[i + 1] === '/') skipLineComment();
      else if (c === '/' && text[i + 1] === '*') skipBlockComment();
      else return;
    }
  }
  function readJsxName() {
    const start = i;
    while (i < n && (isIdentifierPart(text[i]) || text[i] === '-' || text[i] === ':' || text[i] === '.')) i++;
    return text.slice(start, i);
  }
  function scanNested() {
    i++;
    return scanCode(true);
  }
  function scanJsxElement() {
    i++;
    skipJsxSpace();
    let name = '';
    if (text[i] === '>') i++;
    else {
      if (!isIdentifierStart(text[i])) return false;
      name = readJsxName();
      skipJsxSpace();
      // `<T,>() =>` and `<T extends U>(...)` are generic arrow functions, not JSX.
      if (text[i] === ',' || (text.startsWith('extends', i) && !isIdentifierPart(text[i + 7]))) return false;
      for (;;) {
        skipJsxSpace();
        const c = text[i];
        if (c === undefined) return false;
        if (c === '/') {
          if (text[i + 1] !== '>') return false;
          i += 2;
          return true;
        }
        if (c === '>') { i++; break; }
        if (c === '{') { if (!scanNested()) return false; continue; }
        if (!isIdentifierStart(c)) return false;
        readJsxName();
        skipJsxSpace();
        if (text[i] !== '=') continue;
        i++;
        skipJsxSpace();
        const v = text[i];
        if (v === '"' || v === "'") {
          const close = text.indexOf(v, i + 1);
          if (close < 0) return false;
          i = close + 1;
        } else if (v === '{') {
          if (!scanNested()) return false;
        } else if (v === '<') {
          if (!scanJsxElement()) return false;
        } else return false;
      }
    }
    for (;;) {
      if (i >= n) return false;
      const c = text[i];
      if (c === '{') {
        if (!scanNested()) return false;
      } else if (c === '<' && text[i + 1] === '/') {
        i += 2;
        skipJsxSpace();
        const closing = text[i] === '>' ? '' : readJsxName();
        skipJsxSpace();
        if (closing !== name || text[i] !== '>') return false;
        i++;
        return true;
      } else if (c === '<') {
        if (!scanJsxElement()) return false;
      } else i++;
    }
  }
  function tryJsx() {
    const start = i;
    const tokenCount = tokens.length;
    const commentCount = comments.length;
    if (scanJsxElement()) {
      tokens.push({ type: 'literal', value: 'jsx', pos: start });
      return true;
    }
    i = start;
    tokens.length = tokenCount;
    comments.length = commentCount;
    return false;
  }
  // Scans code until the end of input or, with `untilBrace`, the `}` closing a
  // template hole or JSX expression container. Returns whether it was closed.
  function scanCode(untilBrace) {
    const outerRegion = regionStart;
    regionStart = tokens.length;
    let depth = 0;
    try {
      while (i < n) {
        const c = text[i];
        const pos = i;
        if (SPACE.has(c)) { i++; continue; }
        if (c === '/') {
          const next = text[i + 1];
          if (next === '/') { skipLineComment(); continue; }
          if (next === '*') { skipBlockComment(); continue; }
          if (expressionAllowed() && tryRegex()) { tokens.push({ type: 'literal', value: 'regex', pos }); continue; }
          tokens.push({ type: 'punct', value: '/', pos });
          i++;
          continue;
        }
        if (c === '"' || c === "'") { skipString(c); tokens.push({ type: 'literal', value: 'string', pos }); continue; }
        if (c === '`') { skipTemplate(); tokens.push({ type: 'literal', value: 'template', pos }); continue; }
        if (c === '#' && pos === 0 && text[1] === '!') { while (i < n && !isLineTerminator(text[i])) i++; continue; }
        if (isDigit(c) || (c === '.' && isDigit(text[i + 1]))) { skipNumber(); tokens.push({ type: 'literal', value: 'number', pos }); continue; }
        if (isIdentifierStart(c)) {
          i++;
          while (i < n && isIdentifierPart(text[i])) i++;
          tokens.push({ type: 'name', value: text.slice(pos, i), pos });
          continue;
        }
        if (c === '<' && jsx && expressionAllowed() && tryJsx()) continue;
        if (c === '{') depth++;
        else if (c === '}') {
          if (depth === 0 && untilBrace) { i++; return true; }
          depth--;
        }
        if ((c === '+' || c === '-') && text[i + 1] === c) {
          tokens.push({ type: 'punct', value: c + c, pos });
          i += 2;
          continue;
        }
        tokens.push({ type: 'punct', value: c, pos });
        i++;
      }
      return false;
    } finally {
      regionStart = outerRegion;
    }
  }

  scanCode(false);
  return { tokens, comments };
}

// ---------------------------------------------------------------------------
// Source rules.

const GLOBAL_OBJECTS = new Set(['window', 'globalThis', 'global', 'self']);
const METHOD_PREFIXES = new Set(['{', ',', ';', '}', 'async', 'static', 'get', 'set', '*']);
const DIRECTIVE = /^[\s/*]*@(ts-ignore|ts-nocheck)(?![\w-])/;
const isPunct = (token, value) => token !== undefined && token.type === 'punct' && token.value === value;
const isName = (token, value) => token !== undefined && token.type === 'name' && token.value === value;

export function isTestFile(relativePath) {
  const parts = relativePath.split('/');
  return TEST_FILE.test(parts[parts.length - 1]) || parts.slice(0, -1).some(part => TEST_DIRECTORIES.has(part));
}

function closingParen(tokens, open) {
  let depth = 0;
  for (let k = open; k < tokens.length; k++) {
    if (isPunct(tokens[k], '(')) depth++;
    else if (isPunct(tokens[k], ')') && --depth === 0) return k;
  }
  return -1;
}

/** Returns findings ({ rule, pos }) for one JS/TS source text, ordered by position. */
export function scanSource(text, relativePath) {
  const { tokens, comments } = lexSource(text, { jsx: JSX_EXTENSIONS.has(path.extname(relativePath)) });
  const testFile = isTestFile(relativePath);
  const commentBefore = new Set(comments.map(comment => comment.before));
  const findings = [];
  for (let k = 0; k < tokens.length; k++) {
    const token = tokens[k];
    if (token.type !== 'name') continue;
    const prev = tokens[k - 1];
    const next = tokens[k + 1];
    const member = isPunct(prev, '.');
    switch (token.value) {
      case 'as':
        if (!member && isName(next, 'any')) findings.push({ rule: 'as-any', pos: token.pos });
        break;
      case 'eval': {
        if (!isPunct(next, '(')) break;
        if (member && !(tokens[k - 2]?.type === 'name' && GLOBAL_OBJECTS.has(tokens[k - 2].value))) break;
        const close = closingParen(tokens, k + 1);
        const definition = !member && (prev === undefined || METHOD_PREFIXES.has(prev.value))
          && (isPunct(tokens[close + 1], '{') || isPunct(tokens[close + 1], ':'));
        if (!definition) findings.push({ rule: 'eval', pos: token.pos });
        break;
      }
      case 'new':
        if (isName(next, 'Function') && isPunct(tokens[k + 2], '(')) findings.push({ rule: 'new-function', pos: token.pos });
        break;
      case 'catch': {
        if (member) break;
        let open = k + 1;
        if (isPunct(tokens[open], '(')) open = closingParen(tokens, open) + 1;
        if (open > k && isPunct(tokens[open], '{') && isPunct(tokens[open + 1], '}') && !commentBefore.has(open + 1)) {
          findings.push({ rule: 'empty-catch', pos: token.pos });
        }
        break;
      }
      case 'only':
      case 'skip':
        if (testFile && member && (isPunct(next, '(') || (isPunct(next, '.') && isName(tokens[k + 2], 'each')))) {
          findings.push({ rule: token.value === 'only' ? 'test-only' : 'test-skip', pos: prev.pos });
        }
        break;
      case 'todo':
        if (testFile && member && isPunct(next, '(')) findings.push({ rule: 'test-todo', pos: prev.pos });
        break;
      default:
        break;
    }
  }
  for (const comment of comments) {
    const body = text.slice(comment.bodyStart, comment.bodyEnd);
    for (const line of comment.block ? body.split(/\r\n|[\n\r\u2028\u2029]/) : [body]) {
      const match = DIRECTIVE.exec(line);
      if (match) { findings.push({ rule: match[1], pos: comment.pos }); break; }
    }
  }
  return findings.sort((a, b) => a.pos - b.pos || compareText(a.rule, b.rule));
}

// ---------------------------------------------------------------------------
// JSON with duplicate-key detection (JSONC comments and trailing commas only
// when `comments` is set, as for tsconfig files).

const JSON_ESCAPES = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };
const JSON_NUMBER = /-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/y;
const escapePointer = key => key.replace(/~/g, '~0').replace(/\//g, '~1');

/**
 * Parses a JSON document into position-carrying nodes and reports every
 * duplicate object key ({ key, pointer, pos }). Throws a SyntaxError with
 * `pos` on invalid input.
 */
export function parseJsonDocument(text, { comments = false } = {}) {
  const n = text.length;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const duplicates = [];
  const fail = message => {
    const error = new SyntaxError(message);
    error.pos = i;
    throw error;
  };
  function space() {
    for (;;) {
      const c = text[i];
      if (c === ' ' || c === '\t' || c === '\n' || c === '\r') i++;
      else if (comments && c === '/' && text[i + 1] === '/') { while (i < n && text[i] !== '\n' && text[i] !== '\r') i++; }
      else if (comments && c === '/' && text[i + 1] === '*') {
        const close = text.indexOf('*/', i + 2);
        if (close < 0) fail('unterminated comment');
        i = close + 2;
      } else return;
    }
  }
  function string() {
    i++;
    let out = '';
    while (i < n) {
      const c = text[i];
      if (c === '"') { i++; return out; }
      if (c === '\\') {
        const escape = text[i + 1];
        if (escape === 'u') {
          const hex = text.slice(i + 2, i + 6);
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('invalid unicode escape');
          out += String.fromCharCode(parseInt(hex, 16));
          i += 6;
        } else {
          if (!Object.hasOwn(JSON_ESCAPES, escape)) fail('invalid escape');
          out += JSON_ESCAPES[escape];
          i += 2;
        }
        continue;
      }
      if (c < ' ') fail('control character in string');
      out += c;
      i++;
    }
    return fail('unterminated string');
  }
  function object(pointer) {
    const pos = i;
    i++;
    const entries = [];
    const seen = new Set();
    space();
    if (text[i] === '}') { i++; return { type: 'object', entries, pos }; }
    for (;;) {
      space();
      if (comments && entries.length > 0 && text[i] === '}') { i++; return { type: 'object', entries, pos }; }
      if (text[i] !== '"') fail('expected a string key');
      const keyPos = i;
      const key = string();
      const keyPointer = `${pointer}/${escapePointer(key)}`;
      if (seen.has(key)) duplicates.push({ key, pointer: keyPointer, pos: keyPos });
      seen.add(key);
      space();
      if (text[i] !== ':') fail('expected ":"');
      i++;
      entries.push({ key, keyPos, node: value(keyPointer) });
      space();
      if (text[i] === ',') { i++; continue; }
      if (text[i] === '}') { i++; return { type: 'object', entries, pos }; }
      fail('expected "," or "}"');
    }
  }
  function array(pointer) {
    const pos = i;
    i++;
    const items = [];
    space();
    if (text[i] === ']') { i++; return { type: 'array', items, pos }; }
    for (;;) {
      space();
      if (comments && items.length > 0 && text[i] === ']') { i++; return { type: 'array', items, pos }; }
      items.push(value(`${pointer}/${items.length}`));
      space();
      if (text[i] === ',') { i++; continue; }
      if (text[i] === ']') { i++; return { type: 'array', items, pos }; }
      fail('expected "," or "]"');
    }
  }
  function value(pointer) {
    space();
    const pos = i;
    const c = text[i];
    if (c === '{') return object(pointer);
    if (c === '[') return array(pointer);
    if (c === '"') return { type: 'string', value: string(), pos };
    for (const [word, literal] of [['true', true], ['false', false], ['null', null]]) {
      if (text.startsWith(word, i)) { i += word.length; return { type: 'literal', value: literal, pos }; }
    }
    JSON_NUMBER.lastIndex = i;
    const number = JSON_NUMBER.exec(text);
    if (number) { i += number[0].length; return { type: 'number', value: Number(number[0]), pos }; }
    return fail(c === undefined ? 'unexpected end of input' : `unexpected ${JSON.stringify(c)}`);
  }
  const root = value('');
  space();
  if (i < n) fail('unexpected trailing content');
  return { root, duplicates };
}

const PASS_WITH_NO_TESTS = /--pass-?with-?no-?tests(?![\w-])/i;

/** Returns zero-tolerance findings ({ rule, pos, detail }) for one config/manifest JSON text. */
export function scanConfig(text, relativePath) {
  const name = relativePath.slice(relativePath.lastIndexOf('/') + 1);
  let parsed;
  try {
    parsed = parseJsonDocument(text, { comments: name.startsWith('tsconfig') });
  } catch (error) {
    return [{ rule: 'invalid-config-json', pos: error.pos ?? 0, detail: error.message }];
  }
  const findings = parsed.duplicates.map(({ key, pointer, pos }) => ({
    rule: 'duplicate-json-key', pos, detail: `duplicate key ${JSON.stringify(key)} at ${pointer}` }));
  if (name === 'package.json' && parsed.root.type === 'object') {
    for (const entry of parsed.root.entries) {
      if (entry.key !== 'scripts' || entry.node.type !== 'object') continue;
      for (const script of entry.node.entries) {
        if (script.node.type === 'string' && PASS_WITH_NO_TESTS.test(script.node.value)) {
          findings.push({ rule: 'pass-with-no-tests', pos: script.node.pos, detail: `script ${JSON.stringify(script.key)}` });
        }
      }
    }
  }
  return findings.sort((a, b) => a.pos - b.pos || compareText(a.rule, b.rule));
}

function locator(text) {
  const starts = [0];
  for (let k = 0; k < text.length; k++) {
    const c = text.charCodeAt(k);
    if (c === 10) starts.push(k + 1);
    else if (c === 13) {
      if (text.charCodeAt(k + 1) === 10) k++;
      starts.push(k + 1);
    }
  }
  return pos => {
    let low = 0;
    let high = starts.length - 1;
    while (low < high) {
      const mid = (low + high + 1) >> 1;
      if (starts[mid] <= pos) low = mid;
      else high = mid - 1;
    }
    return { line: low + 1, column: pos - starts[low] + 1 };
  };
}

// ---------------------------------------------------------------------------
// Tree walk, baseline and comparison.

function collectFiles(root) {
  const sources = [];
  const configs = [];
  const rootEntries = fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => compareText(a.name, b.name));
  for (const entry of rootEntries) if (entry.isFile() && CONFIG_JSON.test(entry.name)) configs.push(entry.name);
  function walk(relative) {
    const entries = fs.readdirSync(path.join(root, relative), { withFileTypes: true }).sort((a, b) => compareText(a.name, b.name));
    for (const entry of entries) {
      const child = `${relative}/${entry.name}`;
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.') && !EXCLUDED_DIRECTORIES.has(entry.name)) walk(child);
      } else if (entry.isFile()) {
        if (SOURCE_EXTENSIONS.has(path.extname(entry.name))) sources.push(child);
        if (CONFIG_JSON.test(entry.name)) configs.push(child);
      }
    }
  }
  for (const top of SCAN_ROOTS) {
    const entry = rootEntries.find(candidate => candidate.name === top);
    if (entry?.isDirectory()) walk(top);
  }
  return { sources, configs };
}

const SAFE_PATH_SEGMENT = /^(?!\.{1,2}$)[^/\\\0]+$/;

function loadBaseline(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return { missing: true };
    throw new BaselineError(`cannot read baseline: ${error.message}`);
  }
  let parsed;
  try {
    parsed = parseJsonDocument(text);
  } catch (error) {
    throw new BaselineError(`baseline is not valid JSON (${error.message} at offset ${error.pos})`);
  }
  if (parsed.duplicates.length) throw new BaselineError(`baseline has a duplicate key at ${parsed.duplicates[0].pointer}`);
  const data = JSON.parse(text.replace(/^\ufeff/, ''));
  if (data === null || typeof data !== 'object' || Array.isArray(data)) throw new BaselineError('baseline must be a JSON object');
  const keys = Object.keys(data).sort().join(',');
  if (keys !== 'files,rules,schema') throw new BaselineError('baseline must have exactly the keys "schema", "rules" and "files"');
  if (data.schema !== SCHEMA) throw new BaselineError(`baseline schema must be ${JSON.stringify(SCHEMA)}`);
  if (!Array.isArray(data.rules) || data.rules.some(rule => typeof rule !== 'string')) throw new BaselineError('baseline "rules" must be an array of rule ids');
  const rules = new Set(data.rules);
  if (rules.size !== data.rules.length) throw new BaselineError('baseline "rules" lists a rule twice');
  for (const rule of rules) {
    if (ZERO_TOLERANCE_RULES.includes(rule)) throw new BaselineError(`zero-tolerance rule ${rule} can never be baselined`);
    if (!RATCHET_RULES.includes(rule)) throw new BaselineError(`baseline lists unknown rule ${JSON.stringify(rule)}`);
  }
  if (data.files === null || typeof data.files !== 'object' || Array.isArray(data.files)) throw new BaselineError('baseline "files" must be an object');
  const files = new Map();
  for (const [file, counts] of Object.entries(data.files)) {
    if (!file.split('/').every(segment => SAFE_PATH_SEGMENT.test(segment))) throw new BaselineError(`baseline path ${JSON.stringify(file)} is not a normalized repository-relative path`);
    if (counts === null || typeof counts !== 'object' || Array.isArray(counts) || !Object.keys(counts).length) {
      throw new BaselineError(`baseline entry ${file} must be a non-empty object of rule counts`);
    }
    const ceilings = new Map();
    for (const [rule, count] of Object.entries(counts)) {
      if (ZERO_TOLERANCE_RULES.includes(rule)) throw new BaselineError(`zero-tolerance rule ${rule} can never be baselined (${file})`);
      if (!rules.has(rule)) throw new BaselineError(`baseline entry ${file} uses rule ${JSON.stringify(rule)} that "rules" does not list`);
      if (!Number.isSafeInteger(count) || count < 1) throw new BaselineError(`baseline count ${file} ${rule} must be a positive integer; remove the entry instead of recording 0`);
      ceilings.set(rule, count);
    }
    files.set(file, ceilings);
  }
  return { missing: false, rules, files };
}

function serializeBaseline(rules, files) {
  const out = {};
  for (const file of [...files.keys()].sort(compareText)) {
    const counts = {};
    for (const rule of [...files.get(file).keys()].sort(compareText)) counts[rule] = files.get(file).get(rule);
    out[file] = counts;
  }
  return `${JSON.stringify({ schema: SCHEMA, rules: [...rules].sort(compareText), files: out }, null, 2)}\n`;
}

function scanTree(root) {
  const { sources, configs } = collectFiles(root);
  const counts = new Map(); // file -> Map(rule -> [{ line, column }])
  const zeroTolerance = [];
  for (const file of sources) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const findings = scanSource(text, file);
    if (!findings.length) continue;
    const locate = locator(text);
    for (const finding of findings) {
      const location = locate(finding.pos);
      if (RULES[finding.rule].kind === 'zero-tolerance') {
        zeroTolerance.push({ rule: finding.rule, file, ...location, detail: RULES[finding.rule].summary });
        continue;
      }
      if (!counts.has(file)) counts.set(file, new Map());
      const perRule = counts.get(file);
      if (!perRule.has(finding.rule)) perRule.set(finding.rule, []);
      perRule.get(finding.rule).push(location);
    }
  }
  for (const file of configs) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    const findings = scanConfig(text, file);
    if (!findings.length) continue;
    const locate = locator(text);
    for (const finding of findings) zeroTolerance.push({ rule: finding.rule, file, ...locate(finding.pos), detail: finding.detail });
  }
  zeroTolerance.sort((a, b) => compareText(a.file, b.file) || a.line - b.line || a.column - b.column || compareText(a.rule, b.rule));
  return { sourceCount: sources.length, configCount: configs.length, counts, zeroTolerance };
}

function compareToBaseline(counts, baseline) {
  const regressions = [];
  const improvements = [];
  for (const file of [...counts.keys()].sort(compareText)) {
    for (const rule of [...counts.get(file).keys()].sort(compareText)) {
      const locations = counts.get(file).get(rule);
      const count = locations.length;
      const baselineRules = baseline.files.get(file);
      const ceiling = baselineRules?.get(rule) ?? 0;
      if (count > ceiling) {
        regressions.push({ rule, file, baseline: ceiling, current: count, kind: ceiling === 0 ? 'new' : 'increase', locations });
      }
    }
  }
  for (const file of [...baseline.files.keys()].sort(compareText)) {
    for (const rule of [...baseline.files.get(file).keys()].sort(compareText)) {
      const ceiling = baseline.files.get(file).get(rule);
      const current = counts.get(file)?.get(rule)?.length ?? 0;
      if (current < ceiling) improvements.push({ rule, file, baseline: ceiling, current });
    }
  }
  return { regressions, improvements };
}

function totalsOf(counts) {
  const totals = Object.fromEntries(RATCHET_RULES.map(rule => [rule, 0]));
  for (const perRule of counts.values()) for (const [rule, locations] of perRule) totals[rule] += locations.length;
  return totals;
}

/**
 * Runs one check or baseline update and returns { exitCode, report }. The
 * report contains no absolute paths, timestamps or host data.
 */
export function runRatchet({ root = DEFAULT_ROOT, baselinePath, mode = 'check' } = {}) {
  root = path.resolve(root);
  baselinePath = path.resolve(baselinePath ?? path.join(root, BASELINE_RELATIVE_PATH));
  const report = {
    schema: SCHEMA, mode, ok: false, exitCode: 2,
    scanned: { sourceFiles: 0, configFiles: 0 },
    totals: Object.fromEntries(RATCHET_RULES.map(rule => [rule, 0])),
    zeroTolerance: [], regressions: [], improvements: [], baseline: { written: false, lowered: [], initializedRules: [] },
    errors: [],
  };
  const finish = exitCode => {
    report.exitCode = exitCode;
    report.ok = exitCode === 0;
    return { exitCode, report };
  };
  let scan;
  try {
    scan = scanTree(root);
  } catch (error) {
    report.errors.push(`cannot scan ${path.basename(root)}: ${error.message}`);
    return finish(2);
  }
  report.scanned = { sourceFiles: scan.sourceCount, configFiles: scan.configCount };
  report.totals = totalsOf(scan.counts);
  report.zeroTolerance = scan.zeroTolerance;
  if (scan.sourceCount === 0) {
    report.errors.push(`no source files found under ${SCAN_ROOTS.join(', ')}; refusing to report a vacuous pass`);
    return finish(2);
  }
  let baseline;
  try {
    baseline = loadBaseline(baselinePath);
  } catch (error) {
    if (!(error instanceof BaselineError)) throw error;
    report.errors.push(error.message);
    return finish(2);
  }
  if (mode === 'check') {
    if (baseline.missing) {
      report.errors.push('baseline is missing; run --update-baseline to initialize it');
      return finish(2);
    }
    const uncovered = RATCHET_RULES.filter(rule => !baseline.rules.has(rule));
    if (uncovered.length) {
      report.errors.push(`baseline does not cover rule(s) ${uncovered.join(', ')}; run --update-baseline to initialize them`);
      return finish(2);
    }
    const { regressions, improvements } = compareToBaseline(scan.counts, baseline);
    report.regressions = regressions;
    report.improvements = improvements;
    const ok = scan.zeroTolerance.length === 0 && regressions.length === 0;
    return finish(ok ? 0 : 1);
  }
  // --update-baseline
  if (scan.zeroTolerance.length) {
    report.errors.push('refusing to update the baseline while zero-tolerance findings exist');
    return finish(1);
  }
  const rules = new Set(baseline.missing ? [] : baseline.rules);
  const files = new Map();
  if (!baseline.missing) for (const [file, ceilings] of baseline.files) files.set(file, new Map(ceilings));
  const initializedRules = RATCHET_RULES.filter(rule => !rules.has(rule));
  for (const rule of initializedRules) {
    rules.add(rule);
    for (const [file, perRule] of scan.counts) {
      const count = perRule.get(rule)?.length ?? 0;
      if (!count) continue;
      if (!files.has(file)) files.set(file, new Map());
      files.get(file).set(rule, count);
    }
  }
  const lowered = [];
  for (const [file, ceilings] of files) {
    for (const [rule, ceiling] of ceilings) {
      if (initializedRules.includes(rule)) continue;
      const count = scan.counts.get(file)?.get(rule)?.length ?? 0;
      const next = Math.min(ceiling, count);
      if (next === ceiling) continue;
      lowered.push({ rule, file, baseline: ceiling, current: next });
      if (next === 0) ceilings.delete(rule);
      else ceilings.set(rule, next);
    }
    if (!ceilings.size) files.delete(file);
  }
  lowered.sort((a, b) => compareText(a.file, b.file) || compareText(a.rule, b.rule));
  const serialized = serializeBaseline(rules, files);
  let previous = null;
  try {
    previous = fs.readFileSync(baselinePath, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (serialized !== previous) {
    fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
    const temporary = `${baselinePath}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, serialized);
    fs.renameSync(temporary, baselinePath);
    report.baseline.written = true;
  }
  report.baseline.lowered = lowered;
  report.baseline.initializedRules = initializedRules;
  const { regressions } = compareToBaseline(scan.counts, { rules, files });
  report.regressions = regressions;
  return finish(regressions.length ? 1 : 0);
}

// ---------------------------------------------------------------------------
// CLI.

export function parseArguments(argv) {
  const options = { mode: null, json: false, root: null, baseline: null, help: false };
  for (let k = 0; k < argv.length; k++) {
    const argument = argv[k];
    const equals = argument.startsWith('--') ? argument.indexOf('=') : -1;
    const name = equals < 0 ? argument : argument.slice(0, equals);
    const inline = equals < 0 ? undefined : argument.slice(equals + 1);
    switch (name) {
      case '--check':
      case '--update-baseline': {
        if (inline !== undefined) throw new UsageError(`${name} takes no value`);
        const mode = name.slice(2);
        if (options.mode && options.mode !== mode) throw new UsageError('--check and --update-baseline are mutually exclusive');
        options.mode = mode;
        break;
      }
      case '--json':
        if (inline !== undefined) throw new UsageError('--json takes no value');
        options.json = true;
        break;
      case '--root':
      case '--baseline': {
        const value = inline ?? argv[++k];
        if (!value) throw new UsageError(`${name} needs a path`);
        options[name.slice(2)] = value;
        break;
      }
      case '--help':
      case '-h':
        options.help = true;
        break;
      default:
        throw new UsageError(`unknown argument ${JSON.stringify(argument)}`);
    }
  }
  options.mode ??= 'check';
  return options;
}

function formatText(report) {
  const lines = [];
  const say = line => lines.push(`static-ratchet: ${line}`);
  say(`scanned ${report.scanned.sourceFiles} source files and ${report.scanned.configFiles} config JSON files (${report.mode})`);
  for (const error of report.errors) say(`error: ${error}`);
  for (const f of report.zeroTolerance) say(`zero-tolerance ${f.rule} ${f.file}:${f.line}:${f.column} - ${f.detail}`);
  for (const r of report.regressions) {
    const where = r.locations.map(l => `${l.line}:${l.column}`).join(', ');
    const why = r.kind === 'new' ? 'not in the baseline; violations may not appear in or move to a new file' : 'count rose above its ceiling';
    say(`ratchet ${r.rule} ${r.file}: ${r.current} > ceiling ${r.baseline} (${why}) at ${where}`);
  }
  for (const r of report.improvements) say(`improved ${r.rule} ${r.file}: ${r.current} < ceiling ${r.baseline}; run --update-baseline to lower it`);
  for (const r of report.baseline.lowered) say(`lowered ${r.rule} ${r.file}: ${r.baseline} -> ${r.current}`);
  if (report.baseline.initializedRules.length) say(`initialized rule(s): ${report.baseline.initializedRules.join(', ')}`);
  if (report.mode === 'update-baseline') say(report.baseline.written ? 'baseline written' : 'baseline unchanged');
  const totals = Object.entries(report.totals).map(([rule, count]) => `${rule} ${count}`).join(', ');
  say(`${report.ok ? 'OK' : 'FAIL'} (exit ${report.exitCode}); totals: ${totals}`);
  return `${lines.join('\n')}\n`;
}

/** CLI entry point; returns the exit code. `io` lets tests capture output in-process. */
export function main(argv, io = { stdout: process.stdout, stderr: process.stderr }) {
  let options;
  try {
    options = parseArguments(argv);
  } catch (error) {
    if (!(error instanceof UsageError)) throw error;
    io.stderr.write(`static-ratchet: ${error.message}\n${USAGE}`);
    return 2;
  }
  if (options.help) {
    io.stdout.write(USAGE);
    return 0;
  }
  let result;
  try {
    result = runRatchet({ root: options.root ?? DEFAULT_ROOT, baselinePath: options.baseline ?? undefined, mode: options.mode });
  } catch (error) {
    io.stderr.write(`static-ratchet: internal error: ${error.stack ?? error}\n`);
    return 2;
  }
  io.stdout.write(options.json ? `${JSON.stringify(result.report, null, 2)}\n` : formatText(result.report));
  return result.exitCode;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
