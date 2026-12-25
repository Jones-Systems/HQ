// @vitest-environment happy-dom
// Real App and real Social module over the wire stub: a slow save must not take the user back to Social.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { HqServices } from '@hq/contracts/services';
import { fictionalSeed, resetSocialSessions } from '../../../modules/social/core';
import { resetWorkSessions } from '../../../modules/work/nav';
import { createWireStub } from '../../../modules/social/live/test/wire-stub';
import { App } from './App';
import { DEFAULT_STATE, navigationKey } from './state';

const fast = { interval: 5, timeout: 8000 };
const configured = { configured: true, policy: 'ok', transport: 'loopback-http' } as const;
afterEach(() => { cleanup(); resetSocialSessions(); resetWorkSessions(); localStorage.clear(); Reflect.deleteProperty(window, 'hqServices'); });

it('stays on Work when a draft save started in Social finishes later', async () => {
  localStorage.clear();
  Object.defineProperty(window, 'matchMedia', { configurable: true, value: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) });
  localStorage.setItem(navigationKey('hq-local'), JSON.stringify({ domain: 'social', destinations: { ...DEFAULT_STATE.destinations, social: 'library/new' } }));
  const social = createWireStub({ seed: fictionalSeed('hq-local'), clock: () => new Date() });
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  const call = vi.fn(async (route: string, params: unknown) => {
    if (route === 'saveContent') await held;
    return social.transport.call(route as never, params as never);
  });
  Object.defineProperty(window, 'hqServices', { configurable: true, value: {
    social: { call }, work: { call: async () => ({ ok: false, kind: 'unavailable' }) },
    config: { status: async () => configured, set: async () => configured }, design: { call: async () => ({ ok: false, kind: 'unavailable' }) },
  } as unknown as HqServices });
  render(<App />);
  const main = () => within(document.querySelector<HTMLElement>('main')!);
  fireEvent.change(await main().findByLabelText('Title', undefined, fast), { target: { value: 'Slow save' } });
  fireEvent.change(main().getByLabelText('Body'), { target: { value: 'Body text' } });
  fireEvent.click(main().getByRole('button', { name: /^Save/ }));
  await waitFor(() => expect(call.mock.calls.some(([route]) => route === 'saveContent')).toBe(true), fast);
  const domains = within(document.querySelector<HTMLElement>('nav[aria-label="Domains"]')!);
  fireEvent.click(domains.getByRole('button', { name: /^Work/ }));
  expect(domains.getByRole('button', { name: /^Work/ }).getAttribute('aria-current')).toBe('page');
  await act(async () => { release(); await new Promise(resolve => setTimeout(resolve, 200)); });
  expect(social.service.port).toBeTruthy();
  expect({ work: domains.getByRole('button', { name: /^Work/ }).getAttribute('aria-current'), social: domains.getByRole('button', { name: /^Social/ }).getAttribute('aria-current') })
    .toEqual({ work: 'page', social: null });
});
