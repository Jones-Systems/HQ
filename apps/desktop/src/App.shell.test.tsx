import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { toastStore } from '@hq/ui';
import { createWikiDomain } from '@hq/wiki';
import { createSyntheticService } from '../../../modules/wiki/ui/fixtures/synthetic.ts';
import { PresentationShell } from './PresentationShell';
vi.mock('./modules', () => ({ designReferenceReads: { list: vi.fn(async () => { throw Error('Design unavailable in shell fixture'); }), read: vi.fn(async () => ({ status: 'unavailable' as const })) }, DOMAIN_LABELS: { design: 'Design', social: 'Social', work: 'Work', wiki: 'Wiki' }, MODULES: { design: ({ destination }: { destination: string }) => <div>Design stub<span data-testid="design-destination">{destination}</span></div>, wiki: () => <div>Wiki home stub</div>, work: () => <div>Work stub</div> }, MODULE_PRESENTATION: { design: 'fill' } }));
import { App } from './App';
import { selectDesktopProject } from './interactive-runtime';
import { currentPlatformIsMac } from './navigation/platform';
import { DEFAULT_STATE, RAIL_KEY, navigationKey } from './state';
import { RECENT_PROJECTS_KEY } from './shell/recent-projects';

afterEach(() => { cleanup(); toastStore.dismiss(); });
function media(matching: readonly string[] = []) {
  window.matchMedia = vi.fn((query: string) => ({ matches: matching.includes(query), addEventListener() {}, removeEventListener() {} })) as never;
  window.localStorage.clear();
}

function mountWiki(narrow = false) {
  media(narrow ? ['(max-width: 999px)'] : []);
  window.localStorage.setItem(navigationKey('hq-local'), JSON.stringify({ ...DEFAULT_STATE, domain: 'wiki' }));
  const service = createSyntheticService();
  const wiki = createWikiDomain({
    getPort: () => service,
    openSettings: () => window.dispatchEvent(new CustomEvent('hq-open-settings', { detail: { source: 'wiki' } })),
  });
  const unused = () => null;
  render(<PresentationShell modules={{ wiki: wiki.Component, design: unused, work: unused, social: unused }}
    presentation={{ wiki: 'fill' }} referenceProviders={[]} />);
}

const FAST = { interval: 5 };
const bySel = (selector: string) => document.querySelector<HTMLElement>(selector)!;

it('uses the Wiki’s own status, recent pages and history in the single keyboard-accessible tree', async () => {
  mountWiki();
  const sections = () => within(bySel('nav[aria-label="Wiki sections"]'));
  const ready = await screen.findByRole('button', { name: /^BusinessLessons, Ready, \d+ pages$/u }, FAST);
  const home = sections().getByRole('button', { name: 'Home' });
  expect(home.getAttribute('aria-current')).toBe('page');
  expect(sections().getByRole('button', { name: /^App Development, Stale, \d+ pages$/u })).toBeTruthy();
  expect(sections().getByText('Index · Stale')).toBeTruthy();
  expect(document.querySelector('.wiki-sidebar, .wiki-scrim, button[aria-label="Browse"]')).toBeNull();
  home.focus();
  fireEvent.keyDown(home, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(ready);
  fireEvent.keyDown(ready, { key: 'ArrowLeft' });
  expect(document.activeElement).toBe(within(bySel('nav[aria-label="Domains"]')).getByRole('button', { name: 'Wiki' }));
  fireEvent.click(ready);
  const main = () => within(bySel('main'));
  const topics = within(await main().findByRole('region', { name: 'Topics' }, FAST));
  expect(ready.getAttribute('aria-current')).toBe('page');
  fireEvent.click((await topics.findAllByRole('button', { name: /^Pricing\s*lessons$/u }, FAST))[0]!);
  const recent = await sections().findByRole('button', { name: 'Pricing, BusinessLessons · lessons/pricing.md' }, FAST);
  expect(recent.getAttribute('aria-current')).toBe('page');
  expect(ready.getAttribute('data-within')).toBe('true');
  expect(ready.hasAttribute('aria-current')).toBe(false);
  fireEvent.click(home);
  expect(home.getAttribute('aria-current')).toBe('page');
  home.focus();
  fireEvent.keyDown(home, { key: 'ArrowLeft', altKey: true });
  expect(recent.getAttribute('aria-current')).toBe('page');
  fireEvent.keyDown(home, { key: 'ArrowRight', altKey: true });
  expect(home.getAttribute('aria-current')).toBe('page');
  fireEvent.click(recent);
  expect(JSON.parse(window.localStorage.getItem(navigationKey('hq-local'))!).destinations.wiki).toBe('page/bl/lessons/pricing.md');
  expect(await main().findByRole('article', { name: 'Reader' }, FAST)).toBeTruthy();
});

it('opens Wiki topics and Local Wiki settings from the narrow navigation drawer, retaining the topic location', async () => {
  mountWiki(true);
  const main = () => within(bySel('main'));
  await main().findByRole('region', { name: 'Home' }, FAST);
  const open = within(bySel('aside[aria-label="HQ navigation"]')).getByRole('button', { name: 'Open navigation' });
  fireEvent.click(open);
  const drawer = () => within(screen.getByRole('dialog', { name: 'Navigation' }));
  fireEvent.click(await drawer().findByRole('button', { name: /^BusinessLessons, Ready,/u }, FAST));
  expect(screen.queryByRole('dialog', { name: 'Navigation' })).toBeNull();
  const topics = await main().findByRole('region', { name: 'Topics' }, FAST);
  expect(document.getElementById('hq-content')?.contains(document.activeElement)).toBe(true);
  fireEvent.click(open);
  const settings = drawer().getByRole('button', { name: 'Wiki settings' });
  settings.focus();
  fireEvent.click(settings);
  expect(screen.queryByRole('dialog', { name: 'Navigation' })).toBeNull();
  expect(await within(bySel('[role="region"][aria-label="Settings page"]')).findByRole('heading', { name: 'Local Wiki' }, FAST)).toBeTruthy();
  fireEvent.click(within(bySel('header[aria-label="HQ workspace"]')).getByRole('button', { name: 'Back to Wiki' }));
  expect(main().getByRole('region', { name: 'Topics' })).toBe(topics);
  expect(document.activeElement).toBe(within(bySel('aside[aria-label="HQ navigation"]')).getByRole('button', { name: 'Settings' }));
});

it('starts on the expanded tree with the project, location and skip link in place', () => {
  media();
  render(<App />);
  const rail = screen.getByRole('complementary', { name: 'HQ navigation' });
  expect(rail.className).not.toContain('is-compact');
  expect(screen.getByRole('separator', { name: 'Primary navigation width' }).getAttribute('aria-valuenow')).toBe('232');
  const banner = within(screen.getByRole('banner', { name: 'HQ workspace' }));
  expect(banner.getByRole('button', { name: 'Project: Local projects' })).toBeTruthy();
  expect(banner.getByText('Design').getAttribute('aria-current')).toBe('location');
  fireEvent.click(screen.getByRole('link', { name: 'Skip to content' }));
  expect(document.activeElement?.id).toBe('hq-content');
  expect(document.activeElement?.contains(screen.getByRole('main'))).toBe(true);
});

it('folds and unfolds the rail from a visible control, remembers the width and keeps focus on the control', () => {
  media();
  render(<App />);
  const rail = screen.getByRole('complementary', { name: 'HQ navigation' });
  const firstCollapse = within(rail).getByRole('button', { name: 'Collapse navigation' });
  firstCollapse.focus();
  fireEvent.click(firstCollapse);
  const expand = within(rail).getByRole('button', { name: 'Expand navigation' });
  expect(document.activeElement).toBe(expand);
  fireEvent.click(expand);
  expect(rail.className).not.toContain('is-compact');
  expect(screen.getByRole('separator', { name: 'Primary navigation width' }).getAttribute('aria-valuenow')).toBe('232');
  const collapse = within(rail).getByRole('button', { name: 'Collapse navigation' });
  expect(document.activeElement).toBe(collapse);
  expect(collapse.getAttribute('title')).toBe('Collapse navigation');
  fireEvent.click(collapse);
  expect(rail.className).toContain('is-compact');
  expect(JSON.parse(window.localStorage.getItem(RAIL_KEY)!)).toEqual({ width: 64, expanded: 232 });
  expect(document.activeElement).toBe(within(rail).getByRole('button', { name: 'Expand navigation' }));
});

it('opens a temporary tree in narrow windows and restores focus on Escape', () => {
  media(['(max-width: 999px)']);
  render(<App />);
  const trigger = screen.getByRole('button', { name: 'Open navigation' });
  trigger.focus();
  fireEvent.click(trigger);
  const sheet = screen.getByRole('dialog', { name: 'Navigation' });
  expect(sheet.closest('[data-hq-overlay="open"]')).toBeTruthy();
  expect(sheet.getAttribute('aria-modal')).toBe('true');
  expect(document.getElementById('hq-content')?.hasAttribute('inert')).toBe(true);
  expect(document.activeElement).toBe(within(sheet).getByRole('button', { name: 'Design' }));
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(screen.queryByRole('dialog', { name: 'Navigation' })).toBeNull();
  expect(document.activeElement).toBe(trigger);
  expect(document.getElementById('hq-content')?.hasAttribute('inert')).toBe(false);
});

it('hands focus to the workspace on a drawer choice and keeps navigation reachable with the keyboard', () => {
  media(['(max-width: 999px)']);
  render(<App />);
  fireEvent.keyDown(window, { key: '\\', ctrlKey: !currentPlatformIsMac(), metaKey: currentPlatformIsMac() });
  const sheet = within(screen.getByRole('dialog', { name: 'Navigation' }));
  fireEvent.click(sheet.getByRole('button', { name: 'Expand Work' }));
  expect(screen.getByText('Design stub')).toBeTruthy();
  fireEvent.click(sheet.getByRole('button', { name: 'Status board' }));
  expect(screen.getByText('Work stub')).toBeTruthy();
  expect(screen.queryByRole('dialog', { name: 'Navigation' })).toBeNull();
  expect(document.activeElement?.id).toBe('hq-content');
  expect(JSON.parse(window.localStorage.getItem(navigationKey('hq-local'))!).destinations.work).toBe('board');
});

it('reveals the focused branch on Right Arrow without navigating or changing the next drawer opener', () => {
  media(['(max-width: 999px)']);
  render(<App />);
  const work = screen.getByRole('button', { name: 'Work' });
  work.focus();
  fireEvent.keyDown(work, { key: 'ArrowRight' });
  const sheet = within(screen.getByRole('dialog', { name: 'Navigation' }));
  expect(document.activeElement).toBe(sheet.getByRole('button', { name: 'Work' }));
  expect(sheet.getByRole('button', { name: 'Status board' })).toBeTruthy();
  expect(JSON.parse(window.localStorage.getItem(navigationKey('hq-local'))!).domain).toBe('design');
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(document.activeElement).toBe(work);
  fireEvent.click(screen.getByRole('button', { name: 'Open navigation' }));
  const reopened = within(screen.getByRole('dialog', { name: 'Navigation' }));
  expect(document.activeElement).toBe(reopened.getByRole('button', { name: 'Design' }));
});

it('keeps the rail compact in narrow windows without touching the saved width', () => {
  media(['(max-width: 999px)']);
  window.localStorage.setItem(RAIL_KEY, JSON.stringify({ width: 220, expanded: 220 }));
  render(<App />);
  expect(screen.getByRole('complementary', { name: 'HQ navigation' }).className).toContain('is-compact');
  expect(screen.queryByRole('separator', { name: 'Primary navigation width' })).toBeNull();
  expect(JSON.parse(window.localStorage.getItem(RAIL_KEY)!)).toEqual({ width: 220, expanded: 220 });
});

it('opens sections without switching domains, scopes Work keys and recovers focus after a keyboard fold', () => {
  media();
  render(<App />);
  const rail = within(screen.getByRole('complementary', { name: 'HQ navigation' }));
  fireEvent.click(rail.getByRole('button', { name: 'Expand Work' }));
  const board = rail.getByRole('button', { name: 'Status board' });
  fireEvent.keyDown(board, { key: '1' });
  expect(screen.getByText('Design stub')).toBeTruthy();
  fireEvent.click(board);
  const glance = rail.getByRole('button', { name: 'Glance' });
  board.focus();
  fireEvent.keyDown(board, { key: '1' });
  expect(glance.getAttribute('aria-current')).toBe('page');
  fireEvent.keyDown(board, { key: '\\', ctrlKey: !currentPlatformIsMac(), metaKey: currentPlatformIsMac() });
  expect(document.activeElement).toBe(rail.getByRole('button', { name: 'Expand navigation' }));
  expect(JSON.parse(window.localStorage.getItem(navigationKey('hq-local'))!).destinations.work).toBe('glance');
  fireEvent.click(rail.getByRole('button', { name: 'Work' }));
  expect(rail.getByRole('button', { name: 'Glance' }).getAttribute('aria-current')).toBe('page');
});

it('restores the original width on pointer cancellation and steps across the snap range without rewriting routes', () => {
  media();
  render(<App />);
  const separator = screen.getByRole('separator', { name: 'Primary navigation width' });
  const storage = vi.spyOn(window.localStorage, 'setItem');
  try {
    Object.defineProperty(separator, 'setPointerCapture', { configurable: true, value: vi.fn() });
    fireEvent.pointerDown(separator, { pointerId: 1, button: 0, clientX: 232 });
    fireEvent.pointerMove(separator, { pointerId: 1, clientX: 181 });
    fireEvent.pointerMove(separator, { pointerId: 1, clientX: 70 });
    expect(JSON.parse(window.localStorage.getItem(RAIL_KEY)!)).toEqual({ width: 64, expanded: 232 });
    fireEvent.pointerCancel(separator, { pointerId: 1 });
    expect(separator.getAttribute('aria-valuenow')).toBe('232');
    fireEvent.keyDown(separator, { key: 'Home' });
    fireEvent.keyDown(separator, { key: 'ArrowRight' });
    expect(separator.getAttribute('aria-valuenow')).toBe('232');
    fireEvent.keyDown(separator, { key: 'End' });
    expect(separator.getAttribute('aria-valuenow')).toBe('280');
    expect(storage.mock.calls.map(([key]) => key)).not.toContain(navigationKey('hq-local'));
  } finally { storage.mockRestore(); }
});

it('names the location and what the project means in each domain', () => {
  media();
  window.localStorage.setItem(navigationKey('hq-local'), JSON.stringify({ ...DEFAULT_STATE, domain: 'work', destinations: { ...DEFAULT_STATE.destinations, work: 'board' } }));
  render(<App />);
  const banner = within(screen.getByRole('banner', { name: 'HQ workspace' }));
  expect(banner.getByText('Status board').getAttribute('aria-current')).toBe('location');
  expect(banner.getByText('Work isn’t project-scoped')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
  // Updated deliberately (was: "Settings" is the location): the crumb is now "Settings › <Category>", so the category is the leaf.
  expect(banner.getByText('Settings')).toBeTruthy();
  expect(banner.getByText('Overview').getAttribute('aria-current')).toBe('location');
  expect(banner.queryByText('Status board')).toBeNull();
});

it('remembers opened projects and switches back only on an explicit pick', () => {
  media();
  render(<App />);
  act(() => selectDesktopProject({ id: 'synthetic-regular', label: 'Regular project' }));
  const trigger = screen.getByRole('button', { name: 'Project: Regular project' });
  expect(JSON.parse(window.localStorage.getItem(RECENT_PROJECTS_KEY)!)).toEqual([{ id: 'synthetic-regular', name: 'Regular project' }]);
  fireEvent.click(trigger);
  expect(screen.getAllByRole('menuitemradio').map(item => item.textContent)).toEqual(['Regular project', 'Local projects']);
  fireEvent.click(screen.getByRole('menuitemradio', { name: /Local projects/ }));
  expect(screen.getByRole('button', { name: 'Project: Local projects' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Project: Local projects' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Browse Design projects…' }));
  expect(screen.getByTestId('design-destination').textContent).toBe('projects');
});

it('explains an appearance step that leaves the screen unchanged', () => {
  media();
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Appearance: System' }));
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(screen.getByRole('group', { name: 'Appearance: Light' })).toBeTruthy();
  expect(screen.getByText('Stays light when your system changes.')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Appearance: Light' }));
  expect(document.documentElement.dataset.theme).toBe('dark');
  expect(screen.queryByRole('group', { name: 'Appearance: Dark' })).toBeNull();
  fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Appearance' })).getByRole('radio', { name: 'System' }));
  expect(document.documentElement.dataset.theme).toBe('light');
  expect(screen.queryByRole('group', { name: 'Appearance: System' })).toBeNull();
});
