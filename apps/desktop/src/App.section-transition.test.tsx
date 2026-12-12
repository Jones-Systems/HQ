import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ModulePort } from '@hq/contracts';
vi.mock('./modules', () => {
  const Work = ({ destination, navigate }: ModulePort) => <div>
    <span data-testid="work-destination">{destination}</span>
    <button onClick={() => navigate('calendar')}>Go to Calendar</button>
    <button onClick={() => navigate('item/cc02')}>Open a card</button>
    <button onClick={() => navigate('calendar/2026-12')}>Next month</button>
  </div>;
  return {
    designReferenceReads: { list: vi.fn(async () => []), read: vi.fn(async () => ({ status: 'unavailable' as const })) },
    DOMAIN_LABELS: { design: 'Design', social: 'Social', work: 'Work', wiki: 'Wiki' },
    MODULES: { design: () => <div>Design stub</div>, social: () => <div>Social stub</div>, work: Work, wiki: () => <div>Wiki stub</div> },
    MODULE_PRESENTATION: { design: 'fill' },
  };
});
import { App } from './App';
import { DEFAULT_STATE, navigationKey } from './state';

const startViewTransition = vi.fn();
const deviceMotion = (reduce: boolean) => vi.stubGlobal('matchMedia', (query: string) => ({
  matches: reduce && query === '(prefers-reduced-motion: reduce)', media: query, addEventListener() {}, removeEventListener() {},
}));
beforeEach(() => {
  deviceMotion(false);
  window.localStorage.clear();
  window.localStorage.setItem(navigationKey('hq-local'), JSON.stringify({ ...DEFAULT_STATE, domain: 'work', destinations: { ...DEFAULT_STATE.destinations, work: 'board' } }));
  // Leave any browser snapshot pending. The destination must work without a compositor callback.
  startViewTransition.mockReset();
  (document as unknown as { startViewTransition: unknown }).startViewTransition = startViewTransition;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(document, 'startViewTransition');
  document.documentElement.removeAttribute('data-hq-motion');
});

const location = () => screen.getByTestId('work-destination').textContent;
function recordPageMotion() {
  const animate = vi.fn();
  Object.defineProperty(screen.getByRole('main'), 'animate', { value: animate, configurable: true });
  return animate;
}

it('animates only the live page background when a module changes main sections', () => {
  render(<App />);
  const animate = recordPageMotion();
  expect(location()).toBe('board');
  fireEvent.click(screen.getByRole('button', { name: 'Go to Calendar' }));
  expect(location()).toBe('calendar');
  expect(animate).toHaveBeenCalledOnce();
  expect(animate).toHaveBeenCalledWith([{ backgroundColor: expect.any(String) }, {}], expect.objectContaining({ fill: 'none' }));
  expect(startViewTransition).not.toHaveBeenCalled();
});

it('stays still for opening a card or paging within a section, and still changes the page', () => {
  render(<App />);
  const animate = recordPageMotion();
  fireEvent.click(screen.getByRole('button', { name: 'Open a card' }));
  expect(location()).toBe('item/cc02');
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
  expect(location()).toBe('calendar/2026-12');
  expect(animate).not.toHaveBeenCalled();
  expect(startViewTransition).not.toHaveBeenCalled();
});

it('restores focus on Settings Escape and accepts immediate rail and destination actions without snapshots', () => {
  render(<App />);
  const domains = within(screen.getByRole('navigation', { name: 'Domains' }));
  fireEvent.click(domains.getByRole('button', { name: 'Design' }));
  const settings = screen.getByRole('button', { name: 'Settings' });
  const animate = recordPageMotion();
  fireEvent.click(settings);
  expect(screen.getByRole('region', { name: 'Settings page' }).closest('[data-hq-overlay="open"]')).toBeTruthy();
  expect(animate).not.toHaveBeenCalled();
  fireEvent.keyDown(screen.getByRole('heading', { name: 'Settings' }), { key: 'Escape' });
  expect(document.activeElement).toBe(settings);
  expect(animate).toHaveBeenCalledOnce();
  expect(screen.getByRole('main').closest('[data-hq-overlay="open"]')).toBeNull();
  fireEvent.click(domains.getByRole('button', { name: 'Work' }));
  fireEvent.click(screen.getByRole('button', { name: 'Go to Calendar' }));
  expect(location()).toBe('calendar');
  expect(startViewTransition).not.toHaveBeenCalled();
});

it.each(['device', 'shell'])('changes sections without a cue when the %s requests reduced motion', source => {
  if (source === 'shell') document.documentElement.setAttribute('data-hq-motion', 'reduce');
  else deviceMotion(true);
  render(<App />);
  const animate = recordPageMotion();
  fireEvent.click(screen.getByRole('button', { name: 'Go to Calendar' }));
  expect(location()).toBe('calendar');
  expect(animate).not.toHaveBeenCalled();
  expect(startViewTransition).not.toHaveBeenCalled();
});
