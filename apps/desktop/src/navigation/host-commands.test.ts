import { describe, expect, it } from 'vitest';
import { parseShortcut } from './host-commands';
import { PALETTE_RECENTS_KEY, PALETTE_RECENTS_LIMIT, parseRecents, readRecents, rememberCommand, writeRecents } from './recents';

describe('parseShortcut', () => {
  it('reads modifier text into a chord', () => {
    expect(parseShortcut('Mod+Shift+P')).toEqual({ mod: true, shift: true, key: 'p' });
    expect(parseShortcut('Cmd+K')).toEqual({ mod: true, key: 'k' });
    expect(parseShortcut('Option+Left')).toEqual({ alt: true, key: 'ArrowLeft' });
    expect(parseShortcut('Ctrl+\\')).toEqual({ mod: true, key: '\\' });
    expect(parseShortcut('Escape')).toEqual({ key: 'Escape' });
  });
  it('passes a ready chord through and refuses text it cannot read', () => {
    const chord = { mod: true, key: 'j' };
    expect(parseShortcut(chord)).toBe(chord);
    expect(parseShortcut('')).toBeNull();
    expect(parseShortcut('Hyper+K')).toBeNull();
    expect(parseShortcut('Mod+nonsense')).toBeNull();
  });
});

describe('recents', () => {
  it('moves a command to the front, keeps a short list and skips search rows', () => {
    expect(rememberCommand(['a', 'b'], 'b')).toEqual(['b', 'a']);
    const list = rememberCommand(['a'], 'a');
    expect(list).toEqual(['a']);
    let many: readonly string[] = [];
    for (const id of ['1', '2', '3', '4', '5', '6']) many = rememberCommand(many, id);
    expect(many).toEqual(['6', '5', '4', '3'].slice(0, PALETTE_RECENTS_LIMIT));
    expect(rememberCommand(['a'], 'result:work:item:1')).toEqual(['a']);
    expect(rememberCommand(['a'], 'search:wiki')).toEqual(['a']);
  });
  it('reads defensively', () => {
    expect(parseRecents(null)).toEqual([]);
    expect(parseRecents('not json')).toEqual([]);
    expect(parseRecents('{"a":1}')).toEqual([]);
    expect(parseRecents(JSON.stringify(['a', 'a', 7, '', 'result:x', 'b']))).toEqual(['a', 'b']);
    expect(readRecents(undefined)).toEqual([]);
    expect(readRecents({ getItem: () => { throw new Error('no'); }, setItem: () => {} })).toEqual([]);
  });
  it('writes ids only, and reports a refused write', () => {
    const data: Record<string, string> = {};
    expect(writeRecents({ getItem: () => null, setItem: (key, value) => { data[key] = value; } }, ['a'])).toBe(true);
    expect(data[PALETTE_RECENTS_KEY]).toBe('["a"]');
    expect(writeRecents({ getItem: () => null, setItem: () => { throw new Error('full'); } }, ['a'])).toBe(false);
    expect(writeRecents(undefined, ['a'])).toBe(false);
  });
});
