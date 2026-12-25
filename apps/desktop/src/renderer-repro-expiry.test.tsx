// @vitest-environment happy-dom
// A Work card left open keeps its links usable. The card gets no `now`, exactly as the desktop mounts it.
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReferencePort } from '@hq/ui';
import { HQ_REFERENCES_FEATURE, useWorkState } from '../../../modules/work/core';
import { CardDetail } from '../../../modules/work/detail';
import { item, setup } from '../../../modules/work/board/test/fixtures';
import { envelope } from '../../../modules/work/references/test/fixtures';
import { resetWorkSessions } from '../../../modules/work/nav/session';

afterEach(() => { cleanup(); resetWorkSessions(); vi.useRealTimers(); });

it('K: a link on an open card can still be opened after six minutes', async () => {
  const env = await setup({ items: [item('source', 'Source', 'inbox', 1, { references: [{ id: 'ref-0001', kind: 'hq', label: envelope.title, target: envelope }] })], features: [HQ_REFERENCES_FEATURE] });
  vi.useFakeTimers({ now: new Date() });
  const resolve = vi.fn(async () => ({ status: 'available' as const, observedAt: new Date().toISOString(), latestTitle: envelope.title, latestRevision: '1' }));
  const port: ReferencePort = { find: async () => [], resolve, open: vi.fn() };
  function Host() {
    const state = useWorkState(env.store, { pollMs: 5000 });
    return <CardDetail store={env.store} state={state} feedback={env.feedback} detail={env.detail} itemId="source" projectId={envelope.projectId} references={port} onClose={() => {}} />;
  }
  render(<Host />);
  const button = () => screen.getByRole('button', { name: `Open ${envelope.title}` });
  const look = () => `${document.querySelector('.hq-reference')?.getAttribute('data-reference-status')} disabled=${button().hasAttribute('disabled')} resolves=${resolve.mock.calls.length}`;
  await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
  const early = look();
  await act(async () => { await vi.advanceTimersByTimeAsync(6 * 60_000); });
  const late = look();
  const controls = screen.getAllByRole('button').map(b => b.getAttribute('aria-label') ?? b.textContent).filter(t => /check|refresh|retry/i.test(t ?? ''));
  console.log(JSON.stringify({ early, late, controls }));
  expect(button().hasAttribute('disabled')).toBe(false);
});
