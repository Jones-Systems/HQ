import { DOMAIN_IDS, type ReferenceEnvelope, type ReferencePort } from '@hq/contracts';
import type { DesignQuickOpen, SavedTarget } from '../../../modules/design/app/compose/quick-open.ts';
import { rank } from './navigation/match';

export type { DesignQuickOpen, SavedTarget };
export type SavedMatch = SavedTarget & { readonly keywords?: readonly string[] };

export interface SearchState {
  readonly status: 'idle' | 'pending' | 'done' | 'failed';
  readonly results: readonly ReferenceEnvelope[];
  readonly saved?: readonly SavedMatch[];
  readonly gaps?: readonly string[];
}

const SEARCH_DEADLINE_MS = 1_500;

/** Publish local matches as soon as they arrive. A slow service must not delay opening a saved screen. */
export function searchWithDesign(source: DesignQuickOpen, port: Pick<ReferencePort, 'find'> | undefined,
  projectId: string, query: string, limit: number, controller: AbortController, publish: (state: SearchState) => void) {
  const { signal } = controller;
  const mode = source.snapshot();
  const gaps: string[] = [];
  let saved: readonly SavedMatch[] = [];
  let links: readonly ReferenceEnvelope[] = [];
  let other: readonly ReferenceEnvelope[] = [];
  let pending = 0;
  const timeout = setTimeout(() => {
    pending = 0;
    gaps.push('Some sources took too long to respond.');
    update();
    controller.abort();
  }, SEARCH_DEADLINE_MS);
  signal.addEventListener('abort', () => clearTimeout(timeout), { once: true });
  const update = () => {
    if (signal.aborted || source.snapshot() !== mode) return;
    if (!pending) clearTimeout(timeout);
    publish({ status: pending ? 'pending' : 'done', results: [...links, ...other], saved, gaps: [...gaps] });
  };
  function collect<T>(operation: Promise<T>, receive: (result: T) => void, failure: string) {
    pending++;
    void operation.then(value => {
      if (!signal.aborted && source.snapshot() === mode) receive(value);
    }).catch(() => { gaps.push(failure); }).finally(() => { pending--; update(); });
  }
  if (query.length > 500) {
    gaps.push('Shorten your search to 500 characters to look up saved items.');
    update();
    return;
  }
  if (mode === 'sample') gaps.push('Leave the sample workspace to search saved Design projects.');
  else if (mode === 'unavailable') gaps.push('Saved Design projects are unavailable.');
  else {
    collect(source.list(query, signal), result => {
      const candidates = result.items.map(item => 'versionId' in item
        ? { ...item, keywords: [item.projectName, `v${item.ordinal}`] } : item);
      saved = rank(candidates, query).slice(0, limit);
      if (result.partial) gaps.push('Some Design projects or screen versions could not be searched.');
    }, 'Saved Design projects could not be searched.');
    if (port) collect(source.links(projectId, query, limit, signal), value => { links = value; },
      'Some Design requests or references could not be searched.');
  }
  // The general Design provider also walks project content. The palette already owns that read.
  // One read per domain: a single call asks them in turn, so one slow service would hold back the others past the deadline.
  if (port) for (const domain of DOMAIN_IDS) if (domain !== 'design') {
    collect(port.find(query, { projectId, limit, domains: [domain] }),
      value => { other = [...other, ...value]; }, 'Other HQ records could not be searched.');
  }
  if (!pending) update();
}
