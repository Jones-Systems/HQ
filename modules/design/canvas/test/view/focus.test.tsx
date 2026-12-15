// @vitest-environment happy-dom
/**
 * Flow chips and focus: a chip per saved flow in the toolbar row, and focusing one fades the other flows' threads and
 * replaces every card outside it with a dashed outline and its name. Session-only: nothing here is stored or written.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { arrangementKey, encodeArrangement } from '../../src/codec.ts';
import { createFakeStorage } from '../../src/fakes.ts';
import type { CanvasFlowChip, CanvasLink } from '../../src/links.ts';
import { createProviderRegistry } from '../../src/providers.ts';
import { CanvasWorkspace } from '../../src/view/CanvasWorkspace.tsx';
import { A, B, C, CANVAS, PROJECT, VIEWS, sampleArrangement, sampleProvider } from '../fixtures.ts';

afterEach(() => { cleanup(); document.body.replaceChildren(); vi.restoreAllMocks(); });

const end = (revision: string) => ({ providerId: String(VIEWS), revision });
const checkout: CanvasFlowChip = { id: 'f-checkout', title: 'Checkout', screens: [end('version-1'), end('version-2'), end('version-404')], issues: 1 };
const pricing: CanvasFlowChip = { id: 'f-pricing', title: 'Pricing tour', screens: [end('version-7')], issues: 0 };
const links: readonly CanvasLink[] = [
  { id: 'f-checkout:go', from: end('version-1'), to: end('version-2'), label: 'Continue', kind: 'forward', group: 'Checkout', flow: 'f-checkout' },
  { id: 'f-pricing:go', from: end('version-2'), to: end('version-7'), label: 'See prices', kind: 'forward', group: 'Pricing tour', flow: 'f-pricing' },
];

function setup(flows: readonly CanvasFlowChip[] = [checkout, pricing]) {
  const registry = createProviderRegistry();
  registry.register(sampleProvider());
  const storage = createFakeStorage({ [arrangementKey(CANVAS)]: encodeArrangement(sampleArrangement()) });
  const view = render(<CanvasWorkspace projectId={PROJECT} canvasId={CANVAS} storage={storage} registry={registry} ids={{ next: (kind: string) => `${kind}-1` } as never} links={links} flows={flows} />);
  return { ...view, storage };
}
const ready = async () => {
  await act(async () => { await Promise.resolve(); });
  if (!document.querySelector(`[data-node-id="${A}"]`)) {
    await waitFor(() => expect(document.querySelector(`[data-node-id="${A}"]`)).not.toBeNull());
  }
};
const chip = (name: RegExp) => within(screen.getByRole('group', { name: 'Flows' })).getByRole('button', { name });
const card = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!;

describe('flow chips', () => {
  it('shows one per flow with how many of its screens are placed, and a mark and a number when links are broken', async () => {
    setup();
    await ready();
    const checkoutChip = chip(/^Checkout, 2 of 3 screens placed, 1 broken link/);
    expect(screen.getByRole('button', { name: 'Checkout · Continue' })).not.toBe(checkoutChip);
    expect(checkoutChip.textContent).toContain('2 of 3 placed');
    expect(checkoutChip.textContent).toContain('⚠ 1');
    expect(chip(/^Pricing tour, 1 of 1 screens placed\./).textContent).not.toContain('⚠');
    expect(checkoutChip.getAttribute('aria-pressed')).toBe('false');
  });

  it('shows no chips when the project has no flows', async () => {
    setup([]);
    await ready();
    expect(document.querySelector('.hq-canvas-flow-chip')).toBeNull();
  });
});

describe('focusing a flow', () => {
  it('keeps its cards, outlines every other card with its name and draws no capture for it, and fades the other flows’ threads', async () => {
    const { container } = setup();
    await ready();
    fireEvent.click(chip(/^Checkout/));
    expect(chip(/^Checkout/).getAttribute('aria-pressed')).toBe('true');
    expect(document.querySelector('[data-hq-canvas-live]')?.textContent).toMatch(/Focused on Checkout\. Escape leaves focus\./);
    expect(container.querySelector('.hq-canvas-focus-banner')?.textContent).toBe('Focused on Checkout · 3 screens · Esc to leave');
    // Cards in the flow are drawn as they are; the one outside is an outline with its name and no card.
    expect(card(A).hasAttribute('data-outside')).toBe(false);
    expect(card(A).querySelector('.hq-canvas-card')).not.toBeNull();
    expect(card(B).hasAttribute('data-outside')).toBe(false);
    expect(card(C).hasAttribute('data-outside')).toBe(true);
    expect(card(C).querySelector('.hq-canvas-card')).toBeNull();
    expect(card(C).querySelector('.hq-canvas-outline-card')?.textContent).toBe('Pricing v7');
    // The other flow's thread and label are faded; this flow's are not.
    expect(container.querySelector('[data-link-id="f-pricing:go"].hq-canvas-link')?.hasAttribute('data-dim')).toBe(true);
    expect(container.querySelector('[data-link-id="f-checkout:go"].hq-canvas-link')?.hasAttribute('data-dim')).toBe(false);
    expect(container.querySelector('[data-link-id="f-checkout:go"].hq-canvas-link')?.hasAttribute('data-focused')).toBe(true);
  });

  it('is left by Escape or by pressing the chip again, and every card comes back', async () => {
    const { container } = setup();
    await ready();
    fireEvent.click(chip(/^Checkout/));
    expect(card(C).hasAttribute('data-outside')).toBe(true);
    fireEvent.keyDown(screen.getByRole('application'), { key: 'Escape' });
    expect(container.querySelector('.hq-canvas-focus-banner')).toBeNull();
    expect(card(C).hasAttribute('data-outside')).toBe(false);
    expect(card(C).querySelector('.hq-canvas-card')).not.toBeNull();
    fireEvent.click(chip(/^Pricing tour/));
    expect(container.querySelector('.hq-canvas-focus-banner')?.textContent).toMatch(/Focused on Pricing tour · 1 screen · /);
    fireEvent.click(chip(/^Pricing tour/));
    expect(container.querySelector('.hq-canvas-focus-banner')).toBeNull();
  });

  it('moving to another flow replaces the focus rather than adding to it', async () => {
    setup();
    await ready();
    fireEvent.click(chip(/^Checkout/));
    fireEvent.click(chip(/^Pricing tour/));
    expect(chip(/^Checkout/).getAttribute('aria-pressed')).toBe('false');
    expect(card(A).hasAttribute('data-outside')).toBe(true);
    expect(card(C).hasAttribute('data-outside')).toBe(false);
  });

  it('changes nothing that is stored: the arrangement document is not written', async () => {
    const { storage } = setup();
    await ready();
    const before = storage.writes.length;
    fireEvent.click(chip(/^Checkout/));
    fireEvent.click(chip(/^Checkout/));
    expect(storage.writes.length).toBe(before);
  });
});
