import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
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
beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as never;
  window.localStorage.clear();
  window.localStorage.setItem(navigationKey('hq-local'), JSON.stringify({ ...DEFAULT_STATE, domain: 'work', destinations: { ...DEFAULT_STATE.destinations, work: 'board' } }));
  // Run the update the way a browser does, so the page still changes; the spy records that a transition was asked for.
  startViewTransition.mockReset();
  startViewTransition.mockImplementation((arg: unknown) => {
    const update = typeof arg === 'function' ? arg : (arg as { update: () => void }).update;
    update();
    return { finished: Promise.resolve(), ready: Promise.resolve(), updateCallbackDone: Promise.resolve() };
  });
  (document as unknown as { startViewTransition: unknown }).startViewTransition = startViewTransition;
});
afterEach(() => { cleanup(); Reflect.deleteProperty(document, 'startViewTransition'); });

const location = () => screen.getByTestId('work-destination').textContent;

it('plays the page transition when a module moves to another of its main sections', () => {
  render(<App />);
  expect(location()).toBe('board');
  fireEvent.click(screen.getByRole('button', { name: 'Go to Calendar' }));
  expect(location()).toBe('calendar');
  expect(startViewTransition).toHaveBeenCalledOnce();
});

it('stays still for opening a card or paging within a section, and still changes the page', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Open a card' }));
  expect(location()).toBe('item/cc02');
  fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
  expect(location()).toBe('calendar/2026-12');
  expect(startViewTransition).not.toHaveBeenCalled();
});
