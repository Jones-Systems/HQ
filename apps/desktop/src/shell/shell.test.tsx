import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { HqServices } from '@hq/contracts/services';
import type { Appearance } from '@hq/contracts';
import { createObservedStatusStore } from '../services/observed-status';
import { DataSourcesProvider } from '../settings/DataSources';
import { AppearanceControl } from './AppearanceControl';
import { PROJECT_SCOPE, ProjectSwitcher } from './ProjectSwitcher';
import { Rail } from './Rail';
import { SourcesStatus } from './SourcesStatus';
import { destinationLabel, TopBar } from './TopBar';

const original = window.hqServices;
afterEach(() => { cleanup(); Object.defineProperty(window, 'hqServices', { configurable: true, value: original }); });
function services() {
  const value = {
    config: { status: vi.fn(async () => ({ configured: true, policy: 'ok', transport: 'https' })), set: vi.fn() },
    social: { call: vi.fn() }, work: { call: vi.fn() },
    wiki: { indexStatus: vi.fn(async () => ({ ok: false })) },
  };
  Object.defineProperty(window, 'hqServices', { configurable: true, value: value as unknown as HqServices });
  return value;
}

it('summarises every source on one top-bar button, shows the worst shape and opens rows without probing', async () => {
  const value = services(); const manage = vi.fn();
  render(<DataSourcesProvider><SourcesStatus onManage={manage} /></DataSourcesProvider>);
  const trigger = await screen.findByRole('button', { name: 'Data sources: Social: Set up · not checked; Work: Set up · not checked; Local Wiki: Index unavailable' });
  // Updated deliberately (was the warning half dot): an unreadable index is "unavailable", its own slashed ring, and the chip says which source.
  expect(trigger.querySelector('.hq-status--unavailable')).toBeTruthy();
  expect(trigger.querySelector('.shell-chip-label')?.textContent).toBe('Wiki unavailable');
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  const row = screen.getByRole('button', { name: 'Social: Set up · not checked' });
  expect(document.activeElement).toBe(row);
  expect(screen.getByRole('region', { name: 'Data sources' }).closest('[data-hq-overlay="open"]')).toBeTruthy();
  fireEvent.click(row);
  expect(manage).toHaveBeenCalledWith('social', trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(value.social.call).not.toHaveBeenCalled(); expect(value.work.call).not.toHaveBeenCalled();
});

it('closes the sources popover with Escape and returns focus to its button', async () => {
  services(); const manage = vi.fn();
  render(<DataSourcesProvider><SourcesStatus onManage={manage} /></DataSourcesProvider>);
  const trigger = await screen.findByRole('button', { name: /^Data sources: / });
  fireEvent.click(trigger);
  fireEvent.keyDown(screen.getByRole('button', { name: /^Recheck Social/ }), { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(trigger);
  fireEvent.click(trigger);
  fireEvent.click(screen.getByRole('button', { name: 'Manage in Settings' }));
  expect(manage).toHaveBeenCalledWith(null, trigger);
});

it('explains the source count and only rechecks the chosen source on request', async () => {
  const call = vi.fn()
    .mockResolvedValueOnce({ ok: true, value: { sources: [{ state: 'not-configured' }] } })
    .mockResolvedValueOnce({ ok: true, value: { sources: [{ state: 'indexing' }] } });
  const config = { status: vi.fn(async () => ({ configured: false, policy: 'ok', transport: null })), set: vi.fn() };
  Object.defineProperty(window, 'hqServices', { configurable: true, value: { config, wikiAdmin: { call } } });
  render(<DataSourcesProvider store={createObservedStatusStore()}>
    <SourcesStatus onManage={vi.fn()} /><button>Next action</button>
  </DataSourcesProvider>);
  await screen.findByText('3 sources not set up');
  const trigger = screen.getByRole('button', { name: /^Data sources: / });
  fireEvent.click(trigger);
  expect(call.mock.calls).toEqual([['status', {}]]);
  fireEvent.click(screen.getByRole('button', { name: /^Recheck Local Wiki/ }));
  await screen.findByText('Wiki indexing');
  expect(call.mock.calls).toEqual([['status', {}], ['recheck', {}]]);
  expect(config.status).toHaveBeenCalledTimes(2);
  fireEvent.blur(screen.getByRole('button', { name: 'Manage in Settings' }), { relatedTarget: screen.getByText('Next action') });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
});

it('keeps the open Design project separate from the local or recent menu and preserves both keyboard paths', async () => {
  services();
  const local = { id: 'hq-local', name: 'Local projects' };
  const active = { id: 'island', name: 'Tideline' };
  const source = { getSnapshot: () => [], currentId: () => null, subscribe: () => () => {} };
  const store = createObservedStatusStore();
  const select = vi.fn(); const browse = vi.fn();
  const bar = (project: typeof local, sampleDestination: string | null = null) => <DataSourcesProvider store={store}>
    <TopBar project={project} recentProjects={[active]} fallbackProject={local} domain="design" destination="review/canvas"
      design={{ source, activeProject: active, sampleDestination }} settingsOpen={false} returnLabel={null}
      appearance="system" storageAvailable onBack={vi.fn()} onSelectProject={select} onBrowseProjects={browse}
      onManageSources={vi.fn()} onAppearance={vi.fn()} />
  </DataSourcesProvider>;
  const view = render(bar(local));
  await screen.findByText('Wiki unavailable');
  expect(screen.getAllByText(active.name)).toHaveLength(1);
  const menu = screen.getByRole('button', { name: 'Local and recent projects' });
  expect(menu.textContent).toBe('Local');
  fireEvent.keyDown(menu, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(screen.getByRole('menuitemradio', { name: local.name, checked: true }));
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
  expect(document.activeElement).toBe(menu);
  expect(select).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Change project (Tideline)' }));
  expect(browse).toHaveBeenCalledOnce();
  view.rerender(bar(active));
  const recent = screen.getByRole('button', { name: 'Recent projects, current source: Tideline' });
  expect(recent.textContent).toBe('Recent');
  expect(screen.getByRole('button', { name: 'Change project (Tideline)' }).textContent).toBe(active.name);
  fireEvent.keyDown(recent, { key: 'ArrowDown' });
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
  expect(select).toHaveBeenCalledWith(local);

  view.rerender(bar(local, 'projects/projects'));
  expect(screen.queryByRole('button', { name: /^Data sources/ })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Local and recent projects' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Change project (Tideline)' })).toBeTruthy();
  expect(view.container.querySelector('.shell-sample')).toBeNull();
  view.rerender(bar(local));
  expect(screen.getByRole('button', { name: /^Data sources/ })).toBeTruthy();
});

it('lists the current, recent and fallback projects once, switches only on an explicit pick and says what each domain follows', () => {
  const select = vi.fn(); const browse = vi.fn();
  const view = render(<ProjectSwitcher current={{ id: 'larkspur', name: 'Larkspur Tea Co.' }} domain="work" onSelect={select} onBrowse={browse}
    recent={[{ id: 'larkspur', name: 'Larkspur Tea Co.' }, { id: 'atlas', name: 'Atlas Week' }]} fallback={{ id: 'hq-local', name: 'Local projects' }} />);
  expect(screen.getByText('Work isn’t project-scoped')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Project: Larkspur Tea Co.' }));
  const menu = screen.getByRole('menu');
  expect(menu.getAttribute('data-hq-overlay')).toBe('open');
  expect(within(menu).getAllByRole('menuitemradio').map(item => [item.textContent, item.getAttribute('aria-checked')]))
    .toEqual([['Larkspur Tea Co.', 'true'], ['Atlas Week', 'false'], ['Local projects', 'false']]);
  fireEvent.click(within(menu).getByRole('menuitemradio', { name: /Larkspur/ }));
  expect(select).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Project: Larkspur Tea Co.' }));
  fireEvent.click(screen.getByRole('menuitemradio', { name: /Atlas Week/ }));
  expect(select).toHaveBeenCalledWith({ id: 'atlas', name: 'Atlas Week' });
  fireEvent.click(screen.getByRole('button', { name: 'Project: Larkspur Tea Co.' }));
  fireEvent.click(screen.getByRole('menuitem', { name: 'Browse Design projects…' }));
  expect(browse).toHaveBeenCalledOnce();
  view.rerender(<ProjectSwitcher current={{ id: 'larkspur', name: 'Larkspur Tea Co.' }} domain="design" onSelect={select} onBrowse={browse} recent={[]} fallback={{ id: 'hq-local', name: 'Local projects' }} />);
  for (const note of Object.values(PROJECT_SCOPE)) if (note) expect(screen.queryByText(note)).toBeNull();
});

it('makes the domains one tab stop with arrow-key movement and marks Settings when it is open', () => {
  const navigate = vi.fn(); const settings = vi.fn();
  const view = render(<Rail current="work" settingsOpen={false} compact onNavigate={navigate} onOpenSettings={settings} />);
  const nav = within(screen.getByRole('navigation', { name: 'Domains' }));
  expect(nav.getAllByRole('button').filter(button => button.tabIndex === 0).map(button => button.textContent)).toEqual(['Work']);
  expect(nav.getByRole('button', { name: 'Work' }).getAttribute('aria-current')).toBe('page');
  nav.getByRole('button', { name: 'Work' }).focus();
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(nav.getByRole('button', { name: 'Wiki' }));
  fireEvent.keyDown(document.activeElement!, { key: 'ArrowDown' });
  expect(document.activeElement).toBe(nav.getByRole('button', { name: 'Design' }));
  fireEvent.keyDown(document.activeElement!, { key: 'End' });
  expect(document.activeElement).toBe(nav.getByRole('button', { name: 'Wiki' }));
  expect(navigate).not.toHaveBeenCalled();
  fireEvent.click(document.activeElement!);
  expect(navigate).toHaveBeenCalledWith('wiki');
  const opener = screen.getByRole('button', { name: 'Settings' });
  fireEvent.click(opener);
  expect(settings).toHaveBeenCalledWith(opener);
  view.rerender(<Rail current="work" settingsOpen compact onNavigate={navigate} onOpenSettings={settings} />);
  expect(screen.getByRole('button', { name: 'Settings' }).getAttribute('aria-current')).toBe('page');
  expect(nav.getByRole('button', { name: 'Work' }).getAttribute('aria-current')).toBeNull();
});

it('offers every appearance as a radio with arrow keys, and a stepping button for compact windows', () => {
  const change = vi.fn<(next: Appearance, cycled: boolean) => void>();
  render(<AppearanceControl appearance="light" onChange={change} />);
  const group = screen.getByRole('radiogroup', { name: 'Appearance' });
  expect(within(group).getAllByRole('radio').map(radio => [radio.getAttribute('aria-label'), radio.getAttribute('aria-checked'), radio.tabIndex]))
    .toEqual([['Light', 'true', 0], ['Dark', 'false', -1], ['System', 'false', -1]]);
  fireEvent.keyDown(within(group).getByRole('radio', { name: 'Light' }), { key: 'ArrowLeft' });
  expect(change).toHaveBeenLastCalledWith('system', false);
  fireEvent.click(screen.getByRole('button', { name: 'Appearance: Light' }));
  expect(change).toHaveBeenLastCalledWith('dark', true);
});

it('names the location crumb with the module’s own section name and never shows route text', () => {
  expect(destinationLabel('work', 'home')).toBeNull();
  expect(destinationLabel('work', '')).toBeNull();
  expect(destinationLabel('work', 'board')).toBe('Status board');
  expect(destinationLabel('work', 'board/by-date')).toBe('By date');
  expect(destinationLabel('work', 'item/cc02')).toBe('Card');
  expect(destinationLabel('work', 'board?view=detail')).toBe('Status board');
  expect(destinationLabel('social', 'channels')).toBe('Channels & accounts');
  // A destination the module does not recognise has no crumb, rather than its slug dressed up as a title.
  for (const domain of ['work', 'social', 'wiki'] as const) expect(destinationLabel(domain, 'some-unknown-slug/42')).toBeNull();
});

it('shows a visible control that folds and unfolds the rail, with a name that says what it will do', () => {
  const onToggle = vi.fn();
  const view = render(<Rail current="design" settingsOpen={false} compact={false} onNavigate={vi.fn()} onOpenSettings={vi.fn()} onToggle={onToggle} />);
  fireEvent.click(screen.getByRole('button', { name: 'Collapse navigation' }));
  expect(onToggle).toHaveBeenCalledOnce();
  view.rerender(<Rail current="design" settingsOpen={false} compact onNavigate={vi.fn()} onOpenSettings={vi.fn()} onToggle={onToggle} />);
  expect(screen.getByRole('button', { name: 'Expand navigation' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Collapse navigation' })).toBeNull();
});

it('offers no fold control where the rail is fixed, and keeps it out of the domain arrow-key group', () => {
  const view = render(<Rail current="design" settingsOpen={false} compact onNavigate={vi.fn()} onOpenSettings={vi.fn()} />);
  expect(screen.queryByRole('button', { name: /navigation$/ })).toBeNull();
  view.rerender(<Rail current="design" settingsOpen={false} compact onNavigate={vi.fn()} onOpenSettings={vi.fn()} onToggle={vi.fn()} />);
  const nav = screen.getByRole('navigation', { name: 'Domains' });
  expect(within(nav).queryByRole('button', { name: /navigation$/ })).toBeNull();
});

it('puts a shape on a domain whose source needs a look, names it for assistive technology, and leaves the label text alone', () => {
  const view = render(<Rail current="design" settingsOpen={false} compact onNavigate={vi.fn()} onOpenSettings={vi.fn()}
    attention={{ work: { tone: 'warning', word: 'Unreachable' }, wiki: { tone: 'info', word: 'Indexing' } }} />);
  const nav = within(screen.getByRole('navigation', { name: 'Domains' }));
  const work = nav.getByRole('button', { name: 'Work' });
  expect(work.querySelector('.hq-status--warning')?.getAttribute('aria-hidden')).toBe('true');
  expect(nav.getByRole('button', { name: 'Wiki' }).querySelector('.hq-status--info')).toBeTruthy();
  // The word is the button's description, not part of its name or its text, and Design (no remote source) has no pip.
  expect(work.textContent).toBe('Work');
  expect(document.getElementById(work.getAttribute('aria-describedby')!)?.textContent).toBe('Work: Unreachable');
  expect(nav.getByRole('button', { name: 'Design' }).querySelector('.shell-rail-pip')).toBeNull();
  expect(nav.getByRole('button', { name: 'Social' }).hasAttribute('aria-describedby')).toBe(false);
  view.rerender(<Rail current="design" settingsOpen={false} compact onNavigate={vi.fn()} onOpenSettings={vi.fn()} />);
  expect(document.querySelector('.shell-rail-pip')).toBeNull();
});
