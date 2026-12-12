interface CancellableEvent {
  readonly defaultPrevented?: boolean;
  preventDefault(): void;
}

interface QuitWindow {
  close(): void;
  on(event: 'close', listener: (event: CancellableEvent) => void): unknown;
  once(event: 'closed', listener: () => void): unknown;
  webContents: { on(event: 'will-prevent-unload', listener: () => void): unknown };
}

interface QuitOptions {
  progress?(stage: 'barrier-started' | 'domains-settled' | 'barrier-complete'): void;
  window(): QuitWindow | undefined;
  closePreviews(): Promise<void>;
  closeDesign(): Promise<void>;
  closeWiki(): Promise<void>;
  disposeUpdates(): Promise<void>;
  disconnect(): void;
  release(): Promise<void>;
  finish(failed: boolean): void;
}

// A native close can be cancelled without a renderer veto. Expire only the
// quit request. A timeout says nothing about the outcome of a draft write.
const CLOSE_WAIT_MS = 5_000;

export function createQuitGuard(options: QuitOptions) {
  let pending: { window: QuitWindow; timer: ReturnType<typeof setTimeout> } | undefined;
  let phase: 'open' | 'draining' | 'done' = 'open';
  let previewClose: Promise<void> | undefined;

  function cancel(window: QuitWindow) {
    if (pending?.window !== window) return;
    clearTimeout(pending.timer);
    pending = undefined;
  }

  async function drain() {
    // The packaged bootstrap also listens for will-quit. Keep its lease until
    // every domain has drained, then let the final app.quit() pass through.
    options.progress?.('barrier-started');
    const results = await Promise.allSettled([
      previewClose ?? options.closePreviews(), options.closeDesign(), options.closeWiki(),
    ]);
    options.progress?.('domains-settled');
    try { await options.disposeUpdates(); } catch { /* Update cleanup is best effort. */ }
    try { options.disconnect(); } finally { await options.release(); }
    options.progress?.('barrier-complete');
    return results.some(result => result.status === 'rejected');
  }

  function finish(failed: boolean) {
    phase = 'done';
    options.finish(failed);
  }

  function shutdown() {
    phase = 'draining';
    void drain().then(finish, () => finish(true));
  }

  return {
    get shuttingDown() { return phase !== 'open'; },
    beforeQuit(event: CancellableEvent) {
      if (phase === 'done' || event.defaultPrevented) return;
      event.preventDefault();
      if (phase === 'draining' || pending) return;
      const window = options.window();
      if (!window) return shutdown();
      const attempt = { window, timer: setTimeout(() => cancel(window), CLOSE_WAIT_MS) };
      pending = attempt;
      // Leave Electron's before-quit dispatch before asking the real window
      // to close. Its renderer can still veto and use the normal storage IPC.
      setImmediate(() => {
        if (pending !== attempt) return;
        if (options.window() !== window) return cancel(window);
        try { window.close(); } catch { cancel(window); }
      });
    },
    watch(window: QuitWindow, clearWindow: () => void) {
      previewClose = undefined;
      // preventDefault on this Electron event would override the renderer veto.
      window.webContents.on('will-prevent-unload', () => cancel(window));
      window.on('close', event => {
        const attempt = pending;
        if (attempt?.window !== window) return;
        queueMicrotask(() => {
          if (pending === attempt && event.defaultPrevented) cancel(window);
        });
      });
      window.once('closed', () => {
        const quitting = pending?.window === window;
        cancel(window);
        if (options.window() !== window) return;
        clearWindow();
        if (quitting) return shutdown();
        // Closing the last window on macOS leaves the app available for
        // activation. A subsequent Quit must still join this preview cleanup.
        previewClose = options.closePreviews();
        void previewClose.catch(() => {});
      });
    },
  };
}
