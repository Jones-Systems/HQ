import { describe as suite, expect, it } from 'vitest';
import { CHECKING, LEVEL_TONE, NOT_CHECKED, UNAVAILABLE, WIKI_NOT_CHECKED, serviceStatus, type DataSource, type SourceLevel } from './data-source-status';
import { describe, OBSERVATION_STALE_MS, type DescribeInput, type SourceWording } from './observed-status';
import { attentionOf, summarizeSources } from './attention';
import { chipFor } from '../settings/status';

const at = new Date(2026, 11, 1, 9, 12).getTime();
const sample = serviceStatus({ configured: false, policy: 'ok', transport: null });
const rejected = serviceStatus({ configured: true, policy: 'rejected', transport: null });

/** One source in each state a surface can show, described the way every surface describes it. */
const FIXTURES: ReadonlyArray<readonly [SourceLevel, DataSource, DescribeInput]> = [
  ['ready', 'work', { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at }],
  ['sample', 'work', { config: sample, observed: null, now: at }],
  ['checking', 'work', { config: CHECKING, observed: null, now: at }],
  ['checking', 'wiki', { config: WIKI_NOT_CHECKED, observed: { states: ['indexing'], at }, now: at }],
  ['stale', 'work', { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at + OBSERVATION_STALE_MS + 1000 }],
  ['unreachable', 'work', { config: NOT_CHECKED, observed: { state: 'unreachable', at }, now: at }],
  ['unreachable', 'social', { config: rejected, observed: null, now: at }],
  ['unavailable', 'social', { config: UNAVAILABLE, observed: null, now: at }],
  ['unchecked', 'work', { config: NOT_CHECKED, observed: null, now: at }],
];
const wording = ([, source, input]: (typeof FIXTURES)[number]) => describe(source, input);

suite('one level per source state, and one shape per level', () => {
  it.each(FIXTURES)('%s reads as that level for %s', (level, source, input) => {
    expect(describe(source, input).level).toBe(level);
  });

  it('draws the same shape on the Settings chip, the rail pip and the top-bar chip', () => {
    for (const fixture of FIXTURES) {
      const [level, source] = fixture;
      const w = wording(fixture);
      expect(chipFor(w).tone).toBe(LEVEL_TONE[level]);
      const pip = attentionOf(w);
      if (pip) expect(pip.tone).toBe(LEVEL_TONE[level]);
      const summary = summarizeSources({ social: describe('social', { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at }),
        work: describe('work', { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at }),
        wiki: describe('wiki', { config: WIKI_NOT_CHECKED, observed: { states: ['ready'], at }, now: at }), [source]: w } as Record<DataSource, SourceWording>);
      expect(summary.tone).toBe(level === 'ready' ? 'success' : LEVEL_TONE[level]);
    }
  });

  it('gives a pip only to a source that needs a look, and never for sample data or a saved address nothing has answered', () => {
    const pips = FIXTURES.map(fixture => [fixture[0], attentionOf(wording(fixture))?.word ?? null] as const);
    expect(pips.filter(([level]) => level === 'ready' || level === 'sample' || level === 'unchecked').every(([, word]) => word === null)).toBe(true);
    expect(pips.find(([level]) => level === 'unreachable')?.[1]).toBe('Unreachable');
    expect(pips.find(([level]) => level === 'stale')?.[1]).toBe('Last reachable');
    expect(pips.filter(([level]) => level === 'checking').map(([, word]) => word)).toEqual(['Checking…', 'Indexing']);
  });
});

suite('the top-bar sentence', () => {
  const ready = (source: DataSource) => source === 'wiki' ? describe('wiki', { config: WIKI_NOT_CHECKED, observed: { states: ['ready'], at }, now: at })
    : describe(source, { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at });
  const all = (overrides: Partial<Record<DataSource, SourceWording>> = {}) => ({ social: ready('social'), work: ready('work'), wiki: ready('wiki'), ...overrides });

  it('says the worst state in a few words, and how many share it', () => {
    expect(summarizeSources(all())).toMatchObject({ sentence: 'Sources ready', level: 'ready', count: 3 });
    expect(summarizeSources(all({ work: describe('work', { config: sample, observed: null, now: at }), social: describe('social', { config: sample, observed: null, now: at }) })))
      .toMatchObject({ sentence: '2 on sample data', level: 'sample', count: 2 });
    expect(summarizeSources(all({ wiki: describe('wiki', { config: WIKI_NOT_CHECKED, observed: { states: ['indexing'], at }, now: at }) }))).toMatchObject({ sentence: 'Wiki indexing', level: 'checking' });
    expect(summarizeSources(all({ work: describe('work', { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at + OBSERVATION_STALE_MS + 1000 }) })).sentence).toBe('Work last reachable 09:12');
    expect(summarizeSources(all({ work: describe('work', { config: NOT_CHECKED, observed: { state: 'unreachable', at }, now: at }) }))).toMatchObject({ sentence: 'Work unreachable', tone: 'warning' });
  });

  it('ranks failed above unreachable above last reachable above checking above sample data', () => {
    const unreachable = describe('work', { config: NOT_CHECKED, observed: { state: 'unreachable', at }, now: at });
    const stale = describe('social', { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at + OBSERVATION_STALE_MS + 1000 });
    const checking = describe('wiki', { config: WIKI_NOT_CHECKED, observed: { states: ['indexing'], at }, now: at });
    expect(summarizeSources({ social: stale, work: unreachable, wiki: checking }).level).toBe('unreachable');
    expect(summarizeSources({ social: stale, work: ready('work'), wiki: checking }).level).toBe('stale');
    expect(summarizeSources({ social: ready('social'), work: ready('work'), wiki: checking }).level).toBe('checking');
  });
});
