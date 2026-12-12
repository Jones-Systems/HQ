// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { JonesReviewTargets, JonesTransport } from '@hq/contracts/jones-code';
import { brandId } from '../../../requests/src/validate.ts';
import { ThreadHandoff } from '../../sections/requests/ThreadHandoff.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { alpha, durableFixture, saveVersion } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const ready: NonNullable<JonesReviewTargets['dispatcher']> = {
  kind: 'dispatcher', token: 'slot', title: 'Review', projectLabel: 'Shop', environmentLabel: 'Studio',
  threadCreatedAt: '2026-01-01T00:00:00Z', link: 't3-thread://v2/studio/one', slotRevision: 7, slotStatus: 'ready',
};
const ordinary: JonesReviewTargets['threads'][number] = {
  ...ready, kind: 'thread', token: 'direct', link: 't3-thread://v2/studio/two', slotRevision: null, slotStatus: null,
};
const duplicate = { ...ordinary, token: 'alias', link: ready.link };
const targets: JonesReviewTargets = {
  environmentLabel: 'Studio', dispatcherStatus: 'ready', dispatcher: ready, threads: [duplicate, ordinary],
  projects: [{ kind: 'project', label: 'Shop', token: 'project' }], unavailableCount: 0,
};

async function review(initial = targets) {
  const f = durableFixture();
  f.fail(route => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  await saveVersion(f, alpha, { id: 'cart', sourceRevision: 'rev-cart' });
  const workspace = createDesignWorkspace(f.documents);
  const session = await workspace.closure.requests.create({ title: 'Cart', sources: [{
    projectId: brandId(alpha.id), viewId: brandId('view-main'), versionId: brandId('cart'), sourceRevision: 'rev-cart',
  }] });
  session.edit({ type: 'set-intent', intent: 'Align the price' });
  await session.flush();
  const copy = vi.fn(async (_text: string) => {});
  const call = vi.fn<(route: string, params: unknown) => Promise<unknown>>().mockResolvedValueOnce({ ok: true, value: initial });
  const host = { name: alpha.name, content: () => workspace.readContent(alpha),
    port: { call: call as unknown as JonesTransport['call'], copy } };
  render(<ThreadHandoff host={host} session={session} draft={session.state.draft!} />);
  fireEvent.click(screen.getByText('Review handoff'));
  await screen.findByText('Destination · Studio');
  const destination = screen.getByLabelText('Destination') as HTMLSelectElement;
  return { call, copy, session, destination };
}

it('suggests only the ready slot, keeps its same-title neighbor and stops on a post-freeze change', async () => {
  const { destination, call, copy, session } = await review();
  expect(destination.value).toBe(ready.token);
  expect(Array.from(destination.options, option => option.value)).toEqual([ready.token, ordinary.token, 'manual']);
  expect(screen.getByText(/Dispatcher is ready/).textContent).toContain('7');
  expect(screen.getByText(/downstream coding thread is unknown/)).toBeTruthy();
  call.mockResolvedValueOnce({ ok: true, value: ready })
    .mockResolvedValueOnce({ ok: true, value: { ...ready, slotStatus: 'routing' } });
  fireEvent.click(screen.getByText('Freeze, copy and open thread'));
  await screen.findByText(/The selection changed/);
  expect(session.state.packets).toHaveLength(1);
  expect(copy).not.toHaveBeenCalled();
  expect(call.mock.calls).toEqual([
    ['jonesCode.reviewTargets', {}], ['jonesCode.verifyReviewTarget', { token: ready.token }],
    ['jonesCode.verifyReviewTarget', { token: ready.token }],
  ]);
});

it('does not suggest a routing slot or redirect external material to a selected internal thread', async () => {
  const { destination, call, copy } = await review({
    ...targets, dispatcherStatus: 'routing', dispatcher: { ...ready, slotStatus: 'routing' },
  });
  expect(screen.getByText(/Dispatcher is routing/)).toBeTruthy();
  expect(destination.value).toBe('manual');
  expect(Array.from(destination.options, option => option.value)).toEqual([ordinary.token, 'manual']);
  fireEvent.change(destination, { target: { value: ordinary.token } });
  expect(screen.getByText(ordinary.link)).toBeTruthy();
  fireEvent.click(screen.getByLabelText('Could remove data or access'));
  const preview = screen.getByLabelText('Text to copy') as HTMLTextAreaElement;
  expect(preview.value).toContain('Origin: my feedback.');
  fireEvent.click(screen.getByLabelText('Includes someone else’s feedback'));
  expect(preview.value).toContain('Origin: external feedback.');
  expect(preview.value).toContain('May remove data or access.');
  expect(Array.from(destination.options, option => option.value)).toEqual(['manual']);
  expect(screen.queryByText('Choose another thread')).toBeNull();
  fireEvent.click(screen.getByText('Freeze and copy text'));
  await screen.findByText(/Copied the review text/);
  expect(copy.mock.calls).toEqual([[preview.value]]);
  expect(call.mock.calls).toEqual([['jonesCode.reviewTargets', {}]]);
});

it('withdraws the suggestion after a failed open check without changing the copied text or retrying', async () => {
  const { call, copy } = await review();
  const text = (screen.getByLabelText('Text to copy') as HTMLTextAreaElement).value;
  call.mockResolvedValueOnce({ ok: true, value: ready }).mockResolvedValueOnce({ ok: true, value: ready })
    .mockResolvedValueOnce({ ok: false, kind: 'unavailable' });
  fireEvent.click(screen.getByText('Freeze, copy and open thread'));
  await screen.findByText(/could not be reverified/);
  expect(screen.queryByText(/Dispatcher is ready/)).toBeNull();
  expect(screen.queryByText(ready.link)).toBeNull();
  expect(copy.mock.calls).toEqual([[text]]);
  expect((screen.getByLabelText('Text to copy') as HTMLTextAreaElement).value).toBe(text);
  expect(call.mock.calls.slice(3)).toEqual([['jonesCode.openReviewTarget', { token: ready.token }]]);
});

it('treats browsed names as candidates and rejects a resolved alias of the displayed Dispatcher', async () => {
  const { call, copy } = await review();
  call.mockResolvedValueOnce({ ok: true, value: [{ kind: 'thread', label: ready.title, token: 'pick' }] })
    .mockResolvedValueOnce({ ok: true, value: { ...targets, dispatcher: null, dispatcherStatus: 'not-requested', threads: [duplicate] } });
  fireEvent.click(screen.getByText('Choose another thread'));
  fireEvent.change(screen.getByLabelText('Jones Code project'), { target: { value: 'project' } });
  await screen.findByRole('option', { name: ready.title });
  fireEvent.change(screen.getByLabelText('Thread to check'), { target: { value: 'pick' } });
  await screen.findByText(/Can’t use this thread directly/);
  expect(screen.queryByText(ready.link)).toBeNull();
  expect((screen.getByRole('button', { name: 'Freeze and copy text' }) as HTMLButtonElement).disabled).toBe(true);
  expect(call.mock.calls.at(-1)).toEqual(['jonesCode.reviewTargets', { threadToken: 'pick' }]);
  expect(copy).not.toHaveBeenCalled();
});

it('opens a reverified internal destination only after explicit selection when the slot is unbound', async () => {
  const { destination, call, copy, session } = await review({
    ...targets, dispatcher: null, dispatcherStatus: 'unbound', threads: [ordinary],
  });
  expect(destination.value).toBe('manual');
  fireEvent.change(destination, { target: { value: ordinary.token } });
  call.mockResolvedValueOnce({ ok: true, value: ordinary }).mockResolvedValueOnce({ ok: true, value: ordinary })
    .mockResolvedValueOnce({ ok: true, value: { requested: true } });
  fireEvent.click(screen.getByText('Freeze, copy and open thread'));
  await waitFor(() => expect(call.mock.calls.at(-1)).toEqual(['jonesCode.openReviewTarget', { token: ordinary.token }]));
  expect(copy).toHaveBeenCalledTimes(1);
  expect(copy.mock.calls[0]![0]).not.toContain('for Dispatcher');
  expect(session.state.sends).toEqual([]);
});
