import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { HQ_REFERENCES_FEATURE, valueContaining, type Item } from '../../core';
import { boardItems, item, moveShape, setup, writes } from '../../board/test/fixtures';
import { Host } from '../../board/test/host';
import { CardDetail } from '../CardDetail';
import { References } from '../References';
import { createEditor, NOTES_DEBOUNCE_MS } from '../edits';
import { keepCardClear } from '../notification-clearance';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

type Env = Awaited<ReturnType<typeof setup>>;

function openCard(env: Env, id: string) {
  const { container } = render(<Host store={env.store} feedback={env.feedback} detail={env.detail} initialOpen={id} />);
  const aside = container.querySelector<HTMLElement>('aside.work-detail');
  if (aside) return aside;
  return screen.getByRole('complementary', { name: /^Card · / });
}

const toastList = () => within(document.querySelector<HTMLElement>('.hq-toast-list')!);
const openMenu = () => within(document.querySelector<HTMLElement>('[role="menu"]')!);

const patches = (env: Env) => writes(env.calls).filter((c) => c.method === 'patch');
const flush = () => act(async () => { await Promise.resolve(); });

it('clears only intersecting notifications and releases the measurement on close', () => {
  const { container } = render(<>
    <div className="wd-detail-host"><aside className="work-detail" /></div>
    <section className="hq-toast-viewport" />
  </>);
  const host = container.querySelector<HTMLElement>('.wd-detail-host')!;
  const stack = container.querySelector<HTMLElement>('.hq-toast-viewport')!;
  let measure = () => {};
  const disconnect = vi.fn();
  vi.stubGlobal('ResizeObserver', class {
    constructor(fit: () => void) { measure = fit; }
    observe() {}
    disconnect = disconnect;
  });
  try {
    host.getBoundingClientRect = () => new DOMRect(500, 100, 360, 440);
    stack.getBoundingClientRect = () => new DOMRect(504, 455.5, 344, 72);
    const stop = keepCardClear(host.querySelector('aside')!);
    const gap = () => host.style.getPropertyValue('--wd-card-clearance');
    expect(gap()).toBe('85px');
    stack.getBoundingClientRect = () => new DOMRect(504, 350, 344, 177);
    measure();
    expect(gap()).toBe('190px');
    stack.getBoundingClientRect = () => new DOMRect(40, 130, 450, 96);
    measure();
    expect(gap()).toBe('');
    stack.getBoundingClientRect = () => new DOMRect(504, 455, 344, 72);
    measure();
    stop?.();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(gap()).toBe('');
  } finally {
    vi.unstubAllGlobals();
  }
});

describe('card detail autosave (RV-3)', () => {
  it('saves notes 1,200 ms after typing stops, not before, as one patch at the confirmed revision', async () => {
    const env = await setup();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const panel = openCard(env, 'it-shed');
    const notes = within(panel).getByRole('textbox', { name: 'Notes' });
    fireEvent.change(notes, { target: { value: 'Primer first. Then' } });
    await act(async () => { vi.advanceTimersByTime(600); });
    fireEvent.change(notes, { target: { value: 'Primer first. Then two coats.' } });
    await act(async () => { vi.advanceTimersByTime(NOTES_DEBOUNCE_MS - 1); });
    expect(patches(env)).toEqual([]);
    expect(within(panel).getByText('Unsaved changes')).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(1); });
    await flush();
    expect(patches(env).map((c) => c.args.slice(0, 3))).toEqual([['it-shed', 1, { notes: 'Primer first. Then two coats.' }]]);
    expect(env.byId('it-shed').notes).toBe('Primer first. Then two coats.');
  });

  it('leaving the notes field saves at once, and so does closing the panel mid-debounce', async () => {
    const env = await setup();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const panel = openCard(env, 'it-shed');
    const notes = within(panel).getByRole('textbox', { name: 'Notes' });
    fireEvent.change(notes, { target: { value: 'Blur saves' } });
    await act(async () => { fireEvent.blur(notes); });
    expect(patches(env).map((c) => c.args[2])).toEqual([{ notes: 'Blur saves' }]);

    fireEvent.change(within(panel).getByRole('textbox', { name: 'Notes' }), { target: { value: 'Close saves' } });
    await act(async () => { fireEvent.click(within(panel).getByRole('button', { name: 'Close card' })); });
    expect(document.querySelector('aside.work-detail')).toBeNull();
    expect(patches(env).map((c) => c.args[2])).toEqual([{ notes: 'Blur saves' }, { notes: 'Close saves' }]);
    // Nothing is sent a second time when the old debounce would have fired.
    await act(async () => { vi.advanceTimersByTime(NOTES_DEBOUNCE_MS * 2); });
    expect(patches(env)).toHaveLength(2);
  });

  it('a title edit commits on Enter, and Escape reverts it without sending', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-zine');
    const title = within(panel).getByRole('textbox', { name: 'Card title' });
    fireEvent.change(title, { target: { value: 'Draft a pond zine' } });
    fireEvent.keyDown(title, { key: 'Escape' });
    expect((title as HTMLInputElement).value).toBe('Draft a garden zine');
    fireEvent.change(title, { target: { value: 'Draft a winter zine' } });
    await act(async () => { fireEvent.keyDown(title, { key: 'Enter' }); });
    expect(patches(env).map((c) => c.args[2])).toEqual([{ title: 'Draft a winter zine' }]);
  });

  it('offline, unsaved text is labelled as kept for this session only', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-shed');
    env.faults.readsUnavailable(true);
    await act(async () => { await env.store.poll(); });
    fireEvent.change(within(panel).getByRole('textbox', { name: 'Notes' }), { target: { value: 'Offline thought' } });
    expect(within(panel).getByText('this session only')).toBeTruthy();
  });
});

it('keeps text whose save reply was lost after Stop tracking, until a save confirms it', async () => {
  const env = await setup();
  const panel = openCard(env, 'it-shed');
  const notes = () => within(panel).getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement;
  env.faults.next('lose-response');
  fireEvent.change(notes(), { target: { value: 'Saved, but the reply was lost.' } });
  await act(async () => { fireEvent.blur(notes()); });
  const [lost] = env.store.getState().unconfirmed;
  await act(async () => { await env.store.poll(); });
  expect(env.byId('it-shed').notes).toBe('Saved, but the reply was lost.');
  await act(async () => { env.store.dismissUnconfirmed(lost!.requestId); });
  expect(env.store.typed.list()).toMatchObject([{ text: 'Saved, but the reply was lost.' }]);
  await act(async () => { fireEvent.blur(notes()); });
  expect(env.store.typed.list()).toEqual([]);

  await env.device.patch('it-shed', 2, { notes: 'Changed on the phone.' }, env.otherRid());
  await act(async () => { await env.store.poll(); });
  expect(notes().value).toBe('Changed on the phone.');
  await act(async () => { fireEvent.blur(notes()); });
  expect(within(panel).queryByRole('alert')).toBeNull();
});

describe('card detail with the offline queue', () => {
  it('keeps one copy of text edited twice offline, sends it once, then follows the Planner again', async () => {
    const env = await setup({ offlineQueue: true });
    const panel = openCard(env, 'it-shed');
    const notes = () => within(panel).getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement;
    env.faults.readsUnavailable(true);
    await act(async () => { await env.store.poll(); });
    fireEvent.change(notes(), { target: { value: 'Written offline.' } });
    await act(async () => { fireEvent.blur(notes()); });
    fireEvent.change(notes(), { target: { value: 'Written offline, twice.' } });
    await act(async () => { fireEvent.blur(notes()); });
    expect(env.store.getState()).toMatchObject({ queued: [], save: { kind: 'offline', queued: 1 } });
    expect(env.store.typed.list()).toMatchObject([{ text: 'Written offline, twice.', asked: 'Written offline, twice.' }]);

    env.faults.readsUnavailable(false);
    await act(async () => { await env.store.poll(); });
    await act(async () => { await env.store.flushQueued(); });
    expect(patches(env).map((c) => c.args[2])).toEqual([{ notes: 'Written offline, twice.' }]);
    expect(env.byId('it-shed').notes).toBe('Written offline, twice.');
    expect(within(panel).queryByRole('alert')).toBeNull();

    // Another device edits the notes later: this card has nothing unsaved, so it shows the new text.
    await env.device.patch('it-shed', env.byId('it-shed').revision, { notes: 'Changed on the phone.' }, env.otherRid());
    await act(async () => { await env.store.poll(); });
    await act(async () => { fireEvent.blur(notes()); });
    expect(notes().value).toBe('Changed on the phone.');
    expect(within(panel).queryByRole('alert')).toBeNull();
  });

  it('sends the original text when an offline edit is typed back', async () => {
    const env = await setup({ offlineQueue: true });
    const panel = openCard(env, 'it-shed');
    const notes = () => within(panel).getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement;
    env.faults.readsUnavailable(true);
    await act(async () => { await env.store.poll(); });
    for (const value of ['A mistake.', 'Primer first.']) {
      fireEvent.change(notes(), { target: { value } });
      await act(async () => { fireEvent.blur(notes()); });
    }
    expect(notes().value).toBe('Primer first.');
    env.faults.readsUnavailable(false);
    await act(async () => { await env.store.flushQueued(); });
    expect(env.store.getState().queued).toEqual([]);
    expect(env.byId('it-shed').notes).toBe('Primer first.');
  });

  it('adds a second link offline without reporting its own first one as a change elsewhere', async () => {
    const env = await setup({ offlineQueue: true });
    env.faults.readsUnavailable(true);
    await env.store.poll();
    const editor = createEditor(env.store, env.feedback, env.detail, 'it-shed');
    const links = () => env.store.getState().items.find((entry) => entry.id === 'it-shed')!.references;
    for (const label of ['First', 'Second']) {
      const references = [...links(), { kind: 'url' as const, label, url: `https://example.com/${label}` }];
      expect(await editor.save({ references }, { base: { references: links() } })).toMatchObject({ queued: expect.anything() });
    }
    expect(env.detail.conflict('it-shed')).toBeUndefined();
    env.faults.readsUnavailable(false);
    await env.store.flushQueued();
    expect(env.store.getState().queued).toEqual([]);
    expect(env.byId('it-shed').references.map((link) => link.label)).toEqual(['First', 'Second']);
  });
});

describe('card detail conflicts', () => {
  it('notes changed elsewhere since typing began: nothing is sent until the user chooses, and Keep mine re-sends', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-shed');
    const notes = within(panel).getByRole('textbox', { name: 'Notes' });
    fireEvent.change(notes, { target: { value: 'Primer first. Mine.' } });
    await env.device.patch('it-shed', 1, { notes: 'Sand first. Theirs.' }, env.otherRid());
    await act(async () => { await env.store.poll(); });
    await act(async () => { fireEvent.blur(notes); });

    const banner = within(panel).getByRole('alert');
    expect(banner.textContent).toContain('The notes changed in the Planner since you started editing.');
    expect(patches(env)).toEqual([]);
    expect((within(panel).getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement).value).toBe('Primer first. Mine.');

    await act(async () => { fireEvent.click(within(banner).getByRole('button', { name: 'Keep mine' })); });
    expect(patches(env).map((c) => c.args.slice(0, 3))).toEqual([['it-shed', 2, { notes: 'Primer first. Mine.' }]]);
    expect(env.byId('it-shed').notes).toBe('Primer first. Mine.');
    expect(within(panel).queryByRole('alert')).toBeNull();
  });

  it('Use theirs drops the unsent text, shows the Planner value and sends nothing', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-shed');
    const notes = within(panel).getByRole('textbox', { name: 'Notes' });
    fireEvent.change(notes, { target: { value: 'Primer first. Mine.' } });
    await env.device.patch('it-shed', 1, { notes: 'Sand first. Theirs.' }, env.otherRid());
    await act(async () => { await env.store.poll(); });
    await act(async () => { fireEvent.blur(notes); });
    fireEvent.click(within(panel).getByRole('button', { name: 'Use theirs' }));
    expect((within(panel).getByRole('textbox', { name: 'Notes' }) as HTMLTextAreaElement).value).toBe('Sand first. Theirs.');
    expect(within(panel).queryByRole('alert')).toBeNull();
    expect(patches(env)).toEqual([]);
  });

  it('a different field changed elsewhere: the edit is re-applied at the new revision without asking', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-shed');
    await env.device.patch('it-shed', 1, { title: 'Repaint the shed green' }, env.otherRid());
    const notes = within(panel).getByRole('textbox', { name: 'Notes' });
    fireEvent.change(notes, { target: { value: 'Primer first. Two coats.' } });
    await act(async () => { fireEvent.blur(notes); });
    expect(patches(env).map((c) => c.args.slice(0, 3))).toEqual([
      ['it-shed', 1, { notes: 'Primer first. Two coats.' }],
      ['it-shed', 2, { notes: 'Primer first. Two coats.' }],
    ]);
    expect(env.byId('it-shed')).toMatchObject({ title: 'Repaint the shed green', notes: 'Primer first. Two coats.', revision: 3 });
    expect(within(panel).queryByRole('alert')).toBeNull();
  });

  it('a select edit that meets a changed value elsewhere asks instead of overwriting', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-zine');
    await env.device.patch('it-zine', 1, { motivation: 'want' }, env.otherRid());
    fireEvent.click(within(panel).getByRole('button', { name: /^Why:/u }));
    await act(async () => { fireEvent.click(openMenu().getByRole('menuitemradio', { name: 'Need' })); });
    expect(within(panel).getByRole('alert').textContent).toContain('The why changed in the Planner');
    expect(patches(env)).toHaveLength(1);
    fireEvent.click(within(panel).getByRole('button', { name: 'Use theirs' }));
    expect(env.byId('it-zine').motivation).toBe('want');
    expect(patches(env)).toHaveLength(1);
  });

  it('setting an area on a card with none saves it, with no false conflict', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-shed');
    expect(env.byId('it-shed').area).toBeNull();
    const area = within(panel).getByRole('combobox', { name: 'Area' });
    fireEvent.change(area, { target: { value: 'Garden' } });
    await act(async () => { fireEvent.blur(area); });
    expect(patches(env).map((c) => c.args.slice(0, 3))).toEqual([['it-shed', 1, { area: 'Garden' }]]);
    expect(env.byId('it-shed').area).toBe('Garden');
    expect(within(panel).queryByRole('alert')).toBeNull();
  });

  it('an area set from none meets a different field changed elsewhere: re-applied without asking', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-shed');
    await env.device.patch('it-shed', 1, { title: 'Repaint the shed green' }, env.otherRid());
    const area = within(panel).getByRole('combobox', { name: 'Area' });
    fireEvent.change(area, { target: { value: 'Garden' } });
    await act(async () => { fireEvent.blur(area); });
    expect(patches(env).map((c) => c.args.slice(0, 3))).toEqual([
      ['it-shed', 1, { area: 'Garden' }],
      ['it-shed', 2, { area: 'Garden' }],
    ]);
    expect(env.byId('it-shed')).toMatchObject({ title: 'Repaint the shed green', area: 'Garden', revision: 3 });
    expect(within(panel).queryByRole('alert')).toBeNull();
  });
});

describe('card detail status and Undo', () => {
  it('a status pill is a move to the top, and Undo restores the exact place', async () => {
    const env = await setup();
    const before = env.layout();
    const panel = openCard(env, 'it-bread');
    const pills = within(panel).getByRole('group', { name: 'Status' });
    expect(within(pills).getByRole('button', { name: 'Next' }).getAttribute('aria-pressed')).toBe('true');
    await act(async () => { fireEvent.click(within(pills).getByRole('button', { name: 'Active' })); });

    const moved = writes(env.calls);
    expect(moved.map(moveShape)).toEqual([{ method: 'move', args: ['it-bread', 1, 'active', { place: 'top' }] }]);
    expect(env.order('active')[0]).toBe('it-bread');
    expect(within(panel.parentElement!).getByRole('complementary', { name: 'Card · Active' })).toBeTruthy();

    await act(async () => { fireEvent.click(toastList().getByRole('button', { name: 'Undo' })); });
    const undone = writes(env.calls).slice(moved.length);
    expect(undone.map(moveShape)).toEqual([{ method: 'move', args: ['it-bread', 2, 'next', { after_id: 'it-zine' }] }]);
    expect(env.layout()).toEqual(before);
    expect(writes(env.calls).some((c) => c.method === 'patch')).toBe(false);
  });

  it('pressing the current status sends nothing', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-bread');
    await act(async () => { fireEvent.click(within(within(panel).getByRole('group', { name: 'Status' })).getByRole('button', { name: 'Next' })); });
    expect(writes(env.calls)).toEqual([]);
  });

  it('a field edit shows Saved with Undo, and Undo restores the old value', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-zine');
    fireEvent.click(within(panel).getByRole('button', { name: /^Why:/u }));
    await act(async () => { fireEvent.click(openMenu().getByRole('menuitemradio', { name: 'Need' })); });
    expect(env.byId('it-zine').motivation).toBe('need');
    expect(toastList().getByRole('group', { name: 'Saved why' })).toBeTruthy();
    await act(async () => { fireEvent.click(toastList().getByRole('button', { name: 'Undo' })); });
    expect(patches(env).map((c) => c.args.slice(0, 3))).toEqual([
      ['it-zine', 1, { motivation: 'need' }],
      ['it-zine', 2, { motivation: 'exploring' }],
    ]);
    expect(env.byId('it-zine').motivation).toBe('exploring');
    expect(toastList().getByRole('group', { name: 'Undone: Saved why' })).toBeTruthy();
  });
});

describe('card detail checklist, dates and links', () => {
  it('adds, ticks and reorders steps with Alt+↓, keeping step identity', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-shed');
    const adder = within(panel).getByRole('textbox', { name: 'New step' });
    fireEvent.change(adder, { target: { value: 'Buy primer' } });
    await act(async () => { fireEvent.keyDown(adder, { key: 'Enter' }); });
    fireEvent.change(adder, { target: { value: 'Wash the walls' } });
    await act(async () => { fireEvent.click(within(panel).getByRole('button', { name: 'Add step' })); });
    expect(within(panel).getByText('0 of 2 done')).toBeTruthy();

    await act(async () => { fireEvent.click(within(panel).getByRole('checkbox', { name: 'Done: Wash the walls' })); });
    expect(within(panel).getByText('1 of 2 done')).toBeTruthy();

    const [first, second] = env.byId('it-shed').next_steps;
    await act(async () => { fireEvent.keyDown(within(panel).getByRole('checkbox', { name: 'Done: Buy primer' }), { key: 'ArrowDown', altKey: true }); });
    expect(env.byId('it-shed').next_steps.map((s) => [s.id, s.text, s.done])).toEqual([
      [second!.id, 'Wash the walls', true], [first!.id, 'Buy primer', false],
    ]);
    expect(document.activeElement).toBe(within(panel).getByRole('checkbox', { name: 'Done: Buy primer' }));
    expect(patches(env).map((c) => Object.keys(c.args[2] as object))).toEqual([['next_steps'], ['next_steps'], ['next_steps'], ['next_steps']]);
  });

  it('saving an open date form never replaces another date when this one was removed elsewhere', async () => {
    const day = (id: string, value: string) => ({ id, kind: 'target' as const, precision: 'day' as const, value, time: null, end_time: null, tz: null, note: '' });
    const env = await setup({ items: [item('it-shed', 'Repaint the shed', 'active', 1024, { dates: [day('date-a', '2026-10-22'), day('date-b', '2026-10-29')] })] });
    const panel = openCard(env, 'it-shed');
    fireEvent.click(within(panel).getAllByRole('button', { name: 'Edit' })[0]!);
    const form = within(panel).getByRole('group', { name: 'Edit date' });
    fireEvent.change(within(form).getByLabelText(/^Day/u), { target: { value: '2026-10-23' } });
    await env.device.patch('it-shed', 1, { dates: [day('date-b', '2026-10-29')] }, env.otherRid());
    await act(async () => { await env.store.poll(); });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Save date' })); });
    const values = () => env.fixture.control.stored()[0]!.dates.map((d) => d.value);
    expect(values()).toEqual(['2026-10-29']);
    await act(async () => { fireEvent.click(within(panel).getByRole('button', { name: 'Keep mine' })); });
    expect(values()).toEqual(['2026-10-29', '2026-10-23']);
  });

  it.each(['changed', 'removed'])('a date %s on another device is only replaced through Keep mine, however often Save is pressed', async (elsewhere) => {
    const day = (value: string) => ({ id: 'date-a', kind: 'target' as const, precision: 'day' as const, value, time: null, end_time: null, tz: null, note: '' });
    const env = await setup({ items: [item('it-shed', 'Repaint the shed', 'active', 1024, { dates: [day('2026-10-22')] })] });
    const panel = openCard(env, 'it-shed');
    fireEvent.click(within(panel).getByRole('button', { name: 'Edit' }));
    fireEvent.change(within(panel).getByLabelText(/^Day/u), { target: { value: '2026-10-23' } });
    const theirs = elsewhere === 'changed' ? [day('2026-11-30')] : [];
    await env.device.patch('it-shed', 1, { dates: theirs }, env.otherRid());
    const values = () => env.fixture.control.stored()[0]!.dates.map((d) => d.value);
    for (let press = 0; press < 3; press += 1) {
      const again = within(panel).queryByRole('button', { name: 'Save date' });
      if (again) await act(async () => { fireEvent.click(again); });
      expect(values()).toEqual(theirs.map((d) => d.value));
    }
    await act(async () => { fireEvent.click(within(panel).getByRole('button', { name: 'Keep mine' })); });
    expect(values()).toEqual(['2026-10-23']);
    expect(within(panel).queryByRole('group', { name: 'Edit date' })).toBeNull();
  });

  it('unfinished date, step and link forms stay out of the next card', async () => {
    const date = { id: 'date-a', kind: 'target' as const, precision: 'day' as const, value: '2026-10-22', time: null, end_time: null, tz: null, note: '' };
    const env = await setup({ items: [item('it-shed', 'Repaint the shed', 'active', 1024, { dates: [date] }), item('it-zine', 'Print the zine', 'active', 2048)] });
    const show = (id: string) => <CardDetail store={env.store} state={env.store.getState()} feedback={env.feedback} detail={env.detail} itemId={id} onClose={() => {}} />;
    const view = render(show('it-shed'));
    fireEvent.click(view.getByRole('button', { name: 'Edit' }));
    fireEvent.change(view.getByRole('textbox', { name: 'New step' }), { target: { value: 'Prime the shed' } });
    fireEvent.click(view.getByRole('button', { name: '+ Add link' }));
    view.rerender(show('it-zine'));
    expect(within(view.container).getByRole<HTMLTextAreaElement>('textbox', { name: 'Card title' }).value).toBe('Print the zine');
    for (const name of ['Save date', 'Save link']) expect(view.queryByRole('button', { name })).toBeNull();
    expect(within(view.container).getByRole<HTMLInputElement>('textbox', { name: 'New step' }).value).toBe('');
  });

  it('nothing typed while a date or a link is being saved is thrown away', async () => {
    const env = await setup({ items: [item('it-shed', 'Repaint the shed', 'active', 1024)] });
    const patch = env.device.patch;
    let release!: () => void;
    vi.spyOn(env.device, 'patch').mockImplementation(async (...args) => { await new Promise<void>((resolve) => { release = resolve; }); return patch(...args); });
    const panel = within(openCard(env, 'it-shed'));
    const press = (name: string) => act(async () => { fireEvent.click(panel.getByRole('button', { name })); });
    const answer = () => act(async () => { release(); await new Promise((resolve) => setTimeout(resolve)); });
    await press('+ Add a date');
    const day = panel.getByLabelText<HTMLInputElement>(/^Day/u);
    await press('Save date');
    expect(day.disabled).toBe(true);
    await answer();
    expect(panel.queryByRole('group', { name: 'Add a date' })).toBeNull();

    await press('+ Add link');
    const label = panel.getByRole<HTMLInputElement>('textbox', { name: 'Label' });
    fireEvent.change(label, { target: { value: 'Paint shop' } });
    await press('Save link');
    fireEvent.change(label, { target: { value: 'Paint shop, next one' } });
    await answer();
    expect(panel.getByRole<HTMLInputElement>('textbox', { name: 'Label' }).value).toBe('Paint shop, next one');
    expect(env.fixture.control.stored()[0]!.references.map((ref) => ref.label)).toEqual(['Paint shop']);
  });

  it('step text typed while another device changed or removed that step waits for a choice', async () => {
    const steps = ['Wash', 'Sand'].map((text, i) => ({ id: `step-${i}`, text, done: false }));
    for (const elsewhere of [[{ ...steps[0]!, text: 'Wash twice' }, steps[1]!], [steps[1]!]]) {
      const env = await setup({ items: [item('it-shed', 'Repaint the shed', 'active', 1024, { next_steps: steps })] });
      const panel = openCard(env, 'it-shed');
      const field = within(panel).getByRole('textbox', { name: 'Step 1' });
      fireEvent.change(field, { target: { value: 'Wash and rinse' } });
      await env.device.patch('it-shed', 1, { next_steps: elsewhere }, env.otherRid());
      await act(async () => { await env.store.poll(); });
      await act(async () => { fireEvent.blur(field); });
      const stored = () => env.fixture.control.stored()[0]!.next_steps.map((s) => s.text);
      expect(stored()).toEqual(elsewhere.map((s) => s.text));
      await act(async () => { fireEvent.click(within(panel).getByRole('button', { name: 'Keep mine' })); });
      expect(stored()).toContain('Wash and rinse');
      cleanup();
    }
  });

  describe('quick checklist edits', () => {
    const steps = ['Wash', 'Sand', 'Paint'].map((text, i) => ({ id: `step-${i}`, text, done: false }));
    async function openWithHeldSave() {
      const env = await setup({ items: [item('it-shed', 'Repaint the shed', 'active', 1024, { next_steps: steps })] });
      let release!: () => void;
      const held = new Promise<void>((resolve) => { release = resolve; });
      const patch = env.device.patch;
      vi.spyOn(env.device, 'patch').mockImplementationOnce(async (...args) => { await held; return patch(...args); });
      const panel = openCard(env, 'it-shed');
      const tick = (text: string) => act(async () => { fireEvent.click(within(panel).getByRole('checkbox', { name: `Done: ${text}` })); });
      return { env, panel, tick, patch, release: () => act(async () => { release(); await new Promise((resolve) => setTimeout(resolve)); }) };
    }
    const stored = (env: Env) => env.fixture.control.stored()[0]!.next_steps.map((s) => [s.text, s.done]);

    it('keeps every step ticked while the first save is still on its way', async () => {
      const h = await openWithHeldSave();
      await h.tick('Wash');
      await h.tick('Sand');
      await h.tick('Paint');
      await h.release();
      expect(stored(h.env)).toEqual([['Wash', true], ['Sand', true], ['Paint', true]]);
    });

    it('keeps every step added while the first save is still on its way, and shows them at once', async () => {
      const h = await openWithHeldSave();
      const field = within(h.panel).getByRole('textbox', { name: 'New step' });
      for (const text of ['Prime', 'Coat', 'Dry']) {
        await act(async () => { fireEvent.change(field, { target: { value: text } }); });
        await act(async () => { fireEvent.keyDown(field, { key: 'Enter' }); });
      }
      await h.tick('Dry');
      expect(within(h.panel).getAllByRole<HTMLInputElement>('checkbox').map((box) => box.getAttribute('aria-label'))).toEqual(['Wash', 'Sand', 'Paint', 'Prime', 'Coat', 'Dry'].map((text) => `Done: ${text}`));
      await h.release();
      expect(stored(h.env)).toEqual([['Wash', false], ['Sand', false], ['Paint', false], ['Prime', false], ['Coat', false], ['Dry', true]]);
      expect(h.env.detail.conflict('it-shed')).toBeUndefined();
    });

    it('keeps both ticks when another device changed the notes', async () => {
      const h = await openWithHeldSave();
      await h.patch('it-shed', 1, { notes: 'From another device' }, h.env.otherRid());
      await h.tick('Wash');
      await h.tick('Sand');
      await h.release();
      expect(stored(h.env)).toEqual([['Wash', true], ['Sand', true], ['Paint', false]]);
      expect(h.env.detail.conflict('it-shed')).toBeUndefined();
    });

    it('never overwrites a step added on another device without asking', async () => {
      const h = await openWithHeldSave();
      await h.patch('it-shed', 1, { next_steps: [...steps, { id: 'step-9', text: 'From another device', done: false }] }, h.env.otherRid());
      await h.tick('Wash');
      await h.tick('Sand');
      await h.release();
      expect(stored(h.env)).toEqual([['Wash', false], ['Sand', false], ['Paint', false], ['From another device', false]]);
      expect(h.env.detail.conflict('it-shed')).toMatchObject({
        fields: ['next_steps'], mine: { next_steps: [{ text: 'Wash', done: true }, { text: 'Sand', done: true }, { text: 'Paint', done: false }] },
      });
    });
  });

  it('adds a typed date only on Save date, keeps a precision change on the same period, and shows Planner errors', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-zine');
    expect(within(panel).getByText('No dates. Nothing is dated unless you add one.')).toBeTruthy();
    fireEvent.click(within(panel).getByRole('button', { name: '+ Add a date' }));
    const form = within(panel).getByRole('group', { name: 'Add a date' });
    expect(writes(env.calls)).toEqual([]);

    const precision = within(form).getByRole('combobox', { name: 'Precision' });
    fireEvent.change(precision, { target: { value: 'week' } });
    const week = within(form).getByRole('textbox', { name: /Week/u }) as HTMLInputElement;
    expect(week.value).toBe(valueContaining('week', '2026-10-21'));
    fireEvent.change(week, { target: { value: 'next fortnight' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Save date' })); });
    expect(within(form).getByRole('alert').textContent).not.toBe('');
    expect(env.byId('it-zine').dates).toEqual([]);

    fireEvent.change(precision, { target: { value: 'day' } });
    fireEvent.change(within(form).getByRole('combobox', { name: 'Kind' }), { target: { value: 'deadline' } });
    fireEvent.change(within(form).getByLabelText(/^Day/u), { target: { value: '2026-10-30' } });
    await act(async () => { fireEvent.click(within(form).getByRole('button', { name: 'Save date' })); });
    expect(patches(env).at(-1)!.args[2]).toEqual({
      dates: [{ id: expect.any(String), kind: 'deadline', precision: 'day', value: '2026-10-30', time: null, end_time: null, tz: null, note: '' }],
    });
    expect(within(panel).queryByRole('group', { name: 'Add a date' })).toBeNull();
    expect(env.byId('it-zine').dates).toMatchObject([{ kind: 'deadline', value: '2026-10-30' }]);
  });

  it('links open outside HQ with no opener and no port call; HQ references are read-only provenance', async () => {
    const target = {
      version: 1 as const, domain: 'social' as const, projectId: 'fixture-project', kind: 'draft', entityId: 'draft-1',
      title: 'Spring post', returnDestination: { domain: 'work' as const, destination: 'home' },
    };
    const items: Item[] = [
      ...boardItems().filter((i) => i.id !== 'it-zine'),
      item('it-zine', 'Draft a garden zine', 'next', 1024, {
        references: [
          { id: 'ref-web', kind: 'url', label: 'Zine layout notes', url: 'https://example.com/zine' },
          { id: 'ref-hq', kind: 'hq', label: 'Spring post', target },
        ],
      }),
    ];
    const env = await setup({ items, features: [HQ_REFERENCES_FEATURE] });
    const panel = openCard(env, 'it-zine');
    const links = within(panel).getByRole('region', { name: 'Links' });
    const link = within(links).getByRole('link', { name: /Zine layout notes/u });
    expect([link.getAttribute('href'), link.getAttribute('target'), link.getAttribute('rel')])
      .toEqual(['https://example.com/zine', '_blank', 'noopener noreferrer']);
    expect(within(links).getByText('example.com')).toBeTruthy();

    const calls = env.calls.length;
    fireEvent.click(link);
    expect(env.calls).toHaveLength(calls);

    expect(within(links).getAllByRole('link')).toHaveLength(1);
    expect(within(links).getByText('Social · Draft')).toBeTruthy();
    expect(within(links).getByText('Not resolved')).toBeTruthy();
    expect(within(links).getByText(/Read-only here; following it never starts anything\./u)).toBeTruthy();
  });

  it('renders only saved HTTP and HTTPS references as links and keeps other labels readable', () => {
    const urls = ['http://example.org/', 'https://example.org/', 'javascript:void(0)', 'data:text/plain,example',
      'VbScript:example', 'file:///example', '//example.org/', 'https://'];
    const references = urls.map((url, i) => ({ id: `ref-${i}`, kind: 'url' as const, label: `Reference ${i}`, url }));
    render(<References references={references} onSave={vi.fn()} />);
    expect(screen.getAllByRole('link').map(link => link.getAttribute('href'))).toEqual(urls.slice(0, 2));
    for (const { label } of references.slice(2)) expect(screen.getByText(label).closest('a')).toBeNull();
  });

  it('adds a web link through the Planner and shows its validation message for a bad address', async () => {
    const env = await setup();
    const panel = openCard(env, 'it-zine');
    const links = within(panel).getByRole('region', { name: 'Links' });
    fireEvent.click(within(links).getByRole('button', { name: '+ Add link' }));
    fireEvent.change(within(links).getByRole('textbox', { name: 'Label' }), { target: { value: 'Paper sizes' } });
    fireEvent.change(within(links).getByRole('textbox', { name: /Web address/u }), { target: { value: 'javascript:alert(1)' } });
    await act(async () => { fireEvent.click(within(links).getByRole('button', { name: 'Save link' })); });
    expect(within(links).getByRole('alert').textContent).not.toBe('');
    expect(env.byId('it-zine').references).toEqual([]);

    fireEvent.change(within(links).getByRole('textbox', { name: /Web address/u }), { target: { value: 'https://example.org/paper' } });
    await act(async () => { fireEvent.click(within(links).getByRole('button', { name: 'Save link' })); });
    expect(env.byId('it-zine').references).toMatchObject([{ kind: 'url', label: 'Paper sizes', url: 'https://example.org/paper' }]);
  });
});

describe('card detail states', () => {
  it('an item missing from the snapshot says so and changes nothing', async () => {
    const env = await setup();
    render(<Host store={env.store} feedback={env.feedback} detail={env.detail} initialOpen="it-gone" />);
    expect(screen.getByText('This item isn’t in the Planner snapshot')).toBeTruthy();
    expect(writes(env.calls)).toEqual([]);
  });

  it('an archived item says archive is not Done, and Restore un-archives it', async () => {
    const env = await setup({ items: [...boardItems(), item('it-old', 'Old fence plan', 'considering', 4096, { archived_at: '2026-10-10T10:00:00.000Z' })] });
    const panel = openCard(env, 'it-old');
    const status = within(panel).getByRole('status');
    expect(status.textContent).toContain('not on the board; archive is not Done');
    await act(async () => { fireEvent.click(within(status).getByRole('button', { name: 'Restore' })); });
    expect(writes(env.calls).map((c) => [c.method, ...c.args.slice(0, 3)])).toEqual([['setArchived', 'it-old', 1, false]]);
    expect(env.byId('it-old').archived_at).toBeNull();
  });
});
