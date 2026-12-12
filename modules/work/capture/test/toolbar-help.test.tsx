import { readFileSync } from 'node:fs';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { parseProjectContext } from '@hq/contracts';
import { TOOLBAR_CAPTURE_NOTE, WorkDomain, workSession } from '../../nav';
import { fixedNow, installPlanner, uninstallPlanner } from '../../nav/test/support';

const context = parseProjectContext({ id: 'capture-focus', name: 'Capture fixture' })!;
const styles = ['capture/capture.css', 'nav/nav.css'].map(path => readFileSync(`modules/work/${path}`, 'utf8')).join('\n');
const pointer = { button: 0, isPrimary: true, pointerId: 7, pointerType: 'mouse' };

afterEach(() => { cleanup(); uninstallPlanner(); vi.restoreAllMocks(); });

async function mount() {
  const { recorded } = installPlanner({ items: [] });
  await workSession(context.id).store.load();
  const view = render(<>
    <style>{styles}</style>
    <WorkDomain context={context} destination="board/week" appearance="light" navigate={vi.fn()}
      desktop={{ platform: 'browser', versions: { electron: null } }} now={fixedNow} />
  </>);
  const input = screen.getByRole('textbox', { name: 'Capture to Inbox' });
  const form = screen.getByRole('form', { name: 'Quick capture' });
  const help = within(form).getByText(TOOLBAR_CAPTURE_NOTE).parentElement!;
  return { ...view, recorded, input, form, help };
}

it('keeps the help row in flow from the press on Set time through release, without activating early or writing twice', async () => {
  const { recorded, input, help } = await mount();
  const user = userEvent.setup();
  await user.type(input, 'Sort the postcards{Enter}');
  const schedule = await screen.findByRole('button', { name: 'Set time for “Sort the postcards”' });
  expect(document.activeElement).toBe(input);
  expect(input).toHaveProperty('value', '');
  expect(screen.getByRole('group', { name: 'Captured “Sort the postcards” to Inbox' })).toBeTruthy();

  // happy-dom does no hit testing. Check the actual CSS at the focus handoff,
  // before sending the release that a click-only test would skip.
  expect(fireEvent.pointerDown(schedule, pointer)).toBe(true);
  expect(fireEvent.mouseDown(schedule)).toBe(true);
  schedule.focus();
  expect(document.activeElement).toBe(schedule);
  expect(getComputedStyle(help).display).toBe('grid');
  expect(getComputedStyle(help).visibility).toBe('hidden');
  expect(screen.queryByRole('dialog')).toBeNull();
  fireEvent.pointerUp(schedule, pointer);
  expect(getComputedStyle(help).display).toBe('grid');
  fireEvent.mouseUp(schedule);
  fireEvent.click(schedule, { detail: 1 });
  expect(getComputedStyle(help).display).toBe('none');
  const dialog = screen.getByRole('dialog', { name: 'Schedule “Sort the postcards”' });
  expect(within(dialog).getByLabelText('Start time')).toHaveProperty('value', '09:00');
  fireEvent.keyDown(dialog, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(recorded.writes().map(call => call.method)).toEqual(['create']);
});

it('keeps the neighbouring filters aligned through release and lets Search take focus', async () => {
  const { input, form, help, recorded } = await mount();
  const filters = screen.getByRole('button', { name: 'Filters' });
  await userEvent.setup().click(filters);
  expect(filters.getAttribute('aria-expanded')).toBe('true');
  const search = screen.getByRole('searchbox', { name: 'Search' });
  const releases: string[] = [];
  search.addEventListener('pointerup', () => releases.push(getComputedStyle(form.parentElement!).alignItems));
  expect(getComputedStyle(form.parentElement!).alignItems).toBe('flex-start');
  input.focus();
  expect(getComputedStyle(form.parentElement!).alignItems).toBe('flex-start');
  await userEvent.setup().click(search);
  expect(releases).toEqual(['flex-start']);
  expect(document.activeElement).toBe(search);
  expect(getComputedStyle(help).display).toBe('none');
  expect(recorded.writes()).toEqual([]);
});

it('releases a cancelled or abandoned press without activating a neighbour or clearing unsent text', async () => {
  const { recorded, input, form, help, unmount } = await mount();
  const next = screen.getByRole('button', { name: 'Next week' });
  const activate = vi.fn();
  next.addEventListener('click', activate);
  fireEvent.change(input, { target: { value: 'Keep this draft' } });
  const press = () => {
    input.focus();
    fireEvent.pointerDown(next, pointer);
    next.focus();
    expect(getComputedStyle(help).display).toBe('grid');
  };
  press();
  fireEvent.pointerCancel(window, { pointerId: 8 });
  expect(getComputedStyle(help).display).toBe('grid');
  fireEvent.pointerCancel(window, pointer);
  expect(getComputedStyle(help).display).toBe('none');
  press();
  fireEvent(window, new Event('blur'));
  expect(getComputedStyle(help).display).toBe('none');
  press();
  const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
  fireEvent.pointerUp(window, pointer);
  frame.mock.calls[0]![0](0);
  expect(getComputedStyle(help).display).toBe('none');
  expect(activate).not.toHaveBeenCalled();
  expect(input).toHaveProperty('value', 'Keep this draft');
  expect(recorded.writes()).toEqual([]);
  press();
  unmount();
  expect(form.hasAttribute('data-hold-help')).toBe(false);
});

it('dismisses plain help on Escape or keyboard exit and leaves explicit date actions available on blur', async () => {
  const { recorded, input, form, help } = await mount();
  const next = screen.getByRole('button', { name: 'Next week' });
  input.focus();
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(document.activeElement).toBe(input);
  expect(form.hasAttribute('data-help-dismissed')).toBe(true);
  expect(getComputedStyle(help).display).toBe('none');
  next.focus();
  input.focus();
  // happy-dom does not implement :focus-within. Check that focus restores
  // control to the toolbar's ordinary focus rule.
  expect(form.hasAttribute('data-help-dismissed')).toBe(false);
  next.focus();
  expect(form.hasAttribute('data-hold-help')).toBe(false);
  expect(getComputedStyle(help).display).toBe('none');
  input.focus();
  fireEvent.change(input, { target: { value: 'Plant herbs tomorrow' } });
  fireEvent.keyDown(input, { key: 'Escape' });
  const add = screen.getByRole('button', { name: 'Add date' });
  fireEvent.click(add);
  next.focus();
  expect(getComputedStyle(help).display).toBe('grid');
  expect(screen.getByRole('button', { name: 'Remove date' })).toBeTruthy();
  expect(recorded.writes()).toEqual([]);
});
