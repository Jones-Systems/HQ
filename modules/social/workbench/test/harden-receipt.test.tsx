import { appendFileSync } from 'node:fs';
import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_IDS, resetSocialSessions } from '../../core';
import { draftFromResult, runCitation } from '../citation';
import { setup } from './support';

afterEach(() => { cleanup(); resetSocialSessions(); });

describe('harden: receipts', () => {
  it('reads one receipt, not the whole workspace, when a run that had already finished is opened', async () => {
    const s = setup({ destination: 'runs' });
    const buttons = await screen.findAllByRole('button', { name: /^Open receipt/ });
    const count = (method: string) => s.recorded.calls().filter((call) => call.method === method).length;
    const before = count('snapshot');
    const finished = document.querySelector<HTMLElement>(`[data-run-row="${FIXTURE_IDS.exampleRun}"]`) ?? buttons.at(-1)!;
    fireEvent.click(finished);
    await waitFor(() => expect(count('run')).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 30));
    if (process.env.OUT) appendFileSync(process.env.OUT, ['run reads', count('run'), '| extra workspace reads', count('snapshot') - before].join(' ') + '\n');
    expect(count('snapshot') - before).toBe(0);
  });

  it('never cuts a character in half when a long result starts a draft', () => {
    const run = { id: 'a'.repeat(32), tool: 'x-studio' as const, is_example: 0 as const, created_at: '2026-10-20T00:00:00+00:00', finished_at: null };
    const summary = { heading: 'h', draftText: `${'a'.repeat(199)}🎉 more` } as never;
    const draft = draftFromResult(run, 'X studio', summary, runCitation(run, 'X studio', 'p'), []);
    expect(draft.title.isWellFormed()).toBe(true);
  });
});
