// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoragePort } from '../state';
import type { HostCommandLike } from './host-commands';
import { PALETTE_RECENTS_KEY } from './recents';
import { TestShell } from './test-shell';

beforeEach(() => { document.documentElement.setAttribute('data-hq-motion', 'reduce'); });
afterEach(() => { cleanup(); document.body.innerHTML = ''; document.documentElement.removeAttribute('data-hq-motion'); });

const ctrlK = () => fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });
const combobox = () => screen.getByRole('combobox', { name: 'Search HQ or run a command' }) as HTMLInputElement;
const type = (value: string) => fireEvent.change(combobox(), { target: { value } });
const keys = (key: string) => fireEvent.keyDown(combobox(), { key });
const options = () => screen.getAllByRole('option');
const optionNamed = (name: RegExp | string) => screen.getByRole('option', { name });
const groupLabels = () => screen.getAllByRole('group').map(group => group.querySelector('.hq-palette-group-label')?.textContent);

function memoryStorage(initial: Record<string, string> = {}): StoragePort & { data: Record<string, string> } {
  const data = { ...initial };
  return { data, getItem: key => data[key] ?? null, setItem: (key, value) => { data[key] = value; } };
}

// The shape Design registers through the kit. Hosted from Work here, because the stand-in Design page models its old palette.
const design = (run: () => void = () => {}): readonly HostCommandLike[] => [
  { id: 'design.compare.strip', title: 'Compare · Strip', group: 'View', keywords: ['compare', 'versions'], shortcut: 'Alt+Shift+1', run },
  { id: 'design.flows.player', title: 'Flows · Player', group: 'View', run },
  { id: 'design.sidebar', title: 'Hide sidebar', group: 'Layout', shortcut: 'Mod+\\', run },
  { id: 'design.request.new', title: 'New request', group: 'Requests', disabledReason: 'Add a version with a capture to a project first.', run },
];

describe('one palette lists what modules register', () => {
  it('shows registered commands grouped by their group, in the one shell palette', () => {
    render(<TestShell initial={{ domain: 'work' }} hostCommands={design()} />);
    ctrlK();
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    expect(groupLabels()).toEqual(expect.arrayContaining(['Go to', 'View', 'Layout', 'Requests']));
    const view = screen.getByRole('group', { name: 'View' });
    expect(within(view).getAllByRole('option').map(option => option.querySelector('.hq-palette-title')?.textContent)).toEqual(['Compare · Strip', 'Flows · Player']);
  });

  it('finds a registered command by its keywords and runs it, closing first', () => {
    const run = vi.fn();
    render(<TestShell initial={{ domain: 'work' }} hostCommands={design(run)} />);
    ctrlK(); type('versions');
    expect(options()[0]!.textContent).toContain('Compare · Strip');
    keys('Enter');
    expect(run).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog', { name: 'Command palette' })).toBeNull();
  });

  it('shows each shortcut as key caps, and keeps text it cannot read as keys', () => {
    render(<TestShell initial={{ domain: 'work' }} hostCommands={[...design(), { id: 'odd', title: 'Odd chord', shortcut: 'two fingers', run: () => {} }]} />);
    ctrlK();
    expect(Array.from(optionNamed(/Compare · Strip/u).querySelectorAll('kbd')).map(key => key.textContent)).toEqual(['Alt', 'Shift', '1']);
    expect(Array.from(optionNamed(/Hide sidebar/u).querySelectorAll('kbd')).map(key => key.textContent)).toEqual(['Ctrl', '\\']);
    expect(Array.from(optionNamed(/Odd chord/u).querySelectorAll('kbd')).map(key => key.textContent)).toEqual(['two fingers']);
  });

  it('uses the platform modifier for Mod chords', () => {
    render(<TestShell mac initial={{ domain: 'work' }} hostCommands={design()} />);
    fireEvent.keyDown(document.body, { key: 'k', metaKey: true });
    expect(Array.from(optionNamed(/Hide sidebar/u).querySelectorAll('kbd')).map(key => key.textContent)).toEqual(['⌘', '\\']);
  });

  it('lists a disabled command with its reason, will not run it, and says why', () => {
    const run = vi.fn();
    render(<TestShell initial={{ domain: 'work' }} hostCommands={design(run).map(command => command.id === 'design.request.new' ? { ...command, run } : command)} />);
    ctrlK();
    const disabled = optionNamed(/New request/u);
    expect(disabled.getAttribute('aria-disabled')).toBe('true');
    expect(disabled.textContent).toContain('Add a version with a capture to a project first.');
    fireEvent.click(disabled);
    expect(run).not.toHaveBeenCalled();
    expect(screen.getByRole('dialog', { name: 'Command palette' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toBe('New request is unavailable. Add a version with a capture to a project first.');
    keys('ArrowDown');
    expect(screen.getByRole('status').textContent).not.toContain('unavailable');
  });

  it('keeps built-in navigation working beside module commands', () => {
    render(<TestShell initial={{ domain: 'work' }} hostCommands={design()} />);
    ctrlK(); type('work'); keys('Enter');
    expect(screen.getByTestId('location').textContent).toBe('work:home');
  });

  it('does not list a command twice when a module registers the same id twice', () => {
    const doubled = [...design(), ...design()];
    render(<TestShell initial={{ domain: 'work' }} hostCommands={doubled} />);
    ctrlK();
    expect(screen.getAllByRole('option', { name: /Compare · Strip/u })).toHaveLength(1);
  });
});

describe('recents', () => {
  it('lists the commands used last first, newest first, without repeating them below', () => {
    const storage = memoryStorage();
    render(<TestShell initial={{ domain: 'work' }} hostCommands={design()} storage={storage} />);
    ctrlK(); type('dark'); keys('Enter');
    ctrlK(); type('compare'); keys('Enter');
    expect(JSON.parse(storage.data[PALETTE_RECENTS_KEY]!)).toEqual(['host:design.compare.strip', 'appearance:dark']);
    ctrlK();
    expect(groupLabels()[0]).toBe('Recent');
    const recent = screen.getByRole('group', { name: 'Recent' });
    expect(within(recent).getAllByRole('option').map(option => option.querySelector('.hq-palette-title')?.textContent)).toEqual(['Compare · Strip', 'Dark']);
    expect(screen.getAllByRole('option', { name: /Compare · Strip/u })).toHaveLength(1);
    expect(screen.getAllByRole('option', { name: /^Dark/u })).toHaveLength(1);
  });

  it('reads recents saved earlier, ignores ones that no longer exist, and never saves search results', () => {
    const storage = memoryStorage({ [PALETTE_RECENTS_KEY]: JSON.stringify(['appearance:light', 'host:gone', 'result:work:item:1', 42]) });
    render(<TestShell initial={{ domain: 'work' }} storage={storage} />);
    ctrlK();
    const recent = screen.getByRole('group', { name: 'Recent' });
    expect(within(recent).getAllByRole('option').map(option => option.querySelector('.hq-palette-title')?.textContent)).toEqual(['Light']);
  });

  it('shows no Recent group on a typed query', () => {
    render(<TestShell initial={{ domain: 'work' }} storage={memoryStorage({ [PALETTE_RECENTS_KEY]: JSON.stringify(['appearance:light']) })} />);
    ctrlK(); type('light');
    expect(screen.queryByRole('group', { name: 'Recent' })).toBeNull();
  });

  it('still works when storage refuses the write', () => {
    const storage: StoragePort = { getItem: () => null, setItem: () => { throw new Error('full'); } };
    render(<TestShell initial={{ domain: 'work' }} storage={storage} />);
    ctrlK(); type('dark'); keys('Enter');
    act(() => {});
    ctrlK();
    expect(screen.getByRole('group', { name: 'Recent' })).toBeTruthy();
  });
});
