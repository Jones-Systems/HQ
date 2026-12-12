// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useRegisterCommands, type HostCommand } from '@hq/ui';
import type { ModulePort } from '@hq/contracts';

const ran = vi.fn();
const COMMANDS: HostCommand[] = [
  { id: 'work.board.filter', title: 'Filter the board', group: 'Board', keywords: ['narrow'], shortcut: 'Mod+Shift+F', run: () => ran('filter') },
  { id: 'work.board.export', title: 'Export the board', group: 'Board', disabledReason: 'Connect Work in Settings first.', run: () => ran('export') },
];

vi.mock('./modules', () => {
  // The Work stand-in registers through the kit the way a real module does, and mounts no palette of its own.
  const Work = (_port: ModulePort) => { useRegisterCommands('work', COMMANDS); return <div>Work stub</div>; };
  return {
    designReferenceReads: { list: vi.fn(async () => []), read: vi.fn(async () => ({ status: 'unavailable' as const })) },
    DOMAIN_LABELS: { design: 'Design', social: 'Social', work: 'Work', wiki: 'Wiki' },
    MODULES: { design: () => <div>Design stub</div>, social: () => <div>Social stub</div>, work: Work, wiki: () => <div>Wiki stub</div> },
    MODULE_PRESENTATION: { design: 'fill' },
  };
});
import { App } from './App';
import { DEFAULT_STATE, navigationKey } from './state';

const open = () => fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
const group = (name: string) => screen.getByRole('group', { name });
const titles = (root: HTMLElement) => within(root).getAllByRole('option').map(option => option.querySelector('.hq-palette-title')?.textContent);

beforeEach(() => {
  window.matchMedia = vi.fn((query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} })) as never;
  window.localStorage.clear();
  window.localStorage.setItem(navigationKey('hq-local'), JSON.stringify({ ...DEFAULT_STATE, domain: 'work' }));
  document.documentElement.setAttribute('data-hq-motion', 'reduce');
  ran.mockReset();
});
afterEach(() => { cleanup(); document.body.innerHTML = ''; document.documentElement.removeAttribute('data-hq-motion'); });

it('lists the commands a mounted module registers in the app’s one palette, grouped, with shortcut and reason', () => {
  render(<App />);
  open();
  expect(screen.getAllByRole('dialog')).toHaveLength(1);
  expect(titles(group('Board'))).toEqual(['Filter the board', 'Export the board']);
  const filter = screen.getByRole('option', { name: /Filter the board/u });
  expect(Array.from(filter.querySelectorAll('kbd')).map(key => key.textContent)).toEqual(['Ctrl', 'Shift', 'F']);
  const exported = screen.getByRole('option', { name: /Export the board/u });
  expect(exported.getAttribute('aria-disabled')).toBe('true');
  expect(exported.textContent).toContain('Connect Work in Settings first.');
});

it('runs a registered command once, remembers it as a recent, and never runs one that is disabled', () => {
  render(<App />);
  open();
  fireEvent.click(screen.getByRole('option', { name: /Export the board/u }));
  expect(ran).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('option', { name: /Filter the board/u }));
  expect(ran.mock.calls).toEqual([['filter']]);
  expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
  open();
  expect(JSON.parse(window.localStorage.getItem('hq.palette.recents.v1') ?? '[]')).toEqual(['host:work.board.filter']);
  expect(titles(group('Recent'))).toEqual(['Filter the board']);
});

it('drops a module’s commands from the palette when that module is no longer on screen', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Wiki' }));
  open();
  expect(screen.queryByRole('option', { name: /Filter the board/u })).toBeNull();
});
