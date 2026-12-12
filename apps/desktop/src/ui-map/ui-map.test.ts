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

const repoFiles: Files = {
  read: (path) => { try { return readFileSync(`${ROOT}${path}`, 'utf8'); } catch { return null; } },
  exists: (path) => existsSync(`${ROOT}${path}`),
  markdown: () => readdirSync(`${ROOT}docs/ui-map`).filter((name) => name.endsWith('.md')).sort(),
};

interface RegistryJson {
  schema: string;
  surfaces: { id: string; title: string; status: string; doc: string; sources: string[]; covers: string[]; selectors: { kind: string; value: string; in?: string[] }[] }[];
  [key: string]: unknown;
}

const registry = JSON.parse(readFileSync(`${ROOT}docs/ui-map/registry.json`, 'utf8')) as RegistryJson;
const ids = codeIds();

/** The real files with some paths replaced (a string) or removed (null), and optional extra markdown files. */
function withEdits(edits: Readonly<Record<string, string | null>>, extraMarkdown: readonly string[] = []): Files {
  return {
    read: (path) => (path in edits ? (edits[path] ?? null) : repoFiles.read(path)),
    exists: (path) => (path in edits ? edits[path] !== null : repoFiles.exists(path)),
    markdown: () => [...repoFiles.markdown(), ...extraMarkdown].sort(),
  };
}

function rulesOf(reg: unknown, codeSide: readonly string[], files: Files): Rule[] {
  return [...new Set(checkUiMap(reg, codeSide, files).map((problem) => problem.rule))].sort();
}

function surface(id: string): RegistryJson['surfaces'][number] {
  const found = registry.surfaces.find((entry) => entry.id === id);
  if (!found) throw new Error(`fixture surface ${id} is missing from the registry`);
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
    expect(rulesOf(registry, ids, repoFiles)).toEqual([]);
  });

  it('fails when a registry source file is missing', () => {
    const target = surface('shell.topbar').sources[0] as string;
    expect(rulesOf(registry, ids, withEdits({ [target]: null }))).toContain('source-missing');
  });

  it('fails when a listed selector string no longer appears in its source files', () => {
    const entry = surface('shell.topbar');
    const selector = entry.selectors.find((candidate) => candidate.kind === 'class' && candidate.value === 'shell-topbar');
    expect(selector, 'fixture selector').toBeDefined();
    const edits: Record<string, string | null> = {};
    for (const path of entry.sources) edits[path] = (repoFiles.read(path) ?? '').split('shell-topbar').join('renamed-topbar');
    const problems = checkUiMap(registry, ids, withEdits(edits));
    expect(problems.map((problem) => problem.rule)).toContain('selector-missing');
    expect(problems.some((problem) => problem.subject === 'shell.topbar' && problem.message.includes('shell-topbar'))).toBe(true);
  });

  it('respects a selector file restriction (`in`)', () => {
    const copy = structuredClone(registry);
    const entry = copy.surfaces.find((candidate) => candidate.id === 'shell.topbar') as RegistryJson['surfaces'][number];
    const first = entry.sources[0] as string;
    const other = entry.sources[1] as string;
    entry.selectors.push({ kind: 'text', value: 'zz-only-in-the-other-file', in: [first] });
    const files = withEdits({ [other]: `${repoFiles.read(other) ?? ''}\nzz-only-in-the-other-file\n` });
    expect(rulesOf(copy, ids, files)).toContain('selector-missing');
  });

  it('fails when a Design section, view, domain, category, Social section, Work page or Wiki namespace appears in code but not in the registry', () => {
    for (const added of ['design-section:brand-new', 'design-view:flows:timeline', 'domain:mail', 'settings-category:billing', 'social-section:inbox', 'work-page:reports', 'wiki-namespace:newspace']) {
      const problems = checkUiMap(registry, [...ids, added], repoFiles);
      expect(problems.some((problem) => problem.rule === 'code-id-uncovered' && problem.subject === added), added).toBe(true);
    }
  });

  it('fails when the registry claims an id the code no longer defines', () => {
    for (const removed of ['design-section:imports', 'design-view:compare:matrix', 'settings-category:updates', 'wiki-namespace:bl']) {
      const problems = checkUiMap(registry, ids.filter((id) => id !== removed), repoFiles);
      expect(problems.some((problem) => problem.rule === 'code-id-stale' && problem.subject === removed), removed).toBe(true);
    }
  });

  it('fails when two surfaces claim the same id', () => {
    const copy = structuredClone(registry);
    (copy.surfaces.find((entry) => entry.id === 'work.glance') as RegistryJson['surfaces'][number]).covers.push('work-page:list');
    expect(rulesOf(copy, ids, repoFiles)).toContain('code-id-duplicate');
  });

  it('fails when a markdown file in docs/ui-map is not indexed in the README', () => {
    const problems = checkUiMap(registry, ids, withEdits({ 'docs/ui-map/orphan.md': '# Orphan\n' }, ['orphan.md']));
    expect(problems.some((problem) => problem.rule === 'readme-index' && problem.subject === 'orphan.md')).toBe(true);
  });

  it('fails when a relative link or heading anchor in docs/ui-map is broken', () => {
    const path = 'docs/ui-map/surfaces-wiki.md';
    const text = repoFiles.read(path) ?? '';
    expect(rulesOf(registry, ids, withEdits({ [path]: `${text}\nSee [gone](./no-such-file.md).\n` }))).toContain('link-broken');
    expect(rulesOf(registry, ids, withEdits({ [path]: `${text}\nSee [anchor](wiki.md#no-such-heading).\n` }))).toContain('link-broken');
    expect(rulesOf(registry, ids, withEdits({ [path]: `${text}\nSee [dir](../../apps/desktop/src/settings).\n` }))).toEqual([]);
  });

  it('fails when a surface card or its heading anchor is missing from the docs', () => {
    const copy = structuredClone(registry);
    (copy.surfaces.find((entry) => entry.id === 'wiki.reader') as RegistryJson['surfaces'][number]).doc = 'surfaces-wiki.md#not-a-heading';
    expect(rulesOf(copy, ids, repoFiles)).toContain('doc-missing');
    const path = 'docs/ui-map/surfaces-wiki.md';
    const without = (repoFiles.read(path) ?? '').split('`wiki.reader`').join('`gone`');
    expect(rulesOf(registry, ids, withEdits({ [path]: without }))).toContain('doc-missing');
  });

  it('rejects a malformed registry', () => {
    const copy = structuredClone(registry);
    copy.surfaces.push({ ...copy.surfaces[0] as RegistryJson['surfaces'][number] });
    expect(rulesOf(copy, ids, repoFiles)).toContain('registry-shape');
    const bad = structuredClone(registry);
    (bad.surfaces[0] as RegistryJson['surfaces'][number]).status = 'maybe';
    expect(rulesOf(bad, ids, repoFiles)).toContain('registry-shape');
    expect(rulesOf({ schema: 'other' }, ids, repoFiles)).toContain('registry-shape');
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
