/**
 * Drift check for the UI surface map (`docs/ui-map/registry.json` and the markdown beside it).
 *
 * Pure: the caller supplies the parsed registry, the ids the code defines and a file reader, so tests can
 * prove the check catches drift without touching the repository. It performs no I/O of its own and runs in
 * milliseconds. Rules (each problem names its rule):
 *
 * - `registry-shape`  : schema, ids, domains, statuses and evidence states are well formed.
 * - `source-missing`  : a listed source file does not exist.
 * - `selector-missing`: a listed selector string no longer appears in the files it names (its `in` files, else the
 *                       surface's sources).
 * - `code-id-uncovered` / `code-id-stale` / `code-id-duplicate`: the ids the code defines (domains, Design areas,
 *                       sections and sub-views, Settings categories, Social sections, Work pages, Wiki namespaces) and
 *                       the ids surfaces claim in `covers` must match exactly, each claimed once.
 * - `doc-missing`     : a surface's `doc` file or heading anchor is absent, or the card for its id is not there.
 * - `readme-index`    : a markdown file in docs/ui-map is not linked from the README (or the README skips the registry).
 * - `link-broken`     : a relative link (or heading anchor) in a docs/ui-map markdown file does not resolve.
 */

export const REGISTRY_SCHEMA = 'hq.ui-map.registry/v1';
export const UI_MAP_DIR = 'docs/ui-map';

export type Rule =
  | 'registry-shape' | 'source-missing' | 'selector-missing' | 'code-id-uncovered' | 'code-id-stale'
  | 'code-id-duplicate' | 'doc-missing' | 'readme-index' | 'link-broken';

export interface Problem {
  readonly rule: Rule;
  readonly subject: string;
  readonly message: string;
}

export interface Files {
  /** Repo-relative POSIX path → text, or null when the file does not exist. */
  read(path: string): string | null;
  /** Whether a repo-relative POSIX path exists, as a file or a directory (docs link to directories). */
  exists(path: string): boolean;
  /** Markdown file names (not paths) directly inside docs/ui-map. */
  markdown(): readonly string[];
}

const SELECTOR_KINDS = ['name', 'attr', 'class', 'text', 'route', 'storage'] as const;
const STATUSES = ['built', 'partial', 'not-built'] as const;
const EVIDENCE_STATES = ['unverified', 'verified', 'blocked', 'inconclusive'] as const;

interface Loose { readonly [key: string]: unknown }
const isRecord = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);
const isStringList = (value: unknown): value is readonly string[] => Array.isArray(value) && value.every((item) => typeof item === 'string');

/** GitHub heading slug: lower-case, drop everything but word characters, hyphens and spaces, spaces to hyphens. */
export function slug(heading: string): string {
  return heading.trim().toLowerCase().replace(/[^\p{L}\p{N}_\- ]/gu, '').replace(/ /g, '-');
}

/** Heading anchors of a markdown file, with GitHub's `-1`, `-2` suffixes for repeats. Fenced code is ignored. */
export function anchorsOf(markdown: string): Set<string> {
  const anchors = new Set<string>();
  const seen = new Map<string, number>();
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*```/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    const match = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
    if (!match) continue;
    const base = slug(match[1] as string);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    anchors.add(count === 0 ? base : `${base}-${count}`);
  }
  return anchors;
}

/** Relative markdown links outside fenced code: `[text](target)` and `![alt](target)`. */
export function linksOf(markdown: string): string[] {
  const links: string[] = [];
  let fenced = false;
  for (const line of markdown.split('\n')) {
    if (/^\s*```/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    for (const match of line.matchAll(/!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) links.push(match[1] as string);
  }
  return links;
}

/** Resolve `target` against the directory `base` (both POSIX, repo-relative). Null when it escapes the repo. */
export function resolveRelative(base: string, target: string): string | null {
  const out = base.split('/').filter((part) => part.length > 0);
  for (const part of target.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') { if (out.length === 0) return null; out.pop(); } else out.push(part);
  }
  return out.join('/');
}

function checkShape(registry: unknown, problems: Problem[]): readonly Loose[] {
  const add = (subject: string, message: string) => { problems.push({ rule: 'registry-shape', subject, message }); };
  if (!isRecord(registry)) { add('registry', 'registry.json is not an object'); return []; }
  if (registry.schema !== REGISTRY_SCHEMA) add('registry', `schema must be ${REGISTRY_SCHEMA}`);
  const domains = isStringList(registry.domains) ? registry.domains : [];
  if (domains.length === 0) add('registry', 'domains must be a non-empty string list');
  if (!Array.isArray(registry.surfaces) || registry.surfaces.length === 0) { add('registry', 'surfaces must be a non-empty array'); return []; }
  const surfaces: Loose[] = [];
  const ids = new Set<string>();
  for (const [index, raw] of (registry.surfaces as readonly unknown[]).entries()) {
    if (!isRecord(raw)) { add(`surfaces[${index}]`, 'surface is not an object'); continue; }
    const id = typeof raw.id === 'string' && /^[a-z][a-z0-9.-]*$/.test(raw.id) ? raw.id : null;
    if (id === null) { add(`surfaces[${index}]`, 'id must be lowercase letters, digits, dots and hyphens'); continue; }
    if (ids.has(id)) add(id, 'duplicate surface id');
    ids.add(id);
    if (typeof raw.title !== 'string' || raw.title.trim() === '') add(id, 'title is required');
    if (typeof raw.domain !== 'string' || !domains.includes(raw.domain)) add(id, `domain must be one of ${domains.join(', ')}`);
    if (!(STATUSES as readonly unknown[]).includes(raw.status)) add(id, `status must be one of ${STATUSES.join(', ')}`);
    if (typeof raw.doc !== 'string' || !/^[^#]+\.md#[^#]+$/.test(raw.doc)) add(id, 'doc must be <file>.md#<anchor>');
    for (const field of ['entry', 'destinations', 'sources', 'states', 'keyboard', 'shared', 'covers'] as const) {
      if (!isStringList(raw[field])) add(id, `${field} must be a string list`);
    }
    if (isStringList(raw.sources) && raw.sources.length === 0) add(id, 'a surface needs at least one source file');
    if (isStringList(raw.entry) && raw.entry.length === 0) add(id, 'a surface needs at least one entry point');
    if (isStringList(raw.states) && raw.states.length === 0) add(id, 'a surface needs at least one state');
    if (!Array.isArray(raw.selectors) || raw.selectors.length === 0) add(id, 'a surface needs at least one selector');
    else {
      for (const selector of raw.selectors as readonly unknown[]) {
        if (!isRecord(selector) || !(SELECTOR_KINDS as readonly unknown[]).includes(selector.kind) || typeof selector.value !== 'string' || selector.value === ''
          || (selector.role !== undefined && typeof selector.role !== 'string') || (selector.in !== undefined && !isStringList(selector.in))) {
          add(id, `selector is malformed: ${JSON.stringify(selector)}`);
        }
      }
    }
    if (!Array.isArray(raw.evidence) || raw.evidence.length === 0) add(id, 'a surface needs at least one evidence entry');
    else {
      for (const entry of raw.evidence as readonly unknown[]) {
        if (!isRecord(entry) || typeof entry.journey !== 'string' || !(EVIDENCE_STATES as readonly unknown[]).includes(entry.state)
          || (entry.historical !== undefined && typeof entry.historical !== 'boolean')) add(id, `evidence entry is malformed: ${JSON.stringify(entry)}`);
      }
    }
    surfaces.push(raw);
  }
  return surfaces;
}

/** Run every rule. An empty list means the map and the code agree. */
export function checkUiMap(registry: unknown, codeIds: readonly string[], files: Files): Problem[] {
  const problems: Problem[] = [];
  const surfaces = checkShape(registry, problems);
  const texts = new Map<string, string | null>();
  const read = (path: string): string | null => {
    if (!texts.has(path)) texts.set(path, files.read(path));
    return texts.get(path) ?? null;
  };

  // Sources and selectors.
  for (const surface of surfaces) {
    const id = surface.id as string;
    const sources = isStringList(surface.sources) ? surface.sources : [];
    for (const path of sources) if (read(path) === null) problems.push({ rule: 'source-missing', subject: id, message: `source file does not exist: ${path}` });
    const selectors = Array.isArray(surface.selectors) ? (surface.selectors as readonly Loose[]) : [];
    for (const selector of selectors) {
      if (typeof selector.value !== 'string' || typeof selector.kind !== 'string') continue;
      const named = isStringList(selector.in) ? selector.in : sources;
      const haystack = named.map((path) => read(path) ?? '');
      if (!haystack.some((text) => text.includes(selector.value as string))) {
        problems.push({ rule: 'selector-missing', subject: id, message: `${selector.kind} ${JSON.stringify(selector.value)} no longer appears in ${named.length === 1 ? named[0] : `${named.length} source files`}` });
      }
    }
  }

  // Code-side ids against claimed ids.
  const claims = new Map<string, string[]>();
  for (const surface of surfaces) {
    for (const claimed of isStringList(surface.covers) ? surface.covers : []) claims.set(claimed, [...(claims.get(claimed) ?? []), surface.id as string]);
  }
  const code = new Set(codeIds);
  for (const id of [...code].sort()) if (!claims.has(id)) problems.push({ rule: 'code-id-uncovered', subject: id, message: 'defined in code but claimed by no surface (add it to a surface "covers" list)' });
  for (const [id, owners] of [...claims].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (!code.has(id)) problems.push({ rule: 'code-id-stale', subject: id, message: `claimed by ${owners.join(', ')} but no longer defined in code` });
    if (owners.length > 1) problems.push({ rule: 'code-id-duplicate', subject: id, message: `claimed by more than one surface: ${owners.join(', ')}` });
  }

  // Markdown: surface cards, README index, relative links.
  const markdown = files.markdown();
  const anchors = new Map<string, Set<string>>();
  const anchorsFor = (path: string): Set<string> | null => {
    const text = read(path);
    if (text === null) return null;
    if (!anchors.has(path)) anchors.set(path, anchorsOf(text));
    return anchors.get(path) ?? null;
  };
  for (const surface of surfaces) {
    const id = surface.id as string;
    if (typeof surface.doc !== 'string') continue;
    const [file = '', anchor = ''] = surface.doc.split('#');
    const path = `${UI_MAP_DIR}/${file}`;
    const text = read(path);
    if (text === null || !markdown.includes(file)) { problems.push({ rule: 'doc-missing', subject: id, message: `doc file does not exist: ${file}` }); continue; }
    if (!anchorsFor(path)?.has(anchor)) problems.push({ rule: 'doc-missing', subject: id, message: `${file} has no heading for anchor #${anchor}` });
    if (!text.includes(`\`${id}\``)) problems.push({ rule: 'doc-missing', subject: id, message: `${file} has no card that names \`${id}\`` });
  }
  const readmePath = `${UI_MAP_DIR}/README.md`;
  const readme = read(readmePath);
  if (readme === null) problems.push({ rule: 'readme-index', subject: 'README.md', message: 'docs/ui-map/README.md does not exist' });
  else {
    const linked = new Set(linksOf(readme).map((target) => resolveRelative(UI_MAP_DIR, target.split('#')[0] as string)));
    for (const file of markdown) {
      if (file !== 'README.md' && !linked.has(`${UI_MAP_DIR}/${file}`)) problems.push({ rule: 'readme-index', subject: file, message: 'markdown file in docs/ui-map is not linked from the README index' });
    }
    if (!linked.has(`${UI_MAP_DIR}/registry.json`)) problems.push({ rule: 'readme-index', subject: 'registry.json', message: 'the README must link registry.json' });
  }
  for (const file of markdown) {
    const path = `${UI_MAP_DIR}/${file}`;
    const text = read(path);
    if (text === null) continue;
    for (const target of linksOf(text)) {
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue;
      const [rawPath = '', anchor] = target.split('#');
      const resolved = rawPath === '' ? path : resolveRelative(UI_MAP_DIR, safeDecode(rawPath));
      if (resolved === null || (read(resolved) === null && !files.exists(resolved))) {
        problems.push({ rule: 'link-broken', subject: file, message: `relative link does not resolve: ${target}` });
        continue;
      }
      if (anchor !== undefined && anchor !== '' && resolved.endsWith('.md') && !anchorsFor(resolved)?.has(anchor)) {
        problems.push({ rule: 'link-broken', subject: file, message: `link anchor does not exist: ${target}` });
      }
    }
  }
  return problems;
}

function safeDecode(value: string): string {
  try { return decodeURIComponent(value); } catch { return value; }
}

export function formatProblems(problems: readonly Problem[]): string {
  return problems.map((problem) => `[${problem.rule}] ${problem.subject}: ${problem.message}`).join('\n');
}
