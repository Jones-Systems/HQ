import { describe, expect, it } from 'vitest';
import { buildCommands } from './commands';
import { buildGroups } from './search';

const commands = buildCommands({ domain: 'work', settingsOpen: false, appearance: 'system', back: null, mac: false, paletteName: 'Warm Graphite' });
const first = (query: string) => buildGroups({ query, commands, results: [], currentDomain: 'work' })[0]?.rows[0]?.title;
const titles = (query: string) => buildGroups({ query, commands, results: [], currentDomain: 'work' }).flatMap(group => group.rows.map(row => row.title));

describe('what Enter does first for a typed query', () => {
  it('prefers the plain command, then the page, then the Settings place, when they match the same words', () => {
    // "dark" sets Dark; it does not open the palette page just because that row also starts with the word.
    expect(first('dark')).toBe('Dark');
    expect(titles('dark palette')[0]).toBe('Dark palette…');
  });

  it('does not offer a Settings place for an ordinary phrase that matches nothing by name, so the Wiki search stays first', () => {
    expect(titles('espresso notes')).toEqual(['Search Wiki for “espresso notes”']);
  });

  it('finds a Settings place by its own name and says where it is', () => {
    expect(first('update preferences')).toBe('Update preferences');
    const row = buildGroups({ query: 'jones connection', commands, results: [], currentDomain: 'work' })[0]!.rows[0]!;
    expect(row.title).toBe('Jones connection');
    expect(row.detail).toBe('Settings › Projects & Jones');
  });
});
