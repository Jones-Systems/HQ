import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useState, type RefCallback } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Button, Dialog, Menu, Popover, Portal, Sheet, Tooltip, computeFloatingPosition } from '../src';
import { mergeRefs } from '../src/components/internal';
import { installExitAnimations, type FakeAnimationEngine } from './support/animations';

let engine: FakeAnimationEngine;
beforeEach(() => { engine = installExitAnimations(); });
afterEach(() => {
  cleanup();
  engine.restore();
  document.documentElement.removeAttribute('data-hq-motion');
  vi.useRealTimers();
});

const settle = () => act(async () => { engine.finish(); await Promise.resolve(); await Promise.resolve(); });

describe('computeFloatingPosition', () => {
  const viewport = { width: 800, height: 600 };
  const anchor = { left: 100, top: 100, width: 80, height: 30 };
  const box = { width: 200, height: 100 };

  it('places a box below its anchor, aligned to the start, with an offset', () => {
    expect(computeFloatingPosition(anchor, box, viewport, 'bottom-start', { offset: 6 })).toEqual({ x: 100, y: 136, placement: 'bottom-start' });
  });

  it('centres on the anchor and aligns to the end', () => {
    const middle = { left: 400, top: 300, width: 80, height: 30 };
    expect(computeFloatingPosition(middle, box, viewport, 'top', { offset: 6 })).toEqual({ x: 340, y: 194, placement: 'top-center' });
    expect(computeFloatingPosition(middle, box, viewport, 'bottom-end', { offset: 6 })).toEqual({ x: 280, y: 336, placement: 'bottom-end' });
  });

  it('slides off the viewport edge by the padding when the anchor is near it', () => {
    expect(computeFloatingPosition(anchor, box, viewport, 'bottom-end', { padding: 8 }).x).toBe(8);
  });

  it('flips to the opposite side when the requested side does not fit and the other does', () => {
    const low = { left: 100, top: 560, width: 80, height: 30 };
    expect(computeFloatingPosition(low, box, viewport, 'bottom-start').placement).toBe('top-start');
    const high = { left: 100, top: 10, width: 80, height: 30 };
    expect(computeFloatingPosition(high, box, viewport, 'top-start').placement).toBe('bottom-start');
  });

  it('keeps the side when neither side fits better, and slides along the cross axis to stay inside the viewport', () => {
    const right = { left: 760, top: 100, width: 30, height: 30 };
    const result = computeFloatingPosition(right, box, viewport, 'bottom-start', { padding: 8 });
    expect(result.x).toBe(800 - 200 - 8);
    expect(result.placement).toBe('bottom-start');
  });

  it('places beside the anchor for left and right', () => {
    expect(computeFloatingPosition(anchor, box, viewport, 'right-start', { offset: 6 })).toEqual({ x: 186, y: 100, placement: 'right-start' });
    expect(computeFloatingPosition({ ...anchor, left: 700 }, box, viewport, 'right').placement).toBe('left-center');
  });
});

describe('nested modal focus', () => {
  it('gives a portalled editor exclusive focus, then restores its exact opener in the review', async () => {
    const user = userEvent.setup();
    const exit = vi.fn();
    function Review() {
      const [editing, setEditing] = useState(false);
      return <>
        <Button>Outside</Button>
        <Dialog title="Review" open onClose={exit}>
          <Button>Back to canvas</Button>
          <Button onClick={() => setEditing(true)}>Visual edit</Button>
          {editing && <Portal>
            <Dialog title="Edit" open onClose={() => setEditing(false)}>
              <textarea aria-label="Replacement" />
              <Button>Save</Button>
            </Dialog>
          </Portal>}
        </Dialog>
      </>;
    }
    render(<Review />);
    const parent = screen.getByRole('dialog', { name: 'Review' });
    const opener = screen.getByRole('button', { name: 'Visual edit' });
    await user.click(opener);
    const field = screen.getByRole('textbox');
    expect(parent.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(field);
    await user.type(field, 'On Friday');
    expect((field as HTMLTextAreaElement).value).toBe('On Friday');
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save' }));
    await user.tab();
    expect(document.activeElement).toBe(field);
    screen.getByRole('button', { name: 'Outside' }).focus();
    expect(document.activeElement).toBe(field);
    await user.keyboard('{Escape}');
    expect(exit).not.toHaveBeenCalled();
    expect(parent.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(opener);
    await user.keyboard('{Escape}');
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('keeps the child active when a sheet and its editor mount together and the parent unmounts', () => {
    const { unmount } = render(<Sheet title="Setup" open onClose={() => {}}>
      <Portal><Dialog title="Details" open onClose={() => {}}><input aria-label="Name" /></Dialog></Portal>
    </Sheet>);
    expect(document.activeElement).toBe(screen.getByRole('textbox'));
    unmount();
    render(<Dialog title="Another project" open onClose={() => {}}><Button>Done</Button></Dialog>);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Done' }));
  });
});

describe('Dialog presence', () => {
  function Harness({ onClose = () => {} }: { onClose?: () => void }) {
    const [open, setOpen] = useState(false);
    return <>
      <Button onClick={() => setOpen(true)}>Rename</Button>
      <Dialog open={open} onClose={() => { onClose(); setOpen(false); }} title="Rename card"><input aria-label="Name" defaultValue="Original" /></Dialog>
    </>;
  }

  it('keeps the layer mounted, inert and hidden from assistive technology until its exit animation ends', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Rename' });
    await user.click(opener);
    const layer = document.querySelector<HTMLElement>('.hq-dialog-layer')!;
    expect(layer.getAttribute('data-hq-presence')).toBe('enter');
    expect(layer.getAttribute('data-hq-motion')).toBe('dialog');
    expect(screen.getByRole('dialog', { name: 'Rename card' })).toBeTruthy();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('.hq-dialog-layer')).toBe(layer);
    expect(layer.getAttribute('data-hq-presence')).toBe('exit');
    expect(layer.getAttribute('aria-hidden')).toBe('true');
    expect(layer.hasAttribute('inert')).toBe(true);
    // Focus goes back as soon as the dialog closes, not after the animation.
    expect(document.activeElement).toBe(opener);

    await settle();
    expect(document.querySelector('.hq-dialog-layer')).toBeNull();
  });

  it('can be reopened while it is leaving', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    const original = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
    await user.clear(original);
    await user.type(original, 'Cancelled edit');
    await user.keyboard('{Escape}');
    expect(document.querySelector('.hq-dialog-layer')?.getAttribute('data-hq-presence')).toBe('exit');
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    expect(document.querySelector('.hq-dialog-layer')?.getAttribute('data-hq-presence')).toBe('enter');
    await settle();
    const reopened = screen.getByRole<HTMLInputElement>('textbox', { name: 'Name' });
    expect(reopened).not.toBe(original);
    expect(reopened.value).toBe('Original');
  });

  it('returns focus when Escape removes the entire viewer and its focused child', () => {
    function Gallery() {
      const [open, setOpen] = useState(false);
      return <>
        <button onClick={() => setOpen(true)}>View flow</button>
        {open && <Dialog title="Review" open onClose={() => setOpen(false)}>
          <button>Next screen</button>
        </Dialog>}
      </>;
    }
    render(<Gallery />);
    const trigger = screen.getByRole('button', { name: 'View flow' });
    trigger.focus();
    fireEvent.click(trigger);
    const step = screen.getByRole('button', { name: 'Next screen' });
    expect(document.activeElement).toBe(step);
    fireEvent.keyDown(step, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('restores focus to the opener of each opening while a previous exit is pending', async () => {
    const user = userEvent.setup();
    function TwoOpeners() {
      const [open, setOpen] = useState(false);
      return <>
        <Button onClick={() => setOpen(true)}>Rename from A</Button>
        <Button onClick={() => setOpen(true)}>Rename from B</Button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Rename"><input autoFocus aria-label="Name" /></Dialog>
      </>;
    }
    render(<TwoOpeners />);
    const a = screen.getByRole('button', { name: 'Rename from A' });
    const b = screen.getByRole('button', { name: 'Rename from B' });
    await user.click(a);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(a);
    expect(engine.pending()).toBeGreaterThan(0);
    await user.click(b);
    await user.keyboard('{Escape}');
    expect(document.activeElement).toBe(b);
    await settle();
    expect(document.activeElement).toBe(b);
  });

  it('skips the exit under reduced motion', async () => {
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    await user.keyboard('{Escape}');
    expect(document.querySelector('.hq-dialog-layer')).toBeNull();
  });

  it('unmounts at once when nothing animates (no CSS loaded)', async () => {
    engine.restore();
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Rename' }));
    await user.keyboard('{Escape}');
    expect(document.querySelector('.hq-dialog-layer')).toBeNull();
    engine = installExitAnimations();
  });
});

describe('Menu presence', () => {
  it('stays mounted, hidden and still fencing native views while it leaves, then unmounts and releases them', async () => {
    const user = userEvent.setup();
    render(<Menu trigger="Actions" items={[{ id: 'a', label: 'Archive', onSelect: vi.fn() }]} />);
    const trigger = screen.getByRole('button', { name: 'Actions' });
    await user.click(trigger);
    const list = screen.getByRole('menu');
    expect(list.getAttribute('data-hq-overlay')).toBe('open');
    expect(list.getAttribute('data-hq-motion')).toBe('popover');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).toBeNull();
    const leaving = document.querySelector<HTMLElement>('.hq-menu-list')!;
    expect(leaving).toBe(list);
    expect(leaving.getAttribute('data-hq-presence')).toBe('exit');
    expect(leaving.getAttribute('data-hq-overlay')).toBe('open');
    expect(leaving.hasAttribute('inert')).toBe(true);
    expect(document.activeElement).toBe(trigger);
    await settle();
    expect(document.querySelector('.hq-menu-list')).toBeNull();
  });

  it('selecting an item closes the menu and still calls onSelect once', async () => {
    const user = userEvent.setup();
    const archive = vi.fn();
    render(<Menu trigger="Actions" items={[{ id: 'a', label: 'Archive', onSelect: archive }]} />);
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Archive' }));
    expect(archive).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).toBeNull();
    await settle();
    expect(document.querySelector('.hq-menu-list')).toBeNull();
  });
});

describe('Popover', () => {
  it('keeps an exiting popover until its exit finishes after an entrance cancellation', async () => {
    const user = userEvent.setup();
    render(<Popover label="Choices" trigger={<Button>Choices</Button>}><Button>Option</Button></Popover>);
    await user.click(screen.getByRole('button', { name: 'Choices' }));
    const panel = screen.getByRole('dialog', { name: 'Choices' });
    await user.keyboard('{Escape}');
    expect(engine.pending()).toBeGreaterThan(0);
    const cancelledEntrance = Object.assign(new Event('animationcancel', { bubbles: true }), { animationName: 'hq-popover-in' });
    fireEvent(panel, cancelledEntrance);
    expect(panel.isConnected).toBe(true);
    await settle();
    expect(panel.isConnected).toBe(false);
  });

  it('allows focus in an owned popover and traps focus away from a background popover', async () => {
    const user = userEvent.setup();
    function TwoPopovers() {
      const [open, setOpen] = useState(false);
      return <>
        <Popover defaultOpen label="Background" trigger={<Button>Background trigger</Button>}><Button>Background action</Button></Popover>
        <Button onClick={() => setOpen(true)}>Open dialog</Button>
        <Dialog open={open} onClose={() => setOpen(false)} title="Modal">
          <Popover label="Owned" trigger={<Button>Owned trigger</Button>}><Button>Owned action</Button></Popover>
        </Dialog>
      </>;
    }
    render(<TwoPopovers />);
    const background = screen.getByRole('button', { name: 'Background action' });
    // Use the keyboard to leave the background popover open for the focus check.
    screen.getByRole('button', { name: 'Open dialog' }).focus();
    await user.keyboard('{Enter}');
    const trigger = screen.getByRole('button', { name: 'Owned trigger' });
    act(() => background.focus());
    expect(document.activeElement).toBe(trigger);
    await user.keyboard('{Enter}');
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Owned action' }));
    expect(background.isConnected).toBe(true);
    act(() => background.focus());
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps the parent open when a portaled child receives a pointer press and click', async () => {
    const user = userEvent.setup();
    const action = vi.fn();
    render(<Popover label="Parent" trigger={<Button>Parent trigger</Button>}>
      <Popover label="Child" trigger={<Button>Child trigger</Button>}><Button onClick={action}>Child action</Button></Popover>
    </Popover>);
    await user.click(screen.getByRole('button', { name: 'Parent trigger' }));
    await user.click(screen.getByRole('button', { name: 'Child trigger' }));
    await user.click(screen.getByRole('button', { name: 'Child action' }));
    expect(action).toHaveBeenCalledOnce();
    expect(screen.getByRole('dialog', { name: 'Parent' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Child' })).toBeTruthy();
  });


  function Harness({ onOpenChange }: { onOpenChange?: (open: boolean) => void }) {
    return <>
      <button type="button">Before</button>
      <Popover label="Filters" trigger={<Button>Filters</Button>} onOpenChange={onOpenChange}>
        {({ close }) => <div>
          <label>Status <input aria-label="Status" /></label>
          <Button onClick={close}>Done</Button>
        </div>}
      </Popover>
      <button type="button">After</button>
    </>;
  }

  it('opens from its trigger with the right semantics and moves focus inside', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Filters' });
    expect(trigger.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    await user.click(trigger);
    const popover = screen.getByRole('dialog', { name: 'Filters' });
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(trigger.getAttribute('aria-controls')).toBe(popover.id);
    expect(popover.getAttribute('data-hq-overlay')).toBe('open');
    expect(popover.parentElement).toBe(document.body);
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Status' }));
  });

  it('closes with Escape and returns focus to the trigger, keeping the layer until its exit ends', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<Harness onOpenChange={onOpenChange} />);
    const trigger = screen.getByRole('button', { name: 'Filters' });
    await user.click(trigger);
    const popover = screen.getByRole('dialog');
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenLastCalledWith(false);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.body.contains(popover)).toBe(true);
    expect(popover.getAttribute('data-hq-presence')).toBe('exit');
    expect(popover.getAttribute('data-hq-overlay')).toBe('open');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    await settle();
    expect(document.body.contains(popover)).toBe(false);
  });

  it('closes on an outside press without taking focus from what was pressed', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'After' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'After' }));
  });

  it('stays open for presses inside it and toggles shut from its own trigger', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Filters' });
    await user.click(trigger);
    await user.click(screen.getByRole('textbox', { name: 'Status' }));
    expect(screen.getByRole('dialog')).toBeTruthy();
    await user.click(trigger);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes from a control inside it through the render prop and returns focus', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Filters' });
    await user.click(trigger);
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('closes and returns focus to the trigger when Tab would leave either end', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole('button', { name: 'Filters' });
    await user.click(trigger);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Done' }));
    await user.tab();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await user.click(trigger);
    await user.tab({ shift: true });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it('supports controlled open state', async () => {
    const user = userEvent.setup();
    function Controlled() {
      const [open, setOpen] = useState(true);
      return <>
        <Popover label="Details" open={open} onOpenChange={setOpen} trigger={<Button>Details</Button>}><p>Body</p></Popover>
        <button type="button" onClick={() => setOpen(false)}>Close from outside</button>
      </>;
    }
    render(<Controlled />);
    expect(screen.getByRole('dialog', { name: 'Details' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Close from outside' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Details' }));
    expect(screen.getByRole('dialog', { name: 'Details' })).toBeTruthy();
  });

  it('Escape inside a popover in a dialog closes only the popover, and the dialog does not pull focus back', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="Card">
      <Popover label="More" trigger={<Button>More</Button>}><Button>Inside</Button></Popover>
    </Dialog>);
    const trigger = screen.getByRole('button', { name: 'More' });
    await user.click(trigger);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Inside' }));
    await user.keyboard('{Escape}');
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole('dialog', { name: 'More' })).toBeNull();
    expect(document.activeElement).toBe(trigger);
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('skips the exit under reduced motion', async () => {
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Filters' }));
    await user.keyboard('{Escape}');
    expect(document.querySelector('.hq-popover')).toBeNull();
  });
});

describe('Tooltip', () => {

  it('opens after hover intent, describes its trigger while open, and closes when the pointer leaves', () => {
    vi.useFakeTimers();
    render(<Tooltip content="Archive card"><Button>Archive</Button></Tooltip>);
    const trigger = screen.getByRole('button', { name: 'Archive' });
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => { vi.advanceTimersByTime(399); });
    expect(screen.queryByRole('tooltip')).toBeNull();
    act(() => { vi.advanceTimersByTime(1); });
    const tip = screen.getByRole('tooltip');
    expect(tip.textContent).toBe('Archive card');
    expect(trigger.getAttribute('aria-describedby')).toBe(tip.id);
    expect(tip.parentElement).toBe(document.body);
    expect(tip.getAttribute('data-hq-overlay')).toBe('tooltip');
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(trigger.hasAttribute('aria-describedby')).toBe(false);
  });

  it('opens at once on keyboard focus and dismisses with Escape without closing a dialog around it', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Dialog open onClose={onClose} title="Card"><Tooltip content="Rename"><Button>Edit</Button></Tooltip></Dialog>);
    const edit = screen.getByRole('button', { name: 'Edit' });
    expect(document.activeElement).toBe(edit);
    // The dialog moved focus here on open; focus-visible heuristics are an engine detail, so move away and back with the keyboard.
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(edit);
    expect(screen.getByRole('tooltip').textContent).toBe('Rename');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('stays open while the pointer is over the tooltip (hoverable), then closes', () => {
    vi.useFakeTimers();
    render(<Tooltip content="Details"><Button>Info</Button></Tooltip>);
    const trigger = screen.getByRole('button', { name: 'Info' });
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(400); });
    const tip = screen.getByRole('tooltip');
    fireEvent.pointerLeave(trigger, { pointerType: 'mouse' });
    fireEvent.pointerEnter(tip, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.getByRole('tooltip')).toBe(tip);
    fireEvent.pointerLeave(tip, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(100); });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('dismisses on press and ignores touch hover', () => {
    vi.useFakeTimers();
    render(<Tooltip content="Save"><Button>Save</Button></Tooltip>);
    const trigger = screen.getByRole('button', { name: 'Save' });
    fireEvent.pointerEnter(trigger, { pointerType: 'touch' });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.pointerEnter(trigger, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.getByRole('tooltip')).toBeTruthy();
    fireEvent.pointerDown(trigger, { pointerType: 'mouse' });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('opens the next tooltip without delay right after another closed, and only one is open at a time', () => {
    vi.useFakeTimers();
    render(<><Tooltip content="First tip"><Button>One</Button></Tooltip><Tooltip content="Second tip"><Button>Two</Button></Tooltip></>);
    const one = screen.getByRole('button', { name: 'One' });
    const two = screen.getByRole('button', { name: 'Two' });
    fireEvent.pointerEnter(one, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(400); });
    expect(screen.getByRole('tooltip').textContent).toBe('First tip');
    fireEvent.pointerLeave(one, { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(100); });
    fireEvent.pointerEnter(two, { pointerType: 'mouse' });
    // No hover delay: the second tooltip opens in the same task.
    expect(screen.getAllByRole('tooltip', { hidden: true }).some((tip) => tip.textContent === 'Second tip' && !tip.hasAttribute('aria-hidden'))).toBe(true);
  });

  it('stays mounted and hidden while it leaves, then unmounts; reduced motion skips that', async () => {
    const user = userEvent.setup();
    render(<Tooltip content="Archive card"><Button>Archive</Button></Tooltip>);
    const trigger = screen.getByRole('button', { name: 'Archive' });
    await user.tab();
    await user.tab({ shift: true });
    await user.tab();
    expect(document.activeElement).toBe(trigger);
    const tip = screen.getByRole('tooltip');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(document.body.contains(tip)).toBe(true);
    expect(tip.getAttribute('data-hq-presence')).toBe('exit');
    await settle();
    expect(document.body.contains(tip)).toBe(false);

    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    await user.tab({ shift: true });
    await user.tab();
    const again = screen.getByRole('tooltip');
    await user.keyboard('{Escape}');
    expect(document.body.contains(again)).toBe(false);
  });

  it('does not open when disabled', () => {
    vi.useFakeTimers();
    render(<Tooltip content="Nope" disabled><Button>Nothing</Button></Tooltip>);
    fireEvent.pointerEnter(screen.getByRole('button', { name: 'Nothing' }), { pointerType: 'mouse' });
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.queryByRole('tooltip')).toBeNull();
  });
});

describe('Sheet', () => {
  function Harness({ side }: { side?: 'start' | 'end' }) {
    const [open, setOpen] = useState(false);
    return <>
      <Button onClick={() => setOpen(true)}>Details</Button>
      <Sheet open={open} onClose={() => setOpen(false)} side={side} title="Card details" description="Edit this card."
        actions={<Button variant="primary" onClick={() => setOpen(false)}>Save</Button>}>
        <input aria-label="Title" />
      </Sheet>
    </>;
  }

  it('is a modal dialog that traps Tab, closes with Escape and returns focus to the opener', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const opener = screen.getByRole('button', { name: 'Details' });
    await user.click(opener);
    const sheet = screen.getByRole('dialog', { name: 'Card details' });
    expect(sheet.getAttribute('aria-modal')).toBe('true');
    expect(sheet.getAttribute('aria-describedby')).toBeTruthy();
    expect(sheet.className).toContain('hq-sheet--end');
    expect(document.querySelector('.hq-sheet-layer')?.getAttribute('data-hq-overlay')).toBe('open');
    const close = screen.getByRole('button', { name: 'Close' });
    expect(document.activeElement).toBe(close);
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Title' }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save' }));
    await user.tab();
    expect(document.activeElement).toBe(close);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Save' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(opener);
  });

  it('stays mounted, inert and still fencing native views until its exit ends', async () => {
    const user = userEvent.setup();
    render(<Harness side="start" />);
    await user.click(screen.getByRole('button', { name: 'Details' }));
    const layer = document.querySelector<HTMLElement>('.hq-sheet-layer')!;
    expect(layer.getAttribute('data-hq-motion')).toBe('sheet-start');
    await user.click(document.querySelector('.hq-sheet-scrim')!);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('.hq-sheet-layer')).toBe(layer);
    expect(layer.getAttribute('data-hq-presence')).toBe('exit');
    expect(layer.hasAttribute('inert')).toBe(true);
    expect(layer.getAttribute('data-hq-overlay')).toBe('open');
    await settle();
    expect(document.querySelector('.hq-sheet-layer')).toBeNull();
  });

  it('keeps the scrim inert when dismissOnScrim is off, and skips the exit under reduced motion', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = render(<Sheet open onClose={onClose} title="Pinned" dismissOnScrim={false} hideClose><Button>Keep</Button></Sheet>);
    await user.click(document.querySelector('.hq-sheet-scrim')!);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull();
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    rerender(<Sheet open={false} onClose={onClose} title="Pinned" dismissOnScrim={false} hideClose><Button>Keep</Button></Sheet>);
    expect(document.querySelector('.hq-sheet-layer')).toBeNull();
  });
});

it('runs callback-ref cleanups and legacy detach callbacks on replacement and unmount', () => {
  const cleanedA = vi.fn(), cleanedB = vi.fn();
  const a: RefCallback<HTMLButtonElement> = (node) => node ? cleanedA : undefined;
  const b: RefCallback<HTMLButtonElement> = (node) => node ? cleanedB : undefined;
  const legacy = vi.fn((_node: HTMLButtonElement | null) => {});
  const object = createRef<HTMLButtonElement>();
  const { rerender, unmount } = render(<button ref={mergeRefs(a, legacy, object)}>Reference</button>);
  const button = screen.getByRole('button', { name: 'Reference' });
  expect(legacy.mock.calls).toEqual([[button]]);
  expect(object.current).toBe(button);
  rerender(<button ref={mergeRefs(b, legacy, object)}>Reference</button>);
  expect(cleanedA).toHaveBeenCalledOnce();
  expect(legacy.mock.calls).toEqual([[button], [null], [button]]);
  unmount();
  expect(cleanedB).toHaveBeenCalledOnce();
  expect(legacy.mock.calls.at(-1)).toEqual([null]);
  expect(object.current).toBeNull();
});


describe('overlay interaction regressions', () => {
  it('lets a tooltip consume Escape before closing its popover', async () => {
    const user = userEvent.setup();
    render(<Popover label="Actions" trigger={<Button>Actions</Button>}>
      <Tooltip content="Rename this card"><Button>Rename</Button></Tooltip>
    </Popover>);
    await user.tab();
    await user.keyboard('{Enter}');
    const rename = screen.getByRole('button', { name: 'Rename' });
    expect(document.activeElement).toBe(rename);
    vi.spyOn(rename, 'matches').mockReturnValue(true);
    fireEvent.focus(rename);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Actions' })).toBeTruthy();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Actions' })).toBeNull();
  });

  it('cancels delayed opens and hides an already visible tooltip when disabled', () => {
    vi.useFakeTimers();
    vi.setSystemTime(Date.now() + 5000);
    const tree = (disabled: boolean) => <Tooltip content="Hint" disabled={disabled}><Button aria-describedby="existing">Control</Button></Tooltip>;
    const { rerender } = render(tree(false));
    const button = screen.getByRole('button', { name: 'Control' });
    fireEvent.pointerEnter(button, { pointerType: 'mouse' });
    rerender(tree(true));
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBe('existing');
    rerender(tree(false));
    fireEvent.pointerLeave(button, { pointerType: 'mouse' });
    fireEvent.pointerEnter(button, { pointerType: 'mouse' });
    act(() => vi.advanceTimersByTime(1000));
    const tip = screen.getByRole('tooltip');
    expect(button.getAttribute('aria-describedby')).toBe(`existing ${tip.id}`);
    rerender(tree(true));
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(button.getAttribute('aria-describedby')).toBe('existing');
  });
});
