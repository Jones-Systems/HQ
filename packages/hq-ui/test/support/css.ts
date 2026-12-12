import { readFileSync } from 'node:fs';

/** A stylesheet next to the sources, with comments removed. */
export function readCss(relative: string): string {
  return readFileSync(new URL(`../../src/${relative}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
}

export interface CssRule { readonly selectors: string[]; readonly body: string }

/** Innermost `selector { declarations }` rules, with @keyframes bodies removed and @media wrappers flattened. */
export function cssRules(source: string): CssRule[] {
  const flat = source.replace(/@keyframes[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '').replace(/@media[^{]+\{/g, '');
  return [...flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selectors: m[1]!.replace(/^[\s}]+/, '').split(',').map((s) => s.trim()).filter(Boolean),
    body: m[2]!,
  }));
}

/** The text of each `@keyframes name { ... }` block, by name. */
export function cssKeyframes(source: string): Map<string, string> {
  const blocks = new Map<string, string>();
  for (const m of source.matchAll(/@keyframes\s+([\w-]+)\s*(\{(?:[^{}]*\{[^{}]*\})*[^{}]*\})/g)) blocks.set(m[1]!, m[2]!);
  return blocks;
}
