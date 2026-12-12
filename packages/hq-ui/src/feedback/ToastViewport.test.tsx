import { readFileSync } from 'node:fs';
import { URL } from 'node:url';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { createToastStore, type ToastInput } from './toast-store';
import { ToastStoreProvider, ToastViewport } from './ToastViewport';

let dispose: (() => void) | undefined;
afterEach(() => {
  dispose?.();
  dispose = undefined;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

function renderToasts(...inputs: ToastInput[]) {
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
  act(() => root.render(<ToastStoreProvider store={store}><ToastViewport /></ToastStoreProvider>));
  return { host, workspace, store };
}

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
