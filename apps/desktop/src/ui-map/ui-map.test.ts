import { describe, expect, it } from 'vitest';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { DOMAIN_IDS } from '@hq/contracts';
import { DESIGN_NAV_IDS } from '../../../../modules/design/ui/contract';
import { buildRegistry } from '../../../../modules/design/ui/src/registry';
import { SECTION_ENTRIES } from '../../../../modules/design/ui/src/registry-glob';
import { PAGE_LABELS } from '../../../../modules/work/nav/routes';
import { NAMESPACES } from '../../../../modules/wiki/contract/src/namespace';
import { CATEGORIES } from '../settings/categories';
import { anchorsOf, checkUiMap, formatProblems, linksOf, resolveRelative, slug, type Files, type Rule } from './check';

/**
 * UI map drift check. The map is `docs/ui-map/registry.json` plus the markdown beside it (see docs/ui-map/README.md).
 * The code-side id lists below come from the real registries and constants, never from a copy. The one exception is
 * the Social section list, which is read from its source text: importing `modules/social/nav/routes.ts` evaluates the
 * whole Social UI (about 0.7 s), and this check is meant to finish well under a second.
 */

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

function socialSectionIds(): string[] {
  const text = readFileSync(`${ROOT}modules/social/nav/routes.ts`, 'utf8');
  const match = /export const SOCIAL_SECTIONS = \[([^\]]*)\] as const/.exec(text);
  if (!match) throw new Error('SOCIAL_SECTIONS is no longer declared as `export const SOCIAL_SECTIONS = [...] as const` in modules/social/nav/routes.ts; update ui-map.test.ts');
  return [...(match[1] as string).matchAll(/'([a-z][a-z-]*)'/g)].map((entry) => entry[1] as string);
}

/** Every id the code defines that the map must claim, as `<kind>:<id>`. */
function codeIds(): string[] {
  const design = buildRegistry(SECTION_ENTRIES);
  expect(design.rejected, 'Design sections that failed validation are not in the map').toEqual([]);
  const ids: string[] = [];
  for (const id of DOMAIN_IDS) ids.push(`domain:${id}`);
  for (const id of DESIGN_NAV_IDS) ids.push(`design-nav:${id}`);
  for (const section of design.sections) {
    ids.push(`design-section:${section.id}`);
    for (const route of section.subRoutes?.fixed ?? []) ids.push(`design-view:${section.id}:${route.id}`);
    if (section.subRoutes?.itemPrefix !== undefined) ids.push(`design-view:${section.id}:${section.subRoutes.itemPrefix}`);
  }
  for (const category of CATEGORIES) ids.push(`settings-category:${category.id}`);
  for (const id of socialSectionIds()) ids.push(`social-section:${id}`);
  for (const page of Object.keys(PAGE_LABELS)) ids.push(`work-page:${page}`);
  for (const namespace of NAMESPACES) ids.push(`wiki-namespace:${namespace}`);
  return ids;
}

const readCache = new Map<string, string | null>();
const existsCache = new Map<string, boolean>();
let markdownCache: readonly string[] | null = null;
const repoFiles: Files = {
  read: (path) => {
    if (!readCache.has(path)) {
      try { readCache.set(path, readFileSync(`${ROOT}${path}`, 'utf8')); } catch { readCache.set(path, null); }
    }
    return readCache.get(path) ?? null;
  },
  exists: (path) => {
    if (!existsCache.has(path)) existsCache.set(path, existsSync(`${ROOT}${path}`));
    return existsCache.get(path)!;
  },
  markdown: () => (markdownCache ??= readdirSync(`${ROOT}docs/ui-map`).filter((name) => name.endsWith('.md')).sort()),
};

interface RegistryJson {
  schema: string;
  surfaces: { id: string; title: string; status: string; doc: string; sources: string[]; covers: string[]; selectors: { kind: string; value: string; in?: string[] }[] }[];
  [key: string]: unknown;
}

const registry = JSON.parse(readFileSync(`${ROOT}docs/ui-map/registry.json`, 'utf8')) as RegistryJson;
const ids = codeIds();

/**
 * A minimal real slice of the registry containing every surface and code-id referenced by the drift-detection tests.
 * Keeps negative drift tests fast (scanning ~8 real surfaces instead of all 172+) while `UI surface map` above still
 * validates the full production registry and all docs.
 */
const DRIFT_SURFACE_IDS = new Set(['shell.topbar', 'work.glance', 'wiki.reader']);
const DRIFT_REQUIRED_COVERS = new Set([
  'design-section:imports', 'design-view:compare:matrix', 'settings-category:updates', 'wiki-namespace:bl', 'work-page:list',
]);
const driftSurfaces = registry.surfaces.filter((entry) =>
  DRIFT_SURFACE_IDS.has(entry.id) || entry.covers.some((id) => DRIFT_REQUIRED_COVERS.has(id)));
const driftRegistry: RegistryJson = { ...registry, surfaces: driftSurfaces };
const driftIds = [...new Set(driftSurfaces.flatMap((entry) => entry.covers))];
const driftDocs = [...new Set(['README.md', 'surfaces-wiki.md', ...driftSurfaces.map((entry) => entry.doc.split('#')[0]!)])].sort();
const driftReadme = [
  '# UI Map',
  '- [registry.json](registry.json)',
  ...driftDocs.filter((name) => name !== 'README.md').map((name) => `- [${name}](${name})`),
].join('\n');
const driftFiles: Files = {
  read: (path) => (path === 'docs/ui-map/README.md' ? driftReadme : repoFiles.read(path)),
  exists: (path) => repoFiles.exists(path),
  markdown: () => driftDocs,
};

/** The drift slice files with some paths replaced (a string) or removed (null), and optional extra markdown files. */
function withEdits(edits: Readonly<Record<string, string | null>>, extraMarkdown: readonly string[] = []): Files {
  return {
    read: (path) => (path in edits ? (edits[path] ?? null) : driftFiles.read(path)),
    exists: (path) => (path in edits ? edits[path] !== null : driftFiles.exists(path)),
    markdown: () => [...driftFiles.markdown(), ...extraMarkdown].sort(),
  };
}

function rulesOf(reg: unknown, codeSide: readonly string[], files: Files): Rule[] {
  return [...new Set(checkUiMap(reg, codeSide, files).map((problem) => problem.rule))].sort();
}

function surface(id: string): RegistryJson['surfaces'][number] {
  const found = driftRegistry.surfaces.find((entry) => entry.id === id);
  if (!found) throw new Error(`fixture surface ${id} is missing from the drift slice`);
  return found;
}

describe('UI surface map', () => {
  it('matches the code and the docs (registry, selectors, ids, index, links)', () => {
    const problems = checkUiMap(registry, ids, repoFiles);
    expect(formatProblems(problems), 'UI map drift: update docs/ui-map (surface cards, registry.json) in the same change as the UI').toBe('');
  });

  it('derives its code-side ids from the real registries', () => {
    expect(ids).toEqual(expect.arrayContaining([
      'domain:design', 'domain:wiki', 'design-nav:runs', 'design-section:connector', 'design-section:projects', 'design-view:compare:matrix',
      'design-view:components:item', 'settings-category:updates', 'social-section:calendar', 'work-page:plan', 'wiki-namespace:appdev',
    ]));
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.length).toBeGreaterThan(50);
  });
});

describe('UI map drift is caught', () => {
  it('passes the unmodified fixtures (guards the negative tests below)', () => {
    expect(rulesOf(driftRegistry, driftIds, driftFiles)).toEqual([]);
  });

  it('fails when a registry source file is missing', () => {
    const target = surface('shell.topbar').sources[0] as string;
    expect(rulesOf(driftRegistry, driftIds, withEdits({ [target]: null }))).toContain('source-missing');
  });

  it('fails when a listed selector string no longer appears in its source files', () => {
    const entry = surface('shell.topbar');
    const selector = entry.selectors.find((candidate) => candidate.kind === 'class' && candidate.value === 'shell-topbar');
    expect(selector, 'fixture selector').toBeDefined();
    const edits: Record<string, string | null> = {};
    for (const path of entry.sources) edits[path] = (driftFiles.read(path) ?? '').split('shell-topbar').join('renamed-topbar');
    const problems = checkUiMap(driftRegistry, driftIds, withEdits(edits));
    expect(problems.map((problem) => problem.rule)).toContain('selector-missing');
    expect(problems.some((problem) => problem.subject === 'shell.topbar' && problem.message.includes('shell-topbar'))).toBe(true);
  });

  it('respects a selector file restriction (`in`)', () => {
    const copy = structuredClone(driftRegistry);
    const entry = copy.surfaces.find((candidate) => candidate.id === 'shell.topbar') as RegistryJson['surfaces'][number];
    const first = entry.sources[0] as string;
    const other = entry.sources[1] as string;
    entry.selectors.push({ kind: 'text', value: 'zz-only-in-the-other-file', in: [first] });
    const files = withEdits({ [other]: `${driftFiles.read(other) ?? ''}\nzz-only-in-the-other-file\n` });
    expect(rulesOf(copy, driftIds, files)).toContain('selector-missing');
  });

  it('fails when a Design section, view, domain, category, Social section, Work page or Wiki namespace appears in code but not in the registry', () => {
    const addedList = ['design-section:brand-new', 'design-view:flows:timeline', 'domain:mail', 'settings-category:billing', 'social-section:inbox', 'work-page:reports', 'wiki-namespace:newspace'];
    const problems = checkUiMap(driftRegistry, [...driftIds, ...addedList], driftFiles);
    for (const added of addedList) {
      expect(problems.some((problem) => problem.rule === 'code-id-uncovered' && problem.subject === added), added).toBe(true);
    }
  });

  it('fails when the registry claims an id the code no longer defines', () => {
    const removedList = ['design-section:imports', 'design-view:compare:matrix', 'settings-category:updates', 'wiki-namespace:bl'];
    const removedSet = new Set(removedList);
    const problems = checkUiMap(driftRegistry, driftIds.filter((id) => !removedSet.has(id)), driftFiles);
    for (const removed of removedList) {
      expect(problems.some((problem) => problem.rule === 'code-id-stale' && problem.subject === removed), removed).toBe(true);
    }
  });

  it('fails when two surfaces claim the same id', () => {
    const copy = structuredClone(driftRegistry);
    (copy.surfaces.find((entry) => entry.id === 'work.glance') as RegistryJson['surfaces'][number]).covers.push('work-page:list');
    expect(rulesOf(copy, driftIds, driftFiles)).toContain('code-id-duplicate');
  });

  it('fails when a markdown file in docs/ui-map is not indexed in the README', () => {
    const problems = checkUiMap(driftRegistry, driftIds, withEdits({ 'docs/ui-map/orphan.md': '# Orphan\n' }, ['orphan.md']));
    expect(problems.some((problem) => problem.rule === 'readme-index' && problem.subject === 'orphan.md')).toBe(true);
  });

  it('fails when a relative link or heading anchor in docs/ui-map is broken', () => {
    const path = 'docs/ui-map/surfaces-wiki.md';
    const text = driftFiles.read(path) ?? '';
    expect(rulesOf(driftRegistry, driftIds, withEdits({ [path]: `${text}\nSee [gone](./no-such-file.md).\n` }))).toContain('link-broken');
    expect(rulesOf(driftRegistry, driftIds, withEdits({ [path]: `${text}\nSee [anchor](wiki.md#no-such-heading).\n` }))).toContain('link-broken');
    expect(rulesOf(driftRegistry, driftIds, withEdits({ [path]: `${text}\nSee [dir](../../apps/desktop/src/settings).\n` }))).toEqual([]);
  });

  it('fails when a surface card or its heading anchor is missing from the docs', () => {
    const copy = structuredClone(driftRegistry);
    (copy.surfaces.find((entry) => entry.id === 'wiki.reader') as RegistryJson['surfaces'][number]).doc = 'surfaces-wiki.md#not-a-heading';
    expect(rulesOf(copy, driftIds, driftFiles)).toContain('doc-missing');
    const path = 'docs/ui-map/surfaces-wiki.md';
    const without = (driftFiles.read(path) ?? '').split('`wiki.reader`').join('`gone`');
    expect(rulesOf(driftRegistry, driftIds, withEdits({ [path]: without }))).toContain('doc-missing');
  });

  it('rejects a malformed registry', () => {
    const copy = structuredClone(driftRegistry);
    copy.surfaces.push({ ...copy.surfaces[0] as RegistryJson['surfaces'][number] });
    expect(rulesOf(copy, driftIds, driftFiles)).toContain('registry-shape');
    const bad = structuredClone(driftRegistry);
    (bad.surfaces[0] as RegistryJson['surfaces'][number]).status = 'maybe';
    expect(rulesOf(bad, driftIds, driftFiles)).toContain('registry-shape');
    expect(rulesOf({ schema: 'other' }, driftIds, driftFiles)).toContain('registry-shape');
  });
});

describe('UI map helpers', () => {
  it('slugs headings like GitHub and numbers repeated headings', () => {
    expect(slug('Settings › Appearance and dark palettes')).toBe('settings--appearance-and-dark-palettes');
    expect(slug('Design chrome and Interactive controls')).toBe('design-chrome-and-interactive-controls');
    expect([...anchorsOf('# A\n## Same\n## Same\n```\n# not a heading\n```\n')].sort()).toEqual(['a', 'same', 'same-1']);
  });

  it('reads relative links outside fenced code and resolves them against the docs directory', () => {
    expect(linksOf('[a](x.md) and ![i](../p.png "t")\n```\n[no](y.md)\n```\n')).toEqual(['x.md', '../p.png']);
    expect(resolveRelative('docs/ui-map', '../../apps/desktop/src/x.ts')).toBe('apps/desktop/src/x.ts');
    expect(resolveRelative('docs/ui-map', '../../../outside')).toBeNull();
  });
});
