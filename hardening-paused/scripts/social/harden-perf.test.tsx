import { appendFileSync } from 'node:fs';
import { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, it } from 'vitest';
import { createFixtureWorkspace, resetSocialSessions, type Draft } from '../../core';
import { SocialContent } from '..';
afterEach(() => { cleanup(); resetSocialSessions(); });
const NOW = () => new Date('2026-10-20T12:00:00Z');
const drafts = (n: number): Draft[] => Array.from({ length: n }, (_, i) => ({ id: i.toString(16).padStart(32, '0'), title: `Draft ${i}`, body: 'word '.repeat(200), brand_id: 'default', channel: 'X', planned_date: '2026-10-21', archived: 0, version: 1, updated_at: '2026-10-20T00:00:00+00:00', links: [] } as unknown as Draft));
describe('perf', () => {
  for (const n of [20, 500, 1000]) it(`keystroke with ${n}`, async () => {
    const fixture = createFixtureWorkspace({ seed: { brands: [{ id: 'default', name: 'My workspace' }], content: drafts(n), runs: [] } });
    function Host() { const [c, set] = useState(`library/${'0'.repeat(32)}`); return <SocialContent port={fixture.port} projectId="fixture-project" destination={c} now={NOW} navigate={set} />; }
    render(<Host />);
    const box = await screen.findByRole('textbox', { name: 'Title' }, { timeout: 20000 });
    const times: number[] = [];
    for (let i = 0; i < 12; i++) { const t = performance.now(); fireEvent.change(box, { target: { value: `Draft 0 ${'x'.repeat(i + 1)}` } }); times.push(performance.now() - t); }
    times.sort((a, b) => a - b);
    appendFileSync('/tmp/claude-0/s/438329747010/scratchpad/social/perf.txt', `drafts=${n} median keystroke ${times[6]!.toFixed(1)} ms` + '\n');
  }, 60000);
});
