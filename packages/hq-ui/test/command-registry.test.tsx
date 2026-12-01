import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode, useState, type ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CommandRegistryProvider, useRegisterCommands, useRegisteredCommands, type HostCommand } from '../src';

afterEach(cleanup);

function Palette({ onRender }: { onRender?: (commands: HostCommand[]) => void }) {
  const commands = useRegisteredCommands();
  onRender?.(commands);
  return <ul aria-label="Palette">{commands.map((command) => (
    <li key={command.id} data-disabled={command.disabledReason ?? undefined} data-group={command.group}>
      <button type="button" onClick={() => command.run()}>{command.title}</button>
    </li>
  ))}</ul>;
}

function Registers({ scope, commands }: { scope: string; commands: HostCommand[] }) {
  useRegisterCommands(scope, commands);
  return null;
}

const titles = () => screen.queryAllByRole('listitem').map((item) => item.textContent);
const cmd = (id: string, run: () => void = () => {}, extra: Partial<HostCommand> = {}): HostCommand => ({ id, title: id.toUpperCase(), run, ...extra });

describe('command registry', () => {
  it('invalidates cached command handles when a registration moves scopes', () => {
    let current: HostCommand | undefined;
    const runA = vi.fn(), runB = vi.fn(), runAgain = vi.fn();
    const tree = (scope: string, run: () => void) => <CommandRegistryProvider>
      <Palette onRender={(commands) => { current = commands[0]; }} />
      <Registers scope={scope} commands={[{ id: 'go', title: 'Go', run }]} />
    </CommandRegistryProvider>;
    const { rerender } = render(tree('A', runA));
    const first = current!;
    rerender(tree('B', runB));
    const second = current!;
    first.run();
    expect(runB).not.toHaveBeenCalled();
    second.run();
    expect(runB).toHaveBeenCalledOnce();
    rerender(tree('A', runAgain));
    first.run();
    second.run();
    expect(runA).not.toHaveBeenCalled();
    expect(runAgain).not.toHaveBeenCalled();
    current!.run();
    expect(runAgain).toHaveBeenCalledOnce();
  });
  it('has the documented shape: HostCommand fields, provider and both hooks', () => {
    const command: HostCommand = { id: 'a', title: 'A', group: 'G', keywords: ['k'], shortcut: 'Ctrl+A', disabledReason: 'why', run() {} };
    expect(Object.keys(command).sort()).toEqual(['disabledReason', 'group', 'id', 'keywords', 'run', 'shortcut', 'title']);
    expect(typeof CommandRegistryProvider).toBe('function');
    expect(useRegisterCommands.length).toBe(2);
    expect(useRegisteredCommands.length).toBe(0);
  });

  it('registers while mounted and unregisters on unmount', () => {
    const { rerender } = render(<CommandRegistryProvider><Palette /><Registers scope="view" commands={[cmd('a'), cmd('b')]} /></CommandRegistryProvider>);
    expect(titles()).toEqual(['A', 'B']);
    rerender(<CommandRegistryProvider><Palette /></CommandRegistryProvider>);
    expect(titles()).toEqual([]);
  });

  it('keeps group, keywords, shortcut and disabledReason on what the palette reads', () => {
    let seen: HostCommand[] = [];
    render(
      <CommandRegistryProvider>
        <Palette onRender={(commands) => { seen = commands; }} />
        <Registers scope="design" commands={[cmd('design.fit', () => {}, { group: 'Design', keywords: ['zoom'], shortcut: 'Ctrl+0', disabledReason: 'No canvas' })]} />
      </CommandRegistryProvider>,
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatchObject({ id: 'design.fit', title: 'DESIGN.FIT', group: 'Design', keywords: ['zoom'], shortcut: 'Ctrl+0', disabledReason: 'No canvas' });
  });

  it('updates in place when the commands change, and keeps the scope where it was in the order', () => {
    const view = (first: string) => <CommandRegistryProvider><Palette /><Registers scope="one" commands={[cmd(first)]} /><Registers scope="two" commands={[cmd('t')]} /></CommandRegistryProvider>;
    const { rerender } = render(view('a'));
    expect(titles()).toEqual(['A', 'T']);
    rerender(view('b'));
    expect(titles()).toEqual(['B', 'T']);
  });

  it('orders scopes by registration and flattens them', () => {
    function Late({ show }: { show: boolean }) { return show ? <Registers scope="late" commands={[cmd('l')]} /> : null; }
    const tree = (show: boolean) => (
      <CommandRegistryProvider><Palette /><Registers scope="first" commands={[cmd('f')]} /><Late show={show} /><Registers scope="second" commands={[cmd('s')]} /></CommandRegistryProvider>
    );
    const { rerender } = render(tree(false));
    expect(titles()).toEqual(['F', 'S']);
    rerender(tree(true));
    expect(titles()).toEqual(['F', 'S', 'L']);
    rerender(tree(false));
    expect(titles()).toEqual(['F', 'S']);
  });

  it('the last registration of an id wins and keeps the earlier place', () => {
    render(
      <CommandRegistryProvider>
        <Palette />
        <Registers scope="a" commands={[{ id: 'x', title: 'Old', run() {} }, cmd('y')]} />
        <Registers scope="b" commands={[{ id: 'x', title: 'New', run() {} }]} />
      </CommandRegistryProvider>,
    );
    expect(titles()).toEqual(['New', 'Y']);
  });

  it('gives a duplicate id to the scope first registered later, not to the one updated most recently', () => {
    const tree = (first: string) => (
      <CommandRegistryProvider>
        <Palette />
        <Registers scope="a" commands={[{ id: 'x', title: first, run() {} }]} />
        <Registers scope="b" commands={[{ id: 'x', title: 'B', run() {} }]} />
      </CommandRegistryProvider>
    );
    const { rerender } = render(tree('A1'));
    expect(titles()).toEqual(['B']);
    rerender(tree('A2'));
    expect(titles()).toEqual(['B']);
  });

  it('moves the commands when the scope changes, without leaving the old scope behind', () => {
    const tree = (scope: string) => <CommandRegistryProvider><Palette /><Registers scope={scope} commands={[cmd('a')]} /></CommandRegistryProvider>;
    const { rerender } = render(tree('one'));
    rerender(tree('two'));
    expect(titles()).toEqual(['A']);
  });

  it('run calls the latest closure, so a command never runs stale state', () => {
    const seen: number[] = [];
    function Counter() {
      const [count, setCount] = useState(0);
      useRegisterCommands('counter', [{ id: 'show', title: 'Show', run: () => seen.push(count) }, { id: 'inc', title: 'Inc', run: () => setCount((value) => value + 1) }]);
      return <output>{count}</output>;
    }
    render(<CommandRegistryProvider><Palette /><Counter /></CommandRegistryProvider>);
    const click = (name: string) => act(() => { screen.getByRole('button', { name }).click(); });
    click('Show');
    click('Inc');
    click('Inc');
    click('Show');
    expect(seen).toEqual([0, 2]);
  });

  it('does not republish, and hands out the same run, when only a callback changes', () => {
    const published: HostCommand[][] = [];
    function View({ tick }: { tick: number }) {
      useRegisterCommands('view', [{ id: 'a', title: 'A', run: () => void tick }]);
      return null;
    }
    const tree = (tick: number) => <CommandRegistryProvider><Palette onRender={(commands) => { if (published.at(-1) !== commands) published.push(commands); }} /><View tick={tick} /></CommandRegistryProvider>;
    const { rerender } = render(tree(0));
    const first = published.at(-1)![0]!.run;
    rerender(tree(1));
    rerender(tree(2));
    expect(published.at(-1)![0]!.run).toBe(first);
    expect(published).toHaveLength(2);
  });

  it('a command with a disabledReason is shown but never runs, and runs again when it clears', () => {
    const run = vi.fn();
    const tree = (disabledReason?: string) => (
      <CommandRegistryProvider><Palette /><Registers scope="v" commands={[{ id: 'go', title: 'Go', disabledReason, run }]} /></CommandRegistryProvider>
    );
    const { rerender } = render(tree('Nothing selected'));
    expect(screen.getByRole('listitem').getAttribute('data-disabled')).toBe('Nothing selected');
    act(() => { screen.getByRole('button', { name: 'Go' }).click(); });
    expect(run).not.toHaveBeenCalled();
    rerender(tree(undefined));
    expect(screen.getByRole('listitem').hasAttribute('data-disabled')).toBe(false);
    act(() => { screen.getByRole('button', { name: 'Go' }).click(); });
    expect(run).toHaveBeenCalledOnce();
  });

  it('a command removed since it was handed out is a harmless no-op', () => {
    const run = vi.fn();
    let held: HostCommand | undefined;
    const tree = (show: boolean) => (
      <CommandRegistryProvider>
        <Palette onRender={(commands) => { held ??= commands[0]; }} />
        {show && <Registers scope="v" commands={[{ id: 'go', title: 'Go', run }]} />}
      </CommandRegistryProvider>
    );
    const { rerender } = render(tree(true));
    rerender(tree(false));
    expect(() => held!.run()).not.toThrow();
    expect(run).not.toHaveBeenCalled();
  });

  it('nested providers are separate registries', () => {
    function Section({ children }: { children?: ReactNode }) { return <section>{children}</section>; }
    render(
      <CommandRegistryProvider>
        <Registers scope="outer" commands={[cmd('o')]} />
        <Section>
          <CommandRegistryProvider><Registers scope="inner" commands={[cmd('i')]} /><Palette /></CommandRegistryProvider>
        </Section>
      </CommandRegistryProvider>,
    );
    expect(titles()).toEqual(['I']);
  });

  it('does nothing outside a provider, and a palette outside one reads an empty list', () => {
    render(<><Registers scope="v" commands={[cmd('a')]} /><Palette /></>);
    expect(titles()).toEqual([]);
  });

  it('is stable under StrictMode double effects', () => {
    render(<StrictMode><CommandRegistryProvider><Palette /><Registers scope="v" commands={[cmd('a'), cmd('b')]} /></CommandRegistryProvider></StrictMode>);
    expect(titles()).toEqual(['A', 'B']);
  });

  it('gives each palette the same snapshot between changes, so it does not re-render in a loop', () => {
    const snapshots: HostCommand[][] = [];
    render(<CommandRegistryProvider><Palette onRender={(commands) => snapshots.push(commands)} /><Registers scope="v" commands={[cmd('a')]} /></CommandRegistryProvider>);
    const last = snapshots.at(-1)!;
    expect(last).toHaveLength(1);
    expect(snapshots.filter((snapshot) => snapshot === last).length).toBeGreaterThanOrEqual(1);
    expect(snapshots.length).toBeLessThan(5);
  });
});
