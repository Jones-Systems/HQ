import { describe as suite, expect, it } from 'vitest';
import { CHECKING, NOT_CHECKED, UNAVAILABLE, WIKI_NOT_CHECKED, serviceStatus, type DataSource } from './data-source-status';
import { describe, OBSERVATION_STALE_MS, type DescribeInput, type SourceWording } from './observed-status';
import { searchCoverageGaps } from './attention';

const at = new Date(2026, 11, 1, 9, 12).getTime();
const sample = serviceStatus({ configured: false, policy: 'ok', transport: null });
const rejected = serviceStatus({ configured: true, policy: 'rejected', transport: null });

const READY: DescribeInput = { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at };
const WIKI_READY: DescribeInput = { config: WIKI_NOT_CHECKED, observed: { states: ['ready'], at }, now: at };

/** The three sources as every surface would describe them, with some of them in another state. */
function gapsFor(over: Partial<Record<DataSource, DescribeInput>> = {}) {
  const statuses = {
    social: describe('social', READY), work: describe('work', READY), wiki: describe('wiki', WIKI_READY),
  } as Record<DataSource, SourceWording>;
  for (const [source, input] of Object.entries(over) as [DataSource, DescribeInput][]) statuses[source] = describe(source, input);
  return searchCoverageGaps(statuses);
}

suite('what a palette search could not cover', () => {
  it('says nothing when the searched sources are ready, not checked yet, or are not ones the palette searches', () => {
    expect(gapsFor()).toEqual([]);
    expect(gapsFor({ work: { config: NOT_CHECKED, observed: null, now: at } })).toEqual([]);
    expect(gapsFor({ social: { config: rejected, observed: null, now: at } })).toEqual([]);
    expect(gapsFor({ social: { config: UNAVAILABLE, observed: null, now: at } })).toEqual([]);
  });

  it('names an unreachable Work and an indexing Wiki, each in its own sentence', () => {
    const unreachable: DescribeInput = { config: NOT_CHECKED, observed: { state: 'unreachable', at }, now: at };
    const indexing: DescribeInput = { config: WIKI_NOT_CHECKED, observed: { states: ['indexing'], at }, now: at };
    expect(gapsFor({ work: unreachable })).toEqual(['Work is unreachable, so its cards were not searched.']);
    expect(gapsFor({ wiki: indexing })).toEqual(['Local Wiki is still indexing, so some pages may be missing.']);
    expect(gapsFor({ work: unreachable, wiki: indexing })).toHaveLength(2);
  });

  it('says a stale answer, a check under way and sample data plainly, without claiming more than was observed', () => {
    expect(gapsFor({ work: { config: NOT_CHECKED, observed: { state: 'reachable', at }, now: at + OBSERVATION_STALE_MS + 1000 } }))
      .toEqual(['Work was last reachable 09:12, so some cards may be missing.']);
    expect(gapsFor({ work: { config: CHECKING, observed: null, now: at } })).toEqual(['Work is still being checked, so some cards may be missing.']);
    expect(gapsFor({ work: { config: sample, observed: null, now: at } })).toEqual(['Work is on sample data, so only sample cards were searched.']);
  });
});
