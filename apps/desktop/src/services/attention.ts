import type { StatusTone } from '@hq/ui';
import { LEVEL_ATTENTION, LEVEL_TONE, SOURCE_LEVELS, SOURCE_NAMES, type DataSource, type SourceLevel } from './data-source-status';
import type { SourceWording } from './observed-status';

/** The rail's domains that follow a data source. Design has no remote source, so it never shows attention. */
export const DOMAIN_SOURCE = { social: 'social', work: 'work', wiki: 'wiki' } as const satisfies Readonly<Record<string, DataSource>>;

/** One source that needs a look: the kit shape and the word, both taken from the same derived wording as every other surface. */
export interface Attention { readonly tone: StatusTone; readonly word: string }
/** `null` for a source that needs nothing (ready, not yet checked, or sample data, which the status line already says). */
export function attentionOf(wording: SourceWording): Attention | null {
  return LEVEL_ATTENTION[wording.level] ? { tone: LEVEL_TONE[wording.level], word: wording.label } : null;
}

export interface SourcesSummary {
  /** The worst level among the sources. */
  readonly level: SourceLevel;
  readonly tone: StatusTone;
  /** How many sources sit at that worst level. */
  readonly count: number;
  /** The short sentence on the top-bar chip, such as "Work unreachable" or "2 on sample data". */
  readonly sentence: string;
}

/** `HH:MM` out of a stale source's detail ("09:12 · not rechecked since"). */
const clockOf = (wording: SourceWording) => /^\d{2}:\d{2}/u.exec(wording.detail)?.[0] ?? '';

/** Worst first: failed, unreachable, unavailable, last reachable, limited, checking, sample data, then ready. */
export function summarizeSources(statuses: Readonly<Record<DataSource, SourceWording>>): SourcesSummary {
  const entries = (Object.keys(statuses) as DataSource[]).map(source => ({ source, wording: statuses[source] }));
  const level = SOURCE_LEVELS.find(candidate => entries.some(entry => entry.wording.level === candidate)) ?? 'ready';
  const worst = entries.filter(entry => entry.wording.level === level);
  const count = worst.length;
  const first = worst[0];
  const name = first ? SOURCE_NAMES[first.source].replace(/^Local /u, '') : '';
  const lead = count === 1 ? name : String(count);
  let sentence: string;
  switch (level) {
    case 'failed': sentence = `${lead} failed`; break;
    case 'unreachable': sentence = `${lead} unreachable`; break;
    case 'unavailable': sentence = `${lead} unavailable`; break;
    case 'stale': sentence = count === 1 ? `${name} last reachable ${clockOf(first!.wording)}`.trim() : `${lead} last reachable`; break;
    case 'limited': sentence = `${lead} limited`; break;
    case 'checking': sentence = count === 1 ? `${name} ${first!.wording.label.replace(/…$/u, '').toLowerCase()}` : `${lead} checking`; break;
    case 'sample': sentence = worst.every(entry => entry.wording.label.startsWith('Sample data')) ? `${lead} on sample data` : `${lead} not set up`; break;
    case 'unchecked': sentence = 'Sources not checked'; break;
    default: sentence = 'Sources ready';
  }
  return { level, tone: LEVEL_TONE[level], count, sentence };
}
