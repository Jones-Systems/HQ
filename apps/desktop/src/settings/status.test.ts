import { expect, it } from 'vitest';
import { describe } from '../services/observed-status';
import { NOT_CHECKED } from '../services/data-source-status';
import { chipFor, detailFor, projectsSummary } from './status';

it.each(['reachable', 'unreachable'] as const)('keeps the shared %s observation and timestamp in Settings', state => {
  const status = describe('work', { config: NOT_CHECKED, observed: { state, at: 1_800_000_000_000 } });
  const chip = chipFor(status);
  expect(chip).toMatchObject({ label: status.label, tone: status.indicator, detail: status.detail });
  expect(detailFor('work', status)).toBe(status.text);
});

it('distinguishes an enrolled but unread project source from a ready catalog and from a missing bridge', () => {
  const source = { sourceId: 'local', hostId: 'device', rootId: 'root', generation: 0, kind: 'local', label: 'Folder', lastSuccessAt: null } as const;
  expect(projectsSummary([{ ...source, state: 'not-configured' }]).chip.label).toBe('Needs refresh');
  expect(projectsSummary([{ ...source, state: 'ready' }], true).chip.label).toBe('Status unavailable');
  expect(projectsSummary(undefined).chip.label).toBe('Unavailable');
  expect(projectsSummary([]).detail).toContain('Design → Projects');
});
