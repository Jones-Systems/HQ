export function createAppStopper(app, runtime, until) {
  let lastMainEvent = 'unobserved';
  let lastRendererEvent = 'unobserved';
  let tail = '';
  app.stderr.on('data', data => {
    // Markers can straddle chunks. Retain at most one marker's worth of carry per launch.
    const text = tail + data;
    tail = text.slice(-48);
    for (const [, event] of text.matchAll(/\nHQ-SHUTDOWN (armed|barrier-started|domains-settled|barrier-complete|will-quit|quit|renderer-created|renderer-gone|renderer-destroyed)\n/g)) {
      if (event.startsWith('renderer-')) lastRendererEvent = event;
      else lastMainEvent = event;
    }
  });

  return async function stop(cdp, report, row) {
    let browserClose;
    try {
      await cdp.send('Browser.close').catch(error => {
        if (error.message !== 'CDP connection closed') throw error;
        browserClose = 'connection-closed';
      });
      browserClose ??= 'acknowledged';
      await until(() => app.exitCode !== null || app.signalCode !== null, 'graceful Electron shutdown');
    } catch (error) {
      (report.shutdownFailures ??= {})[row] ??= {
        stage: browserClose ? 'exit-wait' : 'browser-close',
        browserClose: browserClose ?? (error.message === 'CDP timeout: Browser.close' ? 'timed-out' : 'rejected'),
        cdp: ['connecting', 'open', 'closing', 'closed'][cdp.readyState] ?? 'unobserved',
        lastMainEvent, lastRendererEvent,
        childExit: app.exitCode !== null ? 'code' : app.signalCode !== null ? 'signal' : 'unobserved',
      };
      throw error;
    }
    cdp.close(); await runtime.stop(app);
  };
}
