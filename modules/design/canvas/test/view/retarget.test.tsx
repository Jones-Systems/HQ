// @vitest-environment happy-dom
/**
 * Fixing a broken link from the board: the broken stub's pill asks where the link should go (a screen of the flow, Back,
 * or out of the flow), nothing is written until a choice is made, and the write goes on the same Undo as a new link.
 * The write itself is the host's port; here it is a fake that records what it was asked.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { toastStore } from '@hq/ui';
import { arrangementKey, encodeArrangement } from '../../src/codec.ts';
import type { ConnectPort, RetargetChoice, RetargetChoices } from '../../src/connect.ts';
import { createFakeStorage } from '../../src/fakes.ts';
import type { CanvasStub } from '../../src/links.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasWorkspace } from '../../src/view/CanvasWorkspace.tsx';
import { CANVAS, PROJECT, VIEWS, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); toastStore.dismiss(); document.body.replaceChildren(); vi.restoreAllMocks(); });

const end = (revision: string) => ({ providerId: String(VIEWS), revision });
const broken: CanvasStub = { id: 'f-checkout:h-promo', from: end('version-2'), kind: 'broken', label: 'No screen', detail: 'Promo', group: 'Checkout', flow: 'f-checkout', hotspot: 'h-promo', open: vi.fn() };
const choices: RetargetChoices = {
  label: 'Promo', flowTitle: 'Checkout',
  screens: [
    { id: 'cart', title: 'Cart', detail: '/cart', current: false },
    { id: 'payment', title: 'Payment', detail: '/pay · declined', current: true },
  ],
};

interface Calls { readonly options: [string, string][]; readonly apply: [string, string, RetargetChoice][]; readonly undo: number[] }

function setup(options: { withRetarget?: boolean; choices?: RetargetChoices | null; readOnly?: boolean } = {}) {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  const calls: Calls = { options: [], apply: [], undo: [] };
  const port: ConnectPort = {
    canConnect: () => true,
    link: async () => ({ status: 'refused', message: 'not used here' }),
    ...(options.withRetarget === false ? {} : {
      retarget: {
        options: async (flow, hotspot) => { calls.options.push([flow, hotspot]); return options.choices === undefined ? choices : options.choices; },
        apply: async (flow, hotspot, choice) => {
          calls.apply.push([flow, hotspot, choice]);
          return {
            status: 'linked', flowTitle: 'Checkout', summary: 'pointed Promo at Cart', message: 'Promo now goes to Cart', spoken: 'Promo now goes to Cart.',
            undo: async () => { calls.undo.push(calls.apply.length); return { ok: true }; }, redo: async () => ({ ok: true }),
          };
        },
      },
    }),
  };
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(sampleArrangement()) });
  const view = render(<CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={storage} registry={registry} ids={{ next: (kind: string) => `${kind}-1` } as never}
    session={{ camera: { x: 0, y: 0, zoom: 1 }, selection: [], focusId: null }} stubs={[broken]} connect={port} />);
  return { ...view, calls };
}

const ready = async () => {
  await act(async () => { await Promise.resolve(); });
  if (!document.querySelector('.hq-canvas-stub-pill[data-stub-id="f-checkout:h-promo"]')) {
    await waitFor(() => expect(document.querySelector('.hq-canvas-stub-pill[data-stub-id="f-checkout:h-promo"]')).not.toBeNull());
  }
};
const pill = () => document.querySelector<HTMLElement>('.hq-canvas-stub-pill[data-stub-id="f-checkout:h-promo"]')!;
const panel = () => screen.getByRole('dialog', { name: 'Where should Promo go?' });
const live = () => document.querySelector('[data-hq-canvas-live]')!.textContent?.replace(/\u00a0/gu, '') ?? '';
const toasts = () => toastStore.getSnapshot().map((toast) => toast.title);

describe('the broken stub’s pill', () => {
  it('asks where the link should go, and its tooltip says so', async () => {
    const { calls } = setup();
    await ready();
    expect(pill().getAttribute('title')).toBe('Checkout: Promo · Choose where it goes');
    fireEvent.click(pill());
    await waitFor(() => expect(panel()).toBeTruthy());
    expect(calls.options).toEqual([['f-checkout', 'h-promo']]);
    expect(broken.open).not.toHaveBeenCalled();
    expect(live()).toBe('Where should Promo go? Choose a screen, Back, or leaving the flow. Escape cancels.');
  });

  it('lists the flow’s screens with route and state, checks the current target, and offers Back and Leave the flow', async () => {
    setup();
    await ready();
    fireEvent.click(pill());
    await waitFor(() => expect(panel()).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Cart, /cart' })).toBeTruthy();
    const current = screen.getByRole('button', { name: 'Payment, /pay · declined, current target' });
    expect(current.hasAttribute('data-current')).toBe(true);
    expect(current.textContent).toContain('✓');
    expect(screen.getByRole('button', { name: /^↶ Back/u })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^↗ Leave the flow…/u })).toBeTruthy();
  });

  it('writes nothing until a choice is made, and Escape leaves the link as it was', async () => {
    const { calls } = setup();
    await ready();
    fireEvent.click(pill());
    await waitFor(() => expect(panel()).toBeTruthy());
    fireEvent.keyDown(panel(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(calls.apply).toEqual([]);
    expect(live()).toBe('Nothing was changed.');
  });

  it('choosing a screen writes it, says what the link does now, and offers Undo', async () => {
    const { calls } = setup();
    await ready();
    fireEvent.click(pill());
    await waitFor(() => expect(panel()).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Cart, /cart' }));
    await waitFor(() => expect(calls.apply).toEqual([['f-checkout', 'h-promo', { kind: 'screen', screenId: 'cart' }]]));
    await waitFor(() => expect(toasts()).toContain('Promo now goes to Cart'));
    expect(live()).toBe('Promo now goes to Cart.');
    expect(screen.queryByRole('dialog')).toBeNull();
    const toast = toastStore.getSnapshot().find((candidate) => candidate.title === 'Promo now goes to Cart')!;
    await toast.action!.onAction();
    await waitFor(() => expect(calls.undo).toEqual([1]));
  });

  it('Back writes a back link', async () => {
    const { calls } = setup();
    await ready();
    fireEvent.click(pill());
    await waitFor(() => expect(panel()).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /^↶ Back/u }));
    await waitFor(() => expect(calls.apply).toEqual([['f-checkout', 'h-promo', { kind: 'back' }]]));
  });

  it('leaving the flow takes an http(s) address and only then lets it be used', async () => {
    const { calls } = setup();
    await ready();
    fireEvent.click(pill());
    await waitFor(() => expect(panel()).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /^↗ Leave the flow…/u }));
    const field = screen.getByLabelText('Address to leave to') as HTMLInputElement;
    const use = screen.getByRole('button', { name: 'Use this address' }) as HTMLButtonElement;
    expect(use.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'not an address' } });
    expect(use.disabled).toBe(true);
    fireEvent.change(field, { target: { value: 'https://shop.example/receipt' } });
    expect(use.disabled).toBe(false);
    expect(screen.getByText('Recorded with the link and never opened.')).toBeTruthy();
    fireEvent.click(use);
    await waitFor(() => expect(calls.apply).toEqual([['f-checkout', 'h-promo', { kind: 'external', url: 'https://shop.example/receipt' }]]));
  });

  it('says so when the link is no longer in the flow, and opens nothing', async () => {
    setup({ choices: null });
    await ready();
    fireEvent.click(pill());
    await waitFor(() => expect(toasts()).toContain('That link is no longer in the flow, so there is nothing to change.'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps opening the flow when the host can’t rewrite links', async () => {
    setup({ withRetarget: false });
    await ready();
    expect(pill().getAttribute('title')).toBe('Checkout: Promo · Open the flow');
    fireEvent.click(pill());
    expect(broken.open).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});


it.each(['{Enter}', ' '])('activates a focused broken-link pill with %s', async (key) => {
  const { calls } = setup();
  await ready();
  pill().focus();
  await userEvent.setup().keyboard(key);
  await waitFor(() => expect(panel()).toBeTruthy());
  expect(calls.options).toEqual([['f-checkout', 'h-promo']]);
});
