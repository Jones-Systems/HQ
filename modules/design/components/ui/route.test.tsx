// @vitest-environment happy-dom
/**
 * Components follows the route when a host gives it one: `tokens`, `motion` and a library entry are addresses, choosing
 * a tab or an entry asks the host to navigate instead of switching in place, and an address this library doesn't have
 * says so. Without a route the tabs keep their own state, as the isolated preview needs.
 */
import { act, cleanup, fireEvent, render, waitFor, within } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SYNTHETIC_BUTTON, SYNTHETIC_CARD, SYNTHETIC_MOTION, SYNTHETIC_SYSTEM } from '../src/fixtures.ts';
import { webCryptoDigest } from '../src/model/jcs.ts';
import { createFakeClock, createMemoryStorage } from '../src/workspace/fakes.ts';
import { ComponentLibrary } from '../src/workspace/library.ts';
import { ComponentsWorkspace } from './ComponentsWorkspace.tsx';
import type { ComponentsWorkspaceProps } from './ComponentsWorkspace.tsx';

afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-hq-motion'); vi.restoreAllMocks(); });

async function seed(parts: { components?: boolean; system?: boolean; motion?: boolean } = {}) {
  const { components = true, system = true, motion = true } = parts;
  const library = new ComponentLibrary(createMemoryStorage(), webCryptoDigest);
  if (components) { await library.saveSource(SYNTHETIC_BUTTON); await library.saveSource(SYNTHETIC_CARD); }
  if (system) await library.saveDesignSystem(SYNTHETIC_SYSTEM);
  if (motion && components) await library.saveMotionStudy(SYNTHETIC_MOTION);
  return library;
}

function mount(library: ComponentLibrary, props: Partial<ComponentsWorkspaceProps> = {}): RenderResult {
  document.documentElement.setAttribute('data-hq-motion', 'reduce');
  return render(<ToastStoreProvider store={createToastStore()}>
    <ComponentsWorkspace library={library} clock={createFakeClock()} appearance="light" {...props} />
  </ToastStoreProvider>);
}

const selectedTab = (view: RenderResult) => view.getAllByRole('tab').find((tab) => tab.getAttribute('aria-selected') === 'true')?.textContent;
const current = (view: RenderResult) => view.getByRole('navigation', { name: 'Components' }).querySelector('[aria-current="true"]')?.textContent;

describe('Components follows the route', () => {
  it('shows the view the route names, and the entry it names', async () => {
    const library = await seed();
    const tokens = mount(library, { view: 'tokens', onNavigate: () => undefined });
    await tokens.findByRole('tabpanel');
    expect(selectedTab(tokens)).toBe('Tokens');
    tokens.unmount();

    const motion = mount(library, { view: 'motion', onNavigate: () => undefined });
    await motion.findByRole('tabpanel');
    expect(selectedTab(motion)).toBe('Motion');
    motion.unmount();

    const entry = mount(library, { view: 'components', itemId: 'synthetic-card', onNavigate: () => undefined });
    await entry.findByRole('navigation', { name: 'Components' });
    await vi.waitFor(() => expect(current(entry)).toMatch(/Synthetic Card/));
  });

  it('asks the host to navigate on a tab or an entry, and does not switch by itself', async () => {
    const onNavigate = vi.fn();
    const view = mount(await seed(), { view: 'components', onNavigate });
    await view.findByRole('navigation', { name: 'Components' });
    fireEvent.click(view.getByRole('tab', { name: 'Tokens' }));
    expect(onNavigate).toHaveBeenLastCalledWith({ view: 'tokens' });
    expect(selectedTab(view)).toBe('Components');
    fireEvent.click(within(view.getByRole('navigation', { name: 'Components' })).getByRole('button', { name: /Synthetic Card/ }));
    expect(onNavigate).toHaveBeenLastCalledWith({ view: 'components', itemId: 'synthetic-card' });
  });

  it('says so when the route names a component this library does not have, and still shows one', async () => {
    const view = mount(await seed(), { view: 'components', itemId: 'no-such-thing', onNavigate: () => undefined });
    await view.findByText(/That component isn’t in this library/);
    expect(view.getByText(/“no-such-thing” isn’t one of this project’s components/)).toBeTruthy();
    await vi.waitFor(() => expect(current(view)).toBeTruthy());
  });

  it('asks the host to open a single filter match and waits for the routed destination', async () => {
    const library = await seed();
    const onNavigate = vi.fn();
    const view = mount(library, { view: 'components', itemId: 'synthetic-button', onNavigate });
    await view.findByRole('heading', { name: /Synthetic Button/ });
    const search = view.getByRole('searchbox');
    fireEvent.change(search, { target: { value: 'card' } });
    expect(onNavigate).not.toHaveBeenCalled();
    fireEvent.keyDown(search, { key: 'Enter' });
    expect(onNavigate).toHaveBeenCalledWith({ view: 'components', itemId: 'synthetic-card' });
    expect(view.getByRole('heading', { name: /Synthetic Button/ })).toBeTruthy();
  });

  it('ignores a late open after returning to the shown item and falls back to the first for an unknown address', async () => {
    const library = await seed();
    const store = createToastStore();
    const tree = (itemId: string) => <ToastStoreProvider store={store}>
      <ComponentsWorkspace library={library} clock={createFakeClock()} appearance="light" view="components" itemId={itemId} />
    </ToastStoreProvider>;
    const view = render(tree('synthetic-button'));
    await view.findByRole('heading', { name: /Synthetic Button/ });
    let finish!: () => void;
    const pending = vi.spyOn(library, 'getVariants').mockImplementationOnce(() => new Promise((resolve) => {
      finish = () => resolve(null);
    }));
    view.rerender(tree('synthetic-card'));
    await waitFor(() => expect(pending).toHaveBeenCalled());
    view.rerender(tree('synthetic-button'));
    await act(async () => { finish(); });
    expect(current(view)).toMatch(/Synthetic Button/);
    view.rerender(tree('synthetic-card'));
    await view.findByRole('heading', { name: /Synthetic Card/ });
    view.rerender(tree('missing-item'));
    await view.findByRole('heading', { name: /Synthetic Button/ });
    expect(view.getByText(/That component isn’t in this library/)).toBeTruthy();
  });

  it('keeps its own tabs when no route is given', async () => {
    const view = mount(await seed());
    await view.findByRole('navigation', { name: 'Components' });
    fireEvent.click(view.getByRole('tab', { name: 'Motion' }));
    expect(selectedTab(view)).toBe('Motion');
  });
});

describe('empty views say why and offer the next step', () => {
  it('has no components: says so and points to Tokens and Motion', async () => {
    const onNavigate = vi.fn();
    const view = mount(await seed({ components: false }), { view: 'components', onNavigate });
    await view.findByText(/This project has no components yet/);
    fireEvent.click(view.getByRole('button', { name: 'See tokens' }));
    expect(onNavigate).toHaveBeenLastCalledWith({ view: 'tokens' });
  });

  it('has no design system or motion study: says what each needs and returns to components', async () => {
    const onNavigate = vi.fn();
    const library = await seed({ system: false, motion: false });
    const tokens = mount(library, { view: 'tokens', onNavigate });
    await tokens.findByText(/no design system yet, so there are no tokens to show/);
    fireEvent.click(tokens.getByRole('button', { name: 'Back to components' }));
    expect(onNavigate).toHaveBeenLastCalledWith({ view: 'components' });
    tokens.unmount();
    const motion = mount(library, { view: 'motion', onNavigate });
    await motion.findByText(/no motion studies yet\. A study replays how one component moves/);
  });
});
