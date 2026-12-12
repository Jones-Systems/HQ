import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { createToastStore, TOAST_ACTION_MIN_MS, type ToastInput } from './toast-store';
import { ToastStoreProvider, ToastViewport, type ToastViewportProps } from './ToastViewport';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function renderToasts(...inputs: ToastInput[]) {
  return renderViewport({}, ...inputs);
}

function renderViewport(props: ToastViewportProps, ...inputs: ToastInput[]) {
  const store = createToastStore();
  for (const input of inputs) store.show(input);
  const host = document.createElement('div');
  const workspace = document.createElement('button');
  const style = document.createElement('style');
  style.textContent = readFileSync(new URL('./feedback.css', import.meta.url), 'utf8');
  document.head.append(style);
  document.body.append(workspace, host);
  const root = createRoot(host);
  dispose = () => {
    act(() => root.unmount());
    host.remove();
    workspace.remove();
    style.remove();
  };
  act(() => root.render(<ToastStoreProvider store={store}><ToastViewport {...props} /></ToastStoreProvider>));
  return { host, workspace, store };
}

function activeTitles(host: HTMLElement) {
  return [...host.querySelectorAll('.hq-toast-slot:not([aria-hidden="true"]) [role="group"]')]
    .map((group) => group.getAttribute('aria-label'));
}

it('shows the latest calendar Undo, announces the full burst and discloses each earlier action inline', () => {
  const undo = vi.fn();
  const dismissed = vi.fn();
  const titles = ['Captured', 'Scheduled', 'Moved', 'Resized'];
  const { host, store } = renderViewport({ compactConfirmations: true }, ...titles.map((title): ToastInput => ({
    id: title, title, tone: 'success', meta: 'Planning change only · no run started',
    action: { label: 'Undo', onAction: () => undo(title) }, onDismiss: dismissed,
  })));
  expect(activeTitles(host)).toEqual(['Resized']);
  expect(host.querySelector('.hq-meta')?.textContent).toBe('Planning change only · no run started');
  expect(host.querySelector('[role="status"]')?.textContent).toBe(titles.join('. '));
  const more = host.querySelector<HTMLButtonElement>('.hq-toast-more')!;
  expect(more.textContent).toBe('3 more notifications');
  expect(more.getAttribute('aria-expanded')).toBe('false');
  expect(more.getAttribute('aria-controls')).toBe(host.querySelector('ol')!.id);
  expect(getComputedStyle(more).pointerEvents).toBe('auto');
  expect(getComputedStyle(host.querySelector('.hq-toast--success')!).pointerEvents).toBe('none');
  act(() => { more.focus(); more.click(); });
  expect(more.getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement).toBe(more);
  expect(activeTitles(host)).toEqual(titles);
  expect(host.querySelector('[role="dialog"], [aria-modal="true"], dialog[open], [data-hq-overlay="open"]')).toBeNull();
  expect(dismissed).not.toHaveBeenCalled();
  const scheduled = host.querySelector<HTMLButtonElement>('[data-toast-id="Scheduled"] button')!;
  act(() => scheduled.click());
  act(() => scheduled.click());
  expect(undo).toHaveBeenCalledExactlyOnceWith('Scheduled');
  expect(dismissed).toHaveBeenCalledExactlyOnceWith('action');
  expect(store.getSnapshot().map((record) => record.title)).toEqual(['Captured', 'Moved', 'Resized']);
  act(() => { more.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(more.getAttribute('aria-expanded')).toBe('false');
  expect(more.textContent).toBe('2 more notifications');
  expect(activeTitles(host)).toEqual(['Resized']);
  expect(host.querySelector('[role="status"]')?.textContent).toBe(titles.join('. '));
});

it('gives a reissued canvas placement precedence over a link and passive updates without changing store order', () => {
  vi.useFakeTimers();
  const undo = vi.fn();
  const dismissed = vi.fn();
  const { host, workspace, store } = renderViewport({ compactConfirmations: true },
    { id: 'place', title: 'Placed first', tone: 'success', action: { label: 'Undo', onAction: undo } },
    { id: 'link', title: 'Linked', tone: 'success', action: { label: 'Undo', onAction: undo } },
  );
  expect(activeTitles(host)).toEqual(['Linked']);
  act(() => {
    store.show({ id: 'place', title: 'Placed second', tone: 'success', action: { label: 'Undo', onAction: undo }, onDismiss: dismissed });
    store.show({ title: 'Synced', tone: 'success' });
  });
  expect(store.getSnapshot().map((record) => record.title)).toEqual(['Placed second', 'Linked', 'Synced']);
  expect(activeTitles(host)).toEqual(['Placed second']);
  workspace.focus();
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8' })); });
  expect(document.activeElement).toBe(host.querySelector('[data-toast-id="place"] button'));
  act(() => { vi.advanceTimersByTime(TOAST_ACTION_MIN_MS); });
  expect(store.getSnapshot()).toHaveLength(3);
  act(() => { document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(dismissed).toHaveBeenCalledExactlyOnceWith('user');
  expect(undo).not.toHaveBeenCalled();
  expect(document.activeElement).toBe(workspace);
  expect(activeTitles(host)).toEqual(['Linked']);
  act(() => { vi.advanceTimersByTime(TOAST_ACTION_MIN_MS - 1); });
  expect(host.querySelector('.hq-toast-more')).toBeNull();
  expect(store.getSnapshot().map((record) => record.id)).toEqual(['link']);
  act(() => { vi.advanceTimersByTime(1); });
  expect(store.getSnapshot()).toHaveLength(0);
});

it('keeps priority notices and their recovery controls outside the compact confirmation count', () => {
  const check = vi.fn();
  const { host, store } = renderViewport({ compactConfirmations: true },
    { title: 'Could not save', tone: 'danger' },
    { title: 'Result unknown', tone: 'unknown', action: { label: 'Check', onAction: check, dismiss: false } },
    { title: 'Conflict', tone: 'warning' },
    { title: 'Added', tone: 'success' },
    { title: 'Moved', tone: 'success' },
    { title: 'Saving', tone: 'loading', dismissible: false },
  );
  expect(activeTitles(host)).toEqual(['Could not save', 'Result unknown', 'Conflict', 'Moved', 'Saving']);
  expect(host.querySelector('.hq-toast-more')?.textContent).toBe('1 more notification');
  expect(host.querySelector('[role="alert"]')?.textContent).toBe('Could not save. Result unknown');
  const button = host.querySelector<HTMLButtonElement>('.hq-toast--unknown button')!;
  act(() => button.click());
  expect(check).toHaveBeenCalledOnce();
  expect(store.getSnapshot().some((record) => record.tone === 'unknown')).toBe(true);
  act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8' })); });
  expect(document.activeElement).toBe(host.querySelector('.hq-toast--success button'));
});

it('pauses the entire burst on the disclosure and resumes if that focused control disappears', () => {
  vi.useFakeTimers();
  const { host, store } = renderViewport({ compactConfirmations: true },
    { id: 'first', title: 'Added', tone: 'success', duration: 1000 },
    { title: 'Moved', tone: 'success', duration: 1000 },
  );
  const more = host.querySelector<HTMLButtonElement>('.hq-toast-more')!;
  act(() => { more.focus(); more.click(); });
  act(() => { vi.advanceTimersByTime(1000); });
  expect(store.getSnapshot()).toHaveLength(2);
  act(() => store.dismiss('first'));
  expect(host.querySelector('.hq-toast-more')).toBeNull();
  act(() => { vi.advanceTimersByTime(1000); });
  expect(store.getSnapshot()).toHaveLength(0);
});

it('lets gestures through confirmations while keeping Undo, dismiss, folded notifications and errors interactive', () => {
  const undo = vi.fn();
  const { host, store } = renderToasts(
    { title: 'Earlier' },
    { title: 'Could not save', tone: 'danger' },
    { title: 'Saved', tone: 'success' },
    { title: 'Scheduled', tone: 'success', meta: 'Planning change only', action: { label: 'Undo', onAction: undo } },
  );
  const confirmations = host.querySelectorAll('.hq-toast--success');
  expect(confirmations).toHaveLength(2);
  for (const card of confirmations) {
    expect(getComputedStyle(card.parentElement!).pointerEvents).toBe('none');
    expect(getComputedStyle(card).pointerEvents).toBe('none');
  }
  const controls = confirmations[1]!.querySelectorAll('button');
  expect(controls).toHaveLength(2);
  for (const control of [...controls, host.querySelector('.hq-toast-more')!, host.querySelector('.hq-toast--danger')!]) {
    expect(getComputedStyle(control).pointerEvents).toBe('auto');
  }
  expect(host.querySelector('[role="alert"]')?.textContent).toBe('Could not save');
  act(() => controls[0]!.click());
  expect(undo).toHaveBeenCalledOnce();
  act(() => confirmations[0]!.querySelector('button')!.click());
  expect(store.getSnapshot().map((record) => record.title)).toEqual(['Earlier', 'Could not save']);
});

it('pauses over a pass-through card, keeps the focus pause and resumes in empty stack space', () => {
  vi.useFakeTimers();
  const { host, workspace, store } = renderToasts({ title: 'Saved', tone: 'success', duration: 1000 });
  vi.spyOn(host.querySelector('.hq-toast-viewport')!, 'getBoundingClientRect').mockReturnValue(new DOMRect(400, 504, 344, 40));
  vi.spyOn(host.querySelector('.hq-toast-slot')!, 'getBoundingClientRect').mockReturnValue(new DOMRect(600, 504, 144, 40));
  const move = (clientX: number) => workspace.dispatchEvent(new PointerEvent('pointermove', {
    bubbles: true, pointerType: 'mouse', clientX, clientY: 520,
  }));
  const toggleFocus = () => act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8' })); });
  const elapse = (ms: number) => act(() => { vi.advanceTimersByTime(ms); });
  workspace.focus();
  move(630);
  elapse(1100);
  expect(store.getSnapshot()).toHaveLength(1);
  toggleFocus();
  expect(document.activeElement).toBe(host.querySelector('button'));
  move(500);
  elapse(1100);
  expect(store.getSnapshot()).toHaveLength(1);
  toggleFocus();
  expect(document.activeElement).toBe(workspace);
  elapse(1000);
  expect(store.getSnapshot()).toHaveLength(0);
});

it('releases hover when the card under a stationary pointer leaves the active stack', () => {
  vi.useFakeTimers();
  const { host, workspace, store } = renderToasts(
    { id: 'moved', title: 'Moved', tone: 'success' },
    { title: 'Saved', tone: 'success', duration: 1000 },
  );
  const slots = host.querySelectorAll('.hq-toast-slot');
  vi.spyOn(host.querySelector('.hq-toast-viewport')!, 'getBoundingClientRect').mockReturnValue(new DOMRect(400, 460, 344, 84));
  vi.spyOn(slots[0]!, 'getBoundingClientRect').mockReturnValue(new DOMRect(600, 460, 144, 40));
  vi.spyOn(slots[1]!, 'getBoundingClientRect').mockReturnValue(new DOMRect(600, 504, 144, 40));
  workspace.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse', clientX: 630, clientY: 480 }));
  act(() => { vi.advanceTimersByTime(1100); });
  expect(store.getSnapshot()).toHaveLength(2);
  act(() => store.dismiss('moved'));
  act(() => { vi.advanceTimersByTime(1000); });
  expect(store.getSnapshot()).toHaveLength(0);
});
