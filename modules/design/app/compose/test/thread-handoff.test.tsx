// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { JonesReviewTarget, JonesTransport } from '@hq/contracts/jones-code';
import { ThreadHandoff } from '../../sections/requests/ThreadHandoff.tsx';
import { prepareForRuns, prepareHandoff, reviewMessage, sourcesMatch, type HandoffInput } from '../../sections/requests/handoff.ts';
import { createAnnotationRequest } from '../annotation-request.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { alpha, durableFixture, png, saveVersion } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const dispatcher: JonesReviewTarget = {
  kind: 'dispatcher', slotRevision: 5, slotStatus: 'ready', token: 'opaque-one', title: 'Review studio', projectLabel: 'Tea',
  environmentLabel: 'Design', threadCreatedAt: '2026-12-01T16:00:00Z', link: 't3-thread://v2/env-one/thread-one',
};
const thread: JonesReviewTarget = { ...dispatcher, kind: 'thread', token: 'opaque-two', slotRevision: null, slotStatus: null,
  title: 'Review studio', link: 't3-thread://v2/env-one/thread-two' };
async function fixture(available: JonesReviewTarget = dispatcher) {
  const f = durableFixture();
  f.fail((route) => route === 'event.read' ? { ok: true, value: { events: [], status: { state: 'ok' } } } : undefined);
  await saveVersion(f, alpha, { id: 'cart', digest: f.store(png(7)), route: '/shop#cart', sourceRevision: 'rev-cart' });
  const workspace = createDesignWorkspace(f.documents);
  const source = (await workspace.annotationSessionFor(alpha, { selection: 'cart' }))!;
  source.controller.selectTool('comment');
  source.controller.draw('comment', [{ x: 30, y: 41 }], 'Align the price');
  const result = await createAnnotationRequest(workspace, alpha, source, source.controller.snapshot.editor.document.annotations[0]!);
  if (result.status !== 'saved') throw new Error('Expected a saved private request');
  const session = await workspace.closure.requests.open(result.requestId);
  const calls: string[] = [];
  const copy = vi.fn(async (_message: string) => { calls.push('copy'); });
  const state = { selected: available, failedOpen: false, connected: true };
  const call = vi.fn(async (route: string, params: unknown) => {
    calls.push(route);
    if (!state.connected) return { ok: false, kind: 'unavailable' };
    if (route === 'jonesCode.reviewTargets') return { ok: true, value: { environmentLabel: 'Design', dispatcher: available,
      dispatcherStatus: 'ready', threads: [thread], projects: [], unavailableCount: 0 } };
    if (route === 'jonesCode.verifyReviewTarget') return { ok: true, value: state.selected };
    if (route === 'jonesCode.openReviewTarget') {
      if (state.failedOpen) throw Error('lost reply');
      return { ok: true, value: { requested: true } };
    }
    throw new Error(`Unexpected IPC: ${route} ${JSON.stringify(params)}`);
  });
  const input: HandoffInput = { target: available, port: { call: call as unknown as JonesTransport['call'], copy },
    content: () => workspace.readContent(alpha), name: alpha.name, session, draft: session.state.draft!,
    flags: { external: false, destructive: false }, current: () => true };
  return { input, calls, call, copy, state, workspace };
}

describe('review before opening Jones Code', () => {
  it('does no lookup on mount, excludes external coding destinations and opens once with only a verified token', async () => {
    const { input, call, calls, copy, workspace } = await fixture();
    render(<ThreadHandoff host={input} session={input.session} draft={input.draft} />);
    expect(calls).toEqual([]);
    fireEvent.click(screen.getByText('Review handoff'));
    await screen.findByText(dispatcher.link);
    fireEvent.click(screen.getByLabelText('Includes someone else’s feedback'));
    const preview = screen.getByLabelText('Text to copy') as HTMLTextAreaElement;
    expect(preview.value).toContain('external feedback');
    expect(preview.value).toContain('Destructive changes are not authorized');
    expect(screen.queryByText('Choose another thread')).toBeNull();
    fireEvent.click(screen.getByLabelText('Could remove data or access'));
    const exact = preview.value;
    expect(exact).toContain('May remove data or access');
    expect(exact).toContain('/shop#cart');
    expect(exact).toContain('rev-cart');
    expect(exact).toContain('"x":30');
    expect(exact).toContain('Align the price');
    expect(input.session.state.packets).toHaveLength(0);
    const button = screen.getByText('Freeze, copy and open thread');
    fireEvent.click(button); fireEvent.click(button);
    await waitFor(() => expect(calls.at(-1)).toBe('jonesCode.openReviewTarget'));
    expect(copy.mock.calls).toEqual([[exact]]);
    expect(calls).toEqual(['jonesCode.reviewTargets', 'jonesCode.verifyReviewTarget', 'jonesCode.verifyReviewTarget', 'copy', 'jonesCode.openReviewTarget']);
    expect(call.mock.calls.at(-1)?.[1]).toEqual({ token: dispatcher.token });
    expect(JSON.stringify(call.mock.calls)).not.toContain('Align the price');
    const reopened = await workspace.closure.requests.open(input.session.state.requestId);
    expect(reopened.state.packets).toHaveLength(1);
    expect(reopened.state.sends).toEqual([]);
  });

  it('will not redirect to a same-title thread, changed slot, stale capture, or newly edited request', async () => {
    const { input, state, copy } = await fixture();
    state.selected = thread;
    expect((await prepareHandoff(input)).status).toBe('changed');
    state.selected = { ...dispatcher, slotRevision: 6 };
    expect((await prepareHandoff(input)).status).toBe('changed');
    const content = await input.content();
    expect(sourcesMatch(input.draft, { ...content, versions: content.versions.map((version) => ({ ...version,
      capture: { ...version.capture, captureDigest: 'changed' } })) })).toBe(false);
    state.selected = dispatcher;
    input.session.edit({ type: 'set-intent', intent: 'Changed' });
    expect((await prepareHandoff(input)).status).toBe('changed');
    await input.session.flush();
    expect(input.session.state.packets).toHaveLength(0);
    expect(copy).not.toHaveBeenCalled();
  });

  it('retains the existing freeze on copy-only and stops on a lost navigation reply', async () => {
    const { input, calls, copy, state } = await fixture();
    const expected = reviewMessage(input.draft, alpha.name, input.flags, null);
    expect((await prepareHandoff({ ...input, target: null })).status).toBe('copied');
    expect(copy).toHaveBeenCalledWith(expected);
    expect(calls).toEqual(['copy']);
    state.failedOpen = true;
    const outcome = await prepareHandoff({ ...input, draft: input.session.state.draft! });
    expect(outcome.status).toBe('open-unknown');
    expect(calls.filter((route) => route === 'jonesCode.openReviewTarget')).toHaveLength(1);
    expect(input.session.state.packets).toHaveLength(1);
  });

  it('never opens the app on clipboard failure or touches a destination after losing selection', async () => {
    const { input, calls, copy } = await fixture();
    expect((await prepareHandoff({ ...input, current: () => false })).status).toBe('changed');
    expect(calls).toEqual([]);
    copy.mockRejectedValueOnce(Error('unavailable'));
    expect((await prepareHandoff(input)).status).toBe('copy-unknown');
    expect(calls).not.toContain('jonesCode.openReviewTarget');
  });
});

const qualified = {
  ...dispatcher, delivery: {
    prefix: 'review-v1:destination:f084ae6d-2567-4f90-adb0-65a76c00c7ce:dispatcher:' + '9'.repeat(64) + ':',
    model: { provider: 'example', model: 'demo' },
  },
};

it('freezes the chosen source, model binding and both flags before opening Runs, without sending or copying', async () => {
  const { input, calls, copy } = await fixture(qualified);
  const open = vi.fn();
  render(<ThreadHandoff host={input} session={input.session} draft={input.draft} onPrepared={open} />);
  fireEvent.click(screen.getByText('Review handoff'));
  await screen.findByText(dispatcher.link);
  fireEvent.click(screen.getByLabelText('Includes someone else’s feedback'));
  fireEvent.click(screen.getByLabelText('Could remove data or access'));
  const prepare = screen.getByRole('button', { name: 'Prepare in Runs' });
  fireEvent.click(prepare);
  fireEvent.click(prepare);
  await waitFor(() => expect(open).toHaveBeenCalledTimes(1));
  const packet = input.session.state.packets[0]!;
  expect(open).toHaveBeenCalledWith(packet);
  expect(packet.destination).toEqual({ kind: 'existing-thread', label: 'Dispatcher · Review studio · Tea · Design',
    destinationId: qualified.delivery.prefix + '11' });
  expect(packet.annotations).toEqual(input.draft.annotations);
  expect(input.session.state.sends).toHaveLength(0);
  expect(copy).not.toHaveBeenCalled();
  expect(calls).toEqual(['jonesCode.reviewTargets', 'jonesCode.verifyReviewTarget', 'jonesCode.verifyReviewTarget']);
});

it('requires a fresh qualified identity and a safe origin before binding', async () => {
  const { input, state } = await fixture(qualified);
  state.selected = { ...qualified, delivery: { ...qualified.delivery, model: { provider: 'example', model: 'different' } } };
  expect(await prepareForRuns(input)).toMatchObject({ status: 'changed' });
  expect(await prepareForRuns({ ...input, target: { ...thread, delivery: { ...qualified.delivery,
    prefix: qualified.delivery.prefix.replace(':dispatcher:', ':thread:') } },
    flags: { external: true, destructive: false } })).toMatchObject({ status: 'changed' });
  expect(input.session.state.packets).toHaveLength(0);
  expect(input.session.state.draft).toBe(input.draft);
  expect(input.session.state.sends).toHaveLength(0);
});
