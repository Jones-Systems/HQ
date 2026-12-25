import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastStoreProvider, createToastStore, type ToastStore } from '@hq/ui';
import type { UpdateCandidate, UpdatePreferences, UpdateResult, UpdateStatus, UpdatesPort } from '@hq/contracts/updates';
import { Updates } from './Updates';

afterEach(cleanup);

const candidate: UpdateCandidate = {
  candidateId: 'a'.repeat(64), version: '1.1.0', sourceSha: 'b'.repeat(40),
  size: 100_000_000, publishedAt: '2026-10-22T12:00:00Z',
};

function status(patch: Partial<UpdateStatus> = {}): UpdateStatus {
  return {
    schemaVersion: 1, phase: 'idle', supported: true,
    installed: { version: '1.0.0', sourceSha: 'c'.repeat(40), channel: 'preview' },
    preferences: { automaticChecks: false, backgroundDownload: false },
    lastCheckedAt: null, nextCheckAt: null, candidate: null, progress: null, error: null, recovery: null,
    ...patch,
  };
}

const success = (value: UpdateStatus): UpdateResult => ({ ok: true, status: value });

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => { resolve = done; });
  return { promise, resolve };
}

function bridge(initial = status()) {
  let current = initial;
  const listeners = new Set<(value: UpdateStatus) => void>();
  const unsubscribe = vi.fn();
  const port = {
    status: vi.fn(async () => current),
    subscribe: vi.fn((listener: (value: UpdateStatus) => void) => {
      listeners.add(listener);
      return () => { listeners.delete(listener); unsubscribe(); };
    }),
    check: vi.fn(async () => success(current)),
    download: vi.fn(async (_candidateId: string) => success(current)),
    cancelDownload: vi.fn(async () => success({ ...current, phase: 'available', progress: null })),
    setPreferences: vi.fn(async (preferences: UpdatePreferences) => {
      current = { ...current, preferences };
      return success(current);
    }),
    schedule: vi.fn(async (_candidateId: string) => success({ ...current, phase: 'scheduled' })),
    cancelScheduled: vi.fn(async () => success({ ...current, phase: 'ready' })),
    shellReady: vi.fn(async () => {}),
  } satisfies UpdatesPort;
  return {
    port, unsubscribe,
    emit(value: UpdateStatus) { current = value; for (const listener of listeners) listener(value); },
  };
}

it('shows installed identity and an unchecked empty state, and checks only on request', async () => {
  const fixture = bridge();
  fixture.port.check.mockResolvedValue(success(status({ phase: 'available', candidate, lastCheckedAt: '2026-10-22T13:00:00Z' })));
  render(<Updates port={fixture.port} />);
  await screen.findByText('Version 1.0.0');
  expect(screen.getByText('c'.repeat(40))).toBeTruthy();
  expect(screen.getByText('Preview')).toBeTruthy();
  expect(screen.getByText('Not checked yet')).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Ready to check' })).toBeTruthy();
  expect(fixture.port.check).not.toHaveBeenCalled();
  expect(fixture.port.download).not.toHaveBeenCalled();
  expect(fixture.port.schedule).not.toHaveBeenCalled();
  expect(fixture.port.shellReady).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
  await screen.findByRole('heading', { name: 'HQ 1.1.0' });
  expect(fixture.port.check).toHaveBeenCalledOnce();
  expect(screen.getByText('Oct 22, 2026, 9:00 AM EDT')).toBeTruthy();
});

it('keeps a newer subscription status when the initial read resolves late and unsubscribes', async () => {
  const fixture = bridge();
  const firstRead = deferred<UpdateStatus>();
  fixture.port.status.mockReturnValue(firstRead.promise);
  const view = render(<Updates port={fixture.port} />);
  expect(screen.getByText('Loading update status…')).toBeTruthy();
  act(() => fixture.emit(status({ phase: 'ready', candidate })));
  await screen.findByRole('button', { name: 'Install on next launch' });
  await act(async () => { firstRead.resolve(status()); });
  expect(screen.getByRole('heading', { name: 'HQ 1.1.0' })).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Ready to check' })).toBeNull();
  view.unmount();
  expect(fixture.unsubscribe).toHaveBeenCalledOnce();
});

it('downloads the displayed candidate and allows cancellation while its request is pending', async () => {
  const fixture = bridge(status({ phase: 'available', candidate }));
  const download = deferred<UpdateResult>();
  fixture.port.download.mockReturnValue(download.promise);
  // The host acknowledges cancellation only after the active download has settled.
  fixture.port.cancelDownload.mockImplementation(async () => {
    await download.promise;
    return success(status({ phase: 'available', candidate }));
  });
  render(<Updates port={fixture.port} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Download update' }));
  expect(fixture.port.download).toHaveBeenCalledWith(candidate.candidateId);
  act(() => fixture.emit(status({ phase: 'downloading', candidate, progress: { received: 40_000_000, total: 100_000_000 } })));
  const progress = screen.getByRole('progressbar', { name: 'Update download' }) as HTMLProgressElement;
  expect(progress.value).toBe(40);
  expect(progress.getAttribute('aria-valuetext')).toBe('40% · 40 MB of 100 MB');
  const cancel = screen.getByRole('button', { name: 'Cancel download' }) as HTMLButtonElement;
  expect(cancel.getAttribute('aria-disabled')).toBeNull();
  fireEvent.click(cancel);
  await waitFor(() => expect(fixture.port.cancelDownload).toHaveBeenCalledOnce());
  // The running action shows its own busy state and ignores a second activation.
  const cancelling = screen.getByRole('button', { name: 'Cancelling…' }) as HTMLButtonElement;
  expect(cancelling.getAttribute('aria-busy')).toBe('true');
  fireEvent.click(cancelling);
  expect(fixture.port.cancelDownload).toHaveBeenCalledOnce();
  expect(fixture.port.download).toHaveBeenCalledOnce();
  await act(async () => { download.resolve({ ok: false, code: 'cancelled', status: status({ phase: 'available', candidate }) }); });
  expect((await screen.findByRole('button', { name: 'Download update' })).getAttribute('aria-disabled')).toBeNull();
  expect(screen.queryByRole('progressbar')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
  expect(fixture.port.schedule).not.toHaveBeenCalled();
});

it('keeps verification distinct from install readiness and supports cancellation', async () => {
  const fixture = bridge(status({ phase: 'verifying', candidate, progress: { received: candidate.size, total: candidate.size } }));
  render(<Updates port={fixture.port} />);
  const progress = await screen.findByRole('progressbar', { name: 'Update verification' });
  expect(progress.hasAttribute('value')).toBe(false);
  expect(screen.queryByRole('button', { name: 'Install on next launch' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel download' }));
  await waitFor(() => expect(fixture.port.cancelDownload).toHaveBeenCalledOnce());
  await screen.findByRole('button', { name: 'Download update' });
});

it('schedules the exact verified candidate for next launch and can cancel that acceptance', async () => {
  const fixture = bridge(status({ phase: 'ready', candidate }));
  render(<Updates port={fixture.port} />);
  const install = await screen.findByRole('button', { name: 'Install on next launch' });
  expect(screen.getByText(/may prompt for Keychain access again/)).toBeTruthy();
  expect(screen.getByText(/leave HQ open and remote work running/)).toBeTruthy();
  fireEvent.click(install);
  fireEvent.click(install);
  const cancel = await screen.findByRole('button', { name: 'Cancel scheduled installation' });
  expect(fixture.port.schedule).toHaveBeenCalledExactlyOnceWith(candidate.candidateId);
  expect(screen.getByRole('heading', { name: 'Installation scheduled' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /restart|quit/i })).toBeNull();
  fireEvent.click(cancel);
  await screen.findByRole('button', { name: 'Install on next launch' });
  expect(fixture.port.cancelScheduled).toHaveBeenCalledOnce();
  expect(fixture.port.shellReady).not.toHaveBeenCalled();
});

it('requires another explicit choice after stale candidate consent is rejected', async () => {
  const fixture = bridge(status({ phase: 'ready', candidate }));
  const request = deferred<UpdateResult>();
  const replacement = { ...candidate, candidateId: 'd'.repeat(64), sourceSha: 'e'.repeat(40), version: '1.2.0' };
  const replacementStatus = status({ phase: 'ready', candidate: replacement });
  fixture.port.schedule.mockReturnValueOnce(request.promise);
  render(<Updates port={fixture.port} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Install on next launch' }));
  act(() => fixture.emit(replacementStatus));
  await act(async () => { request.resolve({ ok: false, code: 'stale-candidate', status: replacementStatus }); });
  expect(screen.getByRole('alert').textContent).toContain('The update candidate changed');
  expect(screen.getByRole('heading', { name: 'HQ 1.2.0' })).toBeTruthy();
  expect(fixture.port.schedule).toHaveBeenCalledExactlyOnceWith(candidate.candidateId);
  fixture.port.schedule.mockResolvedValue(success({ ...replacementStatus, phase: 'scheduled' }));
  fireEvent.click(screen.getByRole('button', { name: 'Install on next launch' }));
  await screen.findByRole('heading', { name: 'Installation scheduled' });
  expect(fixture.port.schedule).toHaveBeenNthCalledWith(2, replacement.candidateId);
});

it('sends complete preferences and keeps the saved values when a change is rejected', async () => {
  const original = status({ preferences: { automaticChecks: false, backgroundDownload: true } });
  const fixture = bridge(original);
  const request = deferred<UpdateResult>();
  fixture.port.setPreferences.mockReturnValueOnce(request.promise);
  render(<Updates port={fixture.port} />);
  const automatic = await screen.findByRole('checkbox', { name: 'Check for updates automatically' }) as HTMLInputElement;
  fireEvent.click(automatic);
  expect(fixture.port.setPreferences).toHaveBeenCalledWith({ automaticChecks: true, backgroundDownload: true });
  expect(automatic.checked).toBe(false);
  // Waiting on its own save it is unavailable, never natively disabled, and says what it is waiting for.
  expect(automatic.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(automatic.getAttribute('aria-describedby')!.split(' ').at(-1)!)?.textContent).toBe('Saving…');
  await act(async () => { request.resolve({ ok: false, code: 'permission', status: original }); });
  expect(automatic.checked).toBe(false);
  expect(automatic.getAttribute('aria-disabled')).toBeNull();
  expect(screen.getByRole('alert').textContent).toContain('could not access its update files');
  fireEvent.click(screen.getByRole('checkbox', { name: 'Download updates in the background' }));
  await waitFor(() => expect(fixture.port.setPreferences).toHaveBeenNthCalledWith(2, { automaticChecks: false, backgroundDownload: false }));
  await waitFor(() => expect((screen.getByRole('checkbox', { name: 'Download updates in the background' }) as HTMLInputElement).checked).toBe(false));
  expect(fixture.port.schedule).not.toHaveBeenCalled();
});

it('shows host error and recovery state without offering installation from a hold', async () => {
  const fixture = bridge(status({ phase: 'held', candidate,
    error: { code: 'recovery-required', message: 'The candidate is still running; installation is held.' },
    recovery: { state: 'held-awaiting-health', message: 'The retained app is available. No automatic recovery is running.' },
  }));
  render(<Updates port={fixture.port} />);
  expect((await screen.findByRole('alert')).textContent).toContain('The candidate is still running');
  expect(screen.getByText('State: held-awaiting-health')).toBeTruthy();
  expect(screen.getByText('The retained app is available. No automatic recovery is running.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Install on next launch' })).toBeNull();
});

it('holds further actions after an unconfirmed result until status is refreshed', async () => {
  const fixture = bridge(status({ phase: 'ready', candidate }));
  fixture.port.schedule.mockImplementationOnce(async () => {
    fixture.emit(status({ phase: 'ready', candidate }));
    throw new Error('Synthetic transport detail must stay out of the UI');
  });
  render(<Updates port={fixture.port} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Install on next launch' }));
  expect((await screen.findByRole('alert')).textContent).toContain('HQ could not confirm the result');
  expect(screen.queryByText(/Synthetic transport detail/)).toBeNull();
  // Unavailable actions stay visible and focusable, say why, and ignore activation.
  const check = screen.getByRole('button', { name: 'Check for updates' });
  const install = screen.getByRole('button', { name: 'Install on next launch' });
  expect(check.getAttribute('aria-disabled')).toBe('true');
  expect(install.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(check.getAttribute('aria-describedby')!)?.textContent).toBe('Refresh the update status first.');
  fireEvent.click(check); fireEvent.click(install);
  expect(fixture.port.check).not.toHaveBeenCalled();
  expect(fixture.port.schedule).toHaveBeenCalledOnce();
  fixture.port.status.mockResolvedValueOnce(status({ phase: 'scheduled', candidate }));
  fireEvent.click(screen.getByRole('button', { name: 'Refresh update status' }));
  await screen.findByRole('button', { name: 'Cancel scheduled installation' });
  expect(fixture.port.schedule).toHaveBeenCalledOnce();
  expect(fixture.port.status).toHaveBeenCalledTimes(2);
  expect(fixture.port.subscribe).toHaveBeenCalledOnce();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('can refresh a failed initial status read without adding a second subscription', async () => {
  const fixture = bridge(status({ lastCheckedAt: '2026-10-22T13:00:00Z', installed: { version: 'legacy', sourceSha: null, channel: 'stable' } }));
  fixture.port.status.mockRejectedValueOnce(new Error('Unavailable'));
  render(<Updates port={fixture.port} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Refresh update status' }));
  await screen.findByRole('heading', { name: 'No update available' });
  expect(screen.getByText('Not recorded for this installation')).toBeTruthy();
  expect(screen.getByText('Stable')).toBeTruthy();
  expect(fixture.port.subscribe).toHaveBeenCalledOnce();
});

it('releases the old subscription and ignores old action results when the bridge changes', async () => {
  const oldBridge = bridge(status({ phase: 'ready', candidate }));
  const newBridge = bridge(status({ installed: { version: '2.0.0', sourceSha: null, channel: 'stable' } }));
  const request = deferred<UpdateResult>();
  oldBridge.port.schedule.mockReturnValue(request.promise);
  const view = render(<Updates port={oldBridge.port} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Install on next launch' }));
  view.rerender(<Updates port={newBridge.port} />);
  await screen.findByText('Version 2.0.0');
  await act(async () => { request.resolve(success(status({ phase: 'scheduled', candidate }))); });
  expect(oldBridge.unsubscribe).toHaveBeenCalledOnce();
  expect(screen.getByText('Version 2.0.0')).toBeTruthy();
  expect(screen.queryByRole('heading', { name: 'Installation scheduled' })).toBeNull();
  view.unmount();
  expect(newBridge.unsubscribe).toHaveBeenCalledOnce();
});

it('explains a missing native bridge without exposing update actions', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'hqUpdates');
  Reflect.deleteProperty(window, 'hqUpdates');
  try {
    render(<Updates />);
    expect(screen.getByRole('heading', { name: 'Updates unavailable' })).toBeTruthy();
    expect(screen.getByText(/Browser previews and development windows do not install updates/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
  } finally {
    cleanup();
    if (original) Object.defineProperty(window, 'hqUpdates', original);
  }
});

it('shows unsupported installed status while keeping update controls disabled', async () => {
  const fixture = bridge(status({ phase: 'unavailable', supported: false, error: { code: 'unavailable', message: 'Updates are unavailable in this development build.' } }));
  render(<Updates port={fixture.port} />);
  await screen.findByText('Version 1.0.0');
  expect(screen.getByRole('heading', { name: 'Updates unavailable' })).toBeTruthy();
  const check = screen.getByRole('button', { name: 'Check for updates' });
  expect(check.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(check.getAttribute('aria-describedby')!)?.textContent).toBe('Updates aren’t available for this installation.');
  fireEvent.click(check);
  expect(fixture.port.check).not.toHaveBeenCalled();
  // Never natively disabled: a locked box that is also ticked reads as "on and stuck", so it shows off, stays focusable and says why.
  const boxes = screen.getAllByRole('checkbox') as HTMLInputElement[];
  expect(boxes).toHaveLength(2);
  for (const box of boxes) {
    expect(box.disabled).toBe(false);
    expect(box.getAttribute('aria-disabled')).toBe('true');
    expect(box.checked).toBe(false);
    fireEvent.click(box);
    expect(box.checked).toBe(false);
  }
  expect(fixture.port.setPreferences).not.toHaveBeenCalled();
  // Updated deliberately (was: the long reason repeated under each setting, plus a hover tooltip): a category that is locked as
  // a whole says why once, in a notice at the top, and each row says only "Not available" in text you can read without hovering.
  expect(screen.getAllByText('Updates aren’t available for this installation.').some(element => element.closest('.hq-notice'))).toBe(true);
  expect(screen.getAllByText('Not available')).toHaveLength(2);
  // Neither row draws a reason of its own or a tooltip for the checkbox: both point at the line that is already on the row.
  expect(document.querySelector('.settings-reason-inline')).toBeNull();
  for (const box of boxes) expect(box.closest('.settings-guarded')?.querySelector('[role="tooltip"]')).toBeNull();
  for (const box of boxes) expect(document.getElementById(box.getAttribute('aria-describedby')!.split(' ').at(-1)!)?.textContent).toBe('Not available');
});

function renderWithToasts(port: UpdatesPort) {
  const store: ToastStore = createToastStore();
  render(<ToastStoreProvider store={store}><Updates port={port} /></ToastStoreProvider>);
  return store;
}

it('confirms a finished check with a toast that names the version', async () => {
  const fixture = bridge();
  fixture.port.check.mockResolvedValue(success(status({ phase: 'available', candidate })));
  const store = renderWithToasts(fixture.port);
  await screen.findByText('Version 1.0.0');
  fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
  await waitFor(() => expect(store.getSnapshot()).toEqual([expect.objectContaining({ tone: 'success', title: 'HQ 1.1.0 is available' })]));
});

it('does not say there is no update when the check finds the one already downloaded', async () => {
  const fixture = bridge(status({ phase: 'ready', candidate }));
  const store = renderWithToasts(fixture.port);
  await screen.findByText('Version 1.0.0');
  fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
  await waitFor(() => expect(store.getSnapshot()).toEqual([expect.objectContaining({ title: 'HQ 1.1.0 is ready to install' })]));
});

it('says a finished download is ready instead of saying it started', async () => {
  const fixture = bridge(status({ phase: 'available', candidate }));
  fixture.port.download.mockResolvedValue(success(status({ phase: 'ready', candidate })));
  const store = renderWithToasts(fixture.port);
  fireEvent.click(await screen.findByRole('button', { name: 'Download update' }));
  await waitFor(() => expect(store.getSnapshot()).toEqual([expect.objectContaining({ title: 'HQ 1.1.0 is ready to install' })]));
});

it('reports a failed check once, in the panel, with what happened and a Retry that repeats only the check', async () => {
  const fixture = bridge();
  fixture.port.check.mockResolvedValueOnce({ ok: false, code: 'network', status: status() });
  fixture.port.check.mockResolvedValueOnce(success(status({ lastCheckedAt: '2026-10-22T13:00:00Z' })));
  const store = renderWithToasts(fixture.port);
  await screen.findByText('Version 1.0.0');
  fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
  const notice = await screen.findByRole('alert');
  expect(notice.textContent).toContain('Update action failed');
  expect(notice.textContent).toContain('HQ could not reach the update service. Check your connection and try again.');
  // The notice is the one surface: no toast repeats it.
  expect(store.getSnapshot()).toEqual([]);
  fireEvent.click(within(notice).getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(fixture.port.check).toHaveBeenCalledTimes(2));
  expect(fixture.port.download).not.toHaveBeenCalled();
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
});

it('does not offer Retry for a failed download and never repeats it on its own', async () => {
  const fixture = bridge(status({ phase: 'available', candidate }));
  fixture.port.download.mockResolvedValue({ ok: false, code: 'space', status: status({ phase: 'available', candidate }) });
  const store = renderWithToasts(fixture.port);
  fireEvent.click(await screen.findByRole('button', { name: 'Download update' }));
  const notice = await screen.findByRole('alert');
  expect(notice.textContent).toContain('not enough free space');
  expect(within(notice).queryByRole('button', { name: 'Retry' })).toBeNull();
  expect(store.getSnapshot()).toEqual([]);
  expect(fixture.port.download).toHaveBeenCalledOnce();
});

it.each([
  ['integrity', 'available', 'The downloaded update did not pass validation. Download it again.'],
  ['unverified', 'ready', 'HQ could not check the update just now. Your download was kept. Try again.'],
] as const)('says whether to download again after a failed installation request (%s)', async (code, phase, message) => {
  const fixture = bridge(status({ phase: 'ready', candidate }));
  fixture.port.schedule.mockResolvedValue({ ok: false, code, status: status({ phase, candidate, error: { code, message } }) });
  render(<Updates port={fixture.port} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Install on next launch' }));
  const notice = (await screen.findByText('Update action failed')).closest('[role=alert]')!;
  expect(notice.textContent).toContain(message);
  expect(screen.getByRole('button', { name: phase === 'ready' ? 'Install on next launch' : 'Download update' })).toBeTruthy();
});

it('does not promise the installation again when the last start could not install the scheduled update', async () => {
  const message = 'The scheduled update could not be installed because its files are damaged. Cancel it, then download it again.';
  const fixture = bridge(status({ phase: 'scheduled', candidate, error: { code: 'integrity', message } }));
  render(<Updates port={fixture.port} />);
  expect(await screen.findByText(message)).toBeTruthy();
  expect(screen.queryByText(/will install the next time HQ starts/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Cancel scheduled installation' }));
  await waitFor(() => expect(fixture.port.cancelScheduled).toHaveBeenCalledOnce());
});

it('marks a lost result as unconfirmed in the panel with a status refresh instead of a retry', async () => {
  const fixture = bridge();
  fixture.port.check.mockRejectedValue(new Error('bridge closed'));
  const store = renderWithToasts(fixture.port);
  await screen.findByText('Version 1.0.0');
  fireEvent.click(screen.getByRole('button', { name: 'Check for updates' }));
  await screen.findByText('Update result not confirmed');
  expect(screen.getByText(/Nothing was retried/)).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Refresh update status' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Retry' })).toBeNull();
  expect(store.getSnapshot()).toEqual([]);
  expect(fixture.port.check).toHaveBeenCalledOnce();
});
