import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCommands } from '../navigation/commands';
import { CATEGORIES } from './categories';
import { SETTINGS_PLACES, placeOf } from './places';

/** Every source file under `apps/desktop/src` that is not a test, concatenated. */
function sources(dir = new URL('..', import.meta.url).pathname): string {
  return readdirSync(dir).map(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === 'node_modules' || name === 'ui-map' ? '' : sources(path);
    return /\.(tsx?)$/u.test(name) && !/\.test\./u.test(name) ? readFileSync(path, 'utf8') : '';
  }).join('\n');
}

describe('Settings places the palette opens', () => {
  const all = sources();

  it('has unique ids, a real category for each, and one row for each anchor in the page’s own source', () => {
    expect(new Set(SETTINGS_PLACES.map(place => place.id)).size).toBe(SETTINGS_PLACES.length);
    for (const place of SETTINGS_PLACES) {
      expect(CATEGORIES.some(category => category.id === place.category), place.id).toBe(true);
      if (place.anchor) expect(all.split(`id="${place.anchor}"`).length - 1, `${place.id}: ${place.anchor}`).toBe(1);
    }
  });

  it('are found by name, say where they live, and stay out of the empty list', () => {
    const commands = buildCommands({ domain: 'work', settingsOpen: false, appearance: 'system', back: null, mac: false });
    for (const place of SETTINGS_PLACES) {
      const command = commands.find(entry => entry.id === `settings:${place.id}`)!;
      expect(command.title).toBe(place.title);
      expect(command.detail).toBe(`Settings › ${CATEGORIES.find(category => category.id === place.category)!.label}`);
      expect(command.browse).toBe(false);
      expect(command.action).toEqual({ type: 'settings', target: place.id });
    }
  });

  it('knows a place by id and nothing else', () => {
    expect(placeOf('dark-palette')?.category).toBe('appearance');
    expect(placeOf('work')).toBeNull();
    expect(placeOf(null)).toBeNull();
  });
});
