/**
 * Design's motion rules, read straight from its stylesheets: every duration comes from the kit's motion tokens (which
 * collapse to nothing under reduced motion, so a token-only rule is reduced-motion safe by construction), the board
 * and Compare animate only transform and opacity, and nothing animates preserved captured content.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../../../', import.meta.url));

function stylesheets(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist') continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) out.push(...stylesheets(path));
    else if (name.endsWith('.css')) out.push(path);
  }
  return out;
}

const strip = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');
const files = stylesheets(root).map((path) => ({ name: relative(root, path), css: strip(readFileSync(path, 'utf8')) }));

const KEYFRAMES = /@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g;

/** Each plain rule (outside keyframes) as its selector and body. */
function rules(css: string): { selector: string; body: string }[] {
  const plain = css.replace(KEYFRAMES, '');
  return [...plain.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((match) => ({ selector: match[1]!.trim(), body: match[2]! }));
}

/** Each keyframes block as its name and the properties it sets. */
function keyframes(css: string): { name: string; properties: string[] }[] {
  return [...css.matchAll(KEYFRAMES)].map((match) => ({
    name: match[1]!,
    properties: [...match[2]!.matchAll(/([\w-]+)\s*:/g)].map((property) => property[1]!),
  }));
}

describe('Design motion in CSS', () => {
  it('reads the stylesheets it is about to judge', () => {
    assert.ok(files.length > 10, 'found the stylesheets');
    assert.ok(files.some((file) => file.name === 'canvas/src/view/canvas.css'));
    assert.ok(files.some((file) => file.name === 'compare/src/view/compare.css'));
  });

  it('takes every transition and animation duration from the motion tokens, never a literal time', () => {
    const literal = /(?<![\w-])(\d*\.?\d+)(ms|s)\b/;
    const offenders: string[] = [];
    for (const file of files) {
      for (const { selector, body } of rules(file.css)) {
        for (const declaration of body.split(';')) {
          const [property, ...rest] = declaration.split(':');
          if (!/^\s*(transition|animation)(-duration|-delay)?\s*$/.test(property ?? '')) continue;
          // A var() fallback is not a declaration of its own, and zero is no motion.
          const value = rest.join(':').replace(/var\([^()]*(?:\([^()]*\)[^()]*)*\)/g, 'var()').replace(/(?<![\w-])0s\b/g, '');
          if (literal.test(value)) offenders.push(`${file.name}: ${selector.slice(0, 60)} { ${declaration.trim()} }`);
        }
      }
    }
    assert.deepEqual(offenders, []);
  });

  it('animates only transform and opacity on the board and in Compare', () => {
    for (const name of ['canvas/src/view/canvas.css', 'compare/src/view/compare.css']) {
      const css = files.find((file) => file.name === name)!.css;
      for (const frame of keyframes(css)) {
        const properties = [...new Set(frame.properties.filter((property) => !property.startsWith('--')))];
        assert.deepEqual(properties.filter((property) => !['opacity', 'transform'].includes(property)), [], `${name} @keyframes ${frame.name}`);
      }
    }
  });

  it('never animates box-shadow on the board', () => {
    const canvas = files.find((file) => file.name === 'canvas/src/view/canvas.css')!.css;
    const offenders = rules(canvas).filter(({ body }) => /transition[^;]*box-shadow/.test(body)).map(({ selector }) => selector);
    assert.deepEqual(offenders, []);
  });

  it('lands a new board item with a translation and no opacity', () => {
    const canvas = files.find((file) => file.name === 'canvas/src/view/canvas.css')!.css;
    const landing = keyframes(canvas).find((frame) => frame.name === 'hq-canvas-land');
    assert.ok(landing, 'the landing keyframes exist');
    assert.deepEqual(landing.properties, ['transform']);
  });

  it('keeps fades off every wrapper that holds a capture', () => {
    // Class names that fade or scale their element in; none may sit on a surface that renders a capture.
    const enter = /hq-enter-(fade|scale|rise)/;
    const read = (path: string) => readFileSync(join(root, path), 'utf8');
    const wrappers: Record<string, RegExp> = {
      'compare/src/view/modes.tsx': /className="cmp-before-after/,
      'compare/src/view/CompareWorkspace.tsx': /className="cmp-strip/,
      'compare/src/view/SwipeStage.tsx': /className="cmp-swipe/,
      'app/compose/views/SectionFrame.tsx': /className="hqd-compose-frame/,
      'canvas/src/view/CanvasView.tsx': /hq-canvas-item/,
      'projects/src/views/frame.ts': /hqp-reveal/,
      'projects/src/views/gallery.ts': /hqp-cell/,
    };
    for (const [path, anchor] of Object.entries(wrappers)) {
      const lines = read(path).split('\n').filter((line) => anchor.test(line));
      assert.ok(lines.length > 0, `${path} still has its wrapper`);
      for (const line of lines) assert.doesNotMatch(line, enter, `${path}: ${line.trim().slice(0, 100)}`);
    }
  });

  it('never gives preserved captured content a transition or an animation', () => {
    const captured = /data-hq-content|hq-canvas-capture|hqd-flows__frame|cmp-source|data-hqd-surface/;
    const offenders: string[] = [];
    for (const file of files) {
      for (const { selector, body } of rules(file.css)) {
        if (!captured.test(selector)) continue;
        if (/(^|[;\s])(transition|animation|will-change)[\w-]*\s*:/.test(body)) offenders.push(`${file.name}: ${selector.slice(0, 80)}`);
      }
    }
    assert.deepEqual(offenders, []);
  });
});
