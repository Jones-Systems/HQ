import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import type { DesignStore } from './design-host';
import { createProductionDesignHost } from './design-host-production';
import { createQuitGuard } from './quit-guard';

afterEach(() => { vi.useRealTimers(); });

function event() {
  return { defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } };
}

class WindowDouble extends EventEmitter {
  webContents = new EventEmitter();
  close = vi.fn(() => {
    const request = event();
    this.emit('close', request);
    if (!request.defaultPrevented) this.emit('beforeunload');
  });
}

function desktop() {
  vi.useFakeTimers();
  let window: WindowDouble | undefined;
  const hooks = {
    progress: vi.fn(),
    window: () => window,
    closePreviews: vi.fn(async () => {}),
    closeDesign: vi.fn(async () => {}),
    closeWiki: vi.fn(async () => {}),
    disposeUpdates: vi.fn(async () => {}),
    disconnect: vi.fn(),
    release: vi.fn(async () => {}),
    finish: vi.fn(),
  };
  const guard = createQuitGuard(hooks);
  function open() {
    window = new WindowDouble();
    guard.watch(window, () => { window = undefined; });
    return window;
  }
  function quit() {
    const request = event();
    guard.beforeQuit(request);
    return request.defaultPrevented;
  }
  function expectOperational() {
    expect(guard.shuttingDown).toBe(false);
    expect(hooks.progress).not.toHaveBeenCalled();
    expect(hooks.window()).toBeDefined();
    for (const effect of [hooks.closePreviews, hooks.closeDesign, hooks.closeWiki, hooks.disposeUpdates,
      hooks.disconnect, hooks.release, hooks.finish]) expect(effect).not.toHaveBeenCalled();
  }
  return { hooks, guard, open, quit, expectOperational };
}

it('lets a vetoed renderer flush a slow draft, reconcile a conflict and retry through the same Design host', async () => {
  const { hooks, open, quit, expectOperational } = desktop();
  const window = open();
  const pending = Promise.withResolvers<void>();
  const key = 'design/requests/project/draft';
  const workspace = {
    getDocument: vi.fn().mockResolvedValue({ value: 'competing draft', revision: 2 }),
    putDocument: vi.fn().mockImplementationOnce(async () => {
      await pending.promise;
      throw Object.assign(Error(), { code: 'conflict' });
    }).mockResolvedValue({ value: 'reviewed draft', revision: 3 }),
    listDocuments: vi.fn(), putBlob: vi.fn(), getBlob: vi.fn(), hasBlob: vi.fn(), appendEvent: vi.fn(), readEvents: vi.fn(),
  };
  const store = {
    workspace, close: vi.fn(async () => {}),
    transactions: { workspace, status: { accepted: true, state: 'enabled' }, recover: vi.fn().mockResolvedValue({ ok: true }),
      commit: vi.fn(), repair: vi.fn(), diagnostics: vi.fn() },
    cache: { getDocument: vi.fn(), putDocument: vi.fn() },
    exportBundle: { status: { state: 'disabled' }, preview: vi.fn(), build: vi.fn() },
  } satisfies DesignStore;
  const pick = { pick: vi.fn(), cancelPending: vi.fn() };
  const design = createProductionDesignHost({ profileDir: () => '/synthetic', save: vi.fn(), pick, open: async () => store });
  hooks.closeDesign.mockImplementation(() => design.close());

  let save: ReturnType<typeof design.call> | undefined;
  const vetoes: ReturnType<typeof event>[] = [];
  const veto = () => {
    const prevented = event();
    vetoes.push(prevented);
    window.webContents.emit('will-prevent-unload', prevented);
    save ??= Promise.resolve().then(() => design.call('doc.put', { key, value: 'local draft', expectedRevision: 1 }));
  };
  window.on('beforeunload', veto);
  expect(quit()).toBe(true);
  expect(quit()).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(window.close).toHaveBeenCalledTimes(1);
  expect(workspace.putDocument).toHaveBeenCalledTimes(1);
  expect(quit()).toBe(true);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(window.close).toHaveBeenCalledTimes(2);
  expectOperational();
  pending.resolve();
  expect(await save).toEqual({ ok: false, kind: 'conflict' });
  expect(quit()).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expectOperational();
  expect(vetoes.map(veto => veto.defaultPrevented)).toEqual([false, false, false]);
  expect(pick.cancelPending).not.toHaveBeenCalled();
  expect(workspace.putDocument).toHaveBeenCalledTimes(1);
  expect(await design.call('doc.get', { key })).toMatchObject({ ok: true, value: { revision: 2 } });
  expect(await design.call('doc.put', { key, value: 'reviewed draft', expectedRevision: 2 })).toMatchObject({ ok: true });
  window.off('beforeunload', veto);
  await vi.advanceTimersByTimeAsync(10_000);
  expectOperational();
  expect(quit()).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expectOperational();
  window.emit('closed');
  await vi.advanceTimersByTimeAsync(0);
  expect(store.close).toHaveBeenCalledTimes(1);
  expect(pick.cancelPending).toHaveBeenCalledTimes(1);
  expect(hooks.finish).toHaveBeenCalledWith(false);
});

it('forgets a veto immediately so an ordinary close after saving does not quit the app', async () => {
  const { open, hooks, quit, guard, expectOperational } = desktop();
  const window = open();
  window.once('beforeunload', () => window.webContents.emit('will-prevent-unload', event()));
  quit();
  await vi.advanceTimersByTimeAsync(0);
  expectOperational();
  window.close();
  window.emit('closed');
  expect(guard.shuttingDown).toBe(false);
  expect(hooks.closePreviews).toHaveBeenCalledTimes(1);
  expect(hooks.closeDesign).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it('drops a native cancellation or silent timeout without poisoning the next quit', async () => {
  const { open, quit, hooks, expectOperational } = desktop();
  const window = open();
  window.once('close', request => request.preventDefault());
  quit();
  await vi.advanceTimersByTimeAsync(0);
  expectOperational();
  quit();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(window.close).toHaveBeenCalledTimes(2);
  expectOperational();
  expect(vi.getTimerCount()).toBe(0);
  quit();
  await vi.advanceTimersByTimeAsync(0);
  expect(window.close).toHaveBeenCalledTimes(3);
  window.emit('closed');
  await vi.advanceTimersByTimeAsync(0);
  expect(hooks.finish).toHaveBeenCalledWith(false);
});

it('keeps an ordinary window close separate from Quit and joins the last preview cleanup without a window', async () => {
  const { open, quit, hooks, guard } = desktop();
  const first = open();
  quit();
  await vi.advanceTimersByTimeAsync(10_000);
  first.emit('closed');
  expect(hooks.closePreviews).toHaveBeenCalledTimes(1);
  expect(hooks.closeDesign).not.toHaveBeenCalled();
  expect(guard.shuttingDown).toBe(false);
  const cleanup = Promise.withResolvers<void>();
  hooks.closePreviews.mockReturnValueOnce(cleanup.promise);
  open().emit('closed');
  expect(hooks.window()).toBeUndefined();
  expect(quit()).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  expect(hooks.closePreviews).toHaveBeenCalledTimes(2);
  expect(hooks.release).not.toHaveBeenCalled();
  cleanup.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(hooks.finish).toHaveBeenCalledWith(false);
});

it('drains once after closed and holds the lease through domain and update cleanup even on failure', async () => {
  const { open, quit, hooks, guard } = desktop();
  const window = open();
  const wiki = Promise.withResolvers<void>(), updates = Promise.withResolvers<void>(), lease = Promise.withResolvers<void>();
  hooks.closeDesign.mockRejectedValueOnce(Error('storage failed'));
  hooks.closeWiki.mockReturnValueOnce(wiki.promise);
  hooks.disposeUpdates.mockReturnValueOnce(updates.promise);
  hooks.release.mockReturnValueOnce(lease.promise);
  quit();
  await vi.advanceTimersByTimeAsync(0);
  window.emit('closed');
  expect(guard.shuttingDown).toBe(true);
  expect(quit()).toBe(true);
  await vi.advanceTimersByTimeAsync(0);
  for (const close of [hooks.closePreviews, hooks.closeDesign, hooks.closeWiki]) expect(close).toHaveBeenCalledTimes(1);
  expect(hooks.disposeUpdates).not.toHaveBeenCalled();
  expect(hooks.progress.mock.calls).toEqual([['barrier-started']]);
  wiki.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(hooks.disposeUpdates).toHaveBeenCalledTimes(1);
  expect(hooks.disconnect).not.toHaveBeenCalled();
  expect(hooks.release).not.toHaveBeenCalled();
  updates.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(hooks.disconnect).toHaveBeenCalledBefore(hooks.release);
  expect(hooks.finish).not.toHaveBeenCalled();
  expect(hooks.progress.mock.calls).toEqual([['barrier-started'], ['domains-settled']]);
  lease.resolve();
  await vi.advanceTimersByTimeAsync(0);
  expect(hooks.progress.mock.calls).toEqual([['barrier-started'], ['domains-settled'], ['barrier-complete']]);
  expect(hooks.finish).toHaveBeenCalledExactlyOnceWith(true);
  expect(quit()).toBe(false);
  expect(vi.getTimerCount()).toBe(0);
});
