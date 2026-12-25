import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ToastStoreProvider, createToastStore, type ToastStore } from '@hq/ui';
import { ProjectSources } from './ProjectSources';
const FAST = { interval: 5 };
afterEach(() => { cleanup(); Reflect.deleteProperty(window, 'hqServices'); });
it('enrolls gallery only on explicit submit and clears its private address afterward', async () => {
  const call = vi.fn(async (_route: string, _params: unknown) => ({ ok: true, value: [] }));
  Object.defineProperty(window, 'hqServices', { configurable: true, value: { sources: { call } } });
  render(<ProjectSources />);
  await waitFor(() => expect(call).toHaveBeenCalledWith('status', {}), FAST);
  fireEvent.click(screen.getByRole('button', { name: 'Enroll a gallery…' }));
  fireEvent.change(screen.getByLabelText('Gallery base URL'), { target: { value: 'https://example.com/gallery/' } });
  expect(call).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole('button', { name: 'Enroll gallery' }));
  await waitFor(() => expect(call).toHaveBeenCalledWith('enrollGallery', { baseUrl: 'https://example.com/gallery/', label: 'Gallery' }), FAST);
  await waitFor(() => expect((screen.getByLabelText('Gallery base URL') as HTMLInputElement).value).toBe(''), FAST);
  expect(call.mock.calls.some(([route]) => String(route).includes('send'))).toBe(false);
});

const sourcesOk = (call: (route: string, params: unknown) => unknown) => ({ call: vi.fn(async (route: string, params: unknown) => call(route, params)) });
const jonesStatus = (state: string) => ({ ok: true, value: { state, profiles: [], destinations: [], descriptor: { kind: 'jones-code', label: 'Jones Code', provenance: 'jones', modes: [], qualification: { level: 'unqualified', reason: 'Not qualified.' } } } });
function mount(services: Record<string, unknown>) {
  Object.defineProperty(window, 'hqServices', { configurable: true, value: services });
  const store: ToastStore = createToastStore();
  render(<ToastStoreProvider store={store}><ProjectSources /></ToastStoreProvider>);
  return store;
}

it('stacks every form label above its control, associated by id (X16)', async () => {
  mount({ sources: sourcesOk(() => ({ ok: true, value: [] })), jonesCode: { call: vi.fn(async () => jonesStatus('not-configured')) } });
  fireEvent.click(await screen.findByRole('button', { name: 'Enroll a gallery…' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save a connection…' }));
  for (const name of ['Gallery label', 'Gallery base URL', 'Environment label', 'Jones server URL']) {
    const control = screen.getByLabelText(name);
    const field = control.closest('.settings-field')!;
    const label = field.querySelector('label')!;
    expect(label.textContent).toBe(name);
    expect(label.getAttribute('for')).toBe(control.id);
    expect(label.nextElementSibling).toBe(control);
    expect(field.parentElement?.classList.contains('settings-form')).toBe(true);
  }
});

it('moves focus into a disclosure when it opens and back to its button on Escape', async () => {
  mount({ sources: sourcesOk(() => ({ ok: true, value: [] })) });
  const trigger = await screen.findByRole('button', { name: 'Enroll a gallery…' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  fireEvent.click(trigger);
  expect(trigger.getAttribute('aria-expanded')).toBe('true');
  const label = screen.getByLabelText('Gallery label');
  expect(document.activeElement).toBe(label);
  fireEvent.keyDown(label, { key: 'Escape' });
  expect(trigger.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(trigger);
});

it('enrolls a gallery once per activation, confirms with a toast and flashes nothing it did not change', async () => {
  let release!: (value: unknown) => void;
  let enrolled = false;
  const call = vi.fn((route: string) => route === 'enrollGallery' ? new Promise(resolve => { release = resolve; }) : Promise.resolve({ ok: true, value: enrolled ? [gallery('ready')] : [] }));
  const store = mount({ sources: { call } });
  fireEvent.click(await screen.findByRole('button', { name: 'Enroll a gallery…' }));
  fireEvent.change(screen.getByLabelText('Gallery base URL'), { target: { value: 'https://example.com/gallery/' } });
  const submit = screen.getByRole('button', { name: 'Enroll gallery' });
  fireEvent.click(submit); fireEvent.click(submit);
  await waitFor(() => expect(submit.getAttribute('aria-busy')).toBe('true'), FAST);
  expect(call.mock.calls.filter(([route]) => route === 'enrollGallery')).toHaveLength(1);
  const local = screen.getByRole('button', { name: 'Choose local projects folder…' });
  expect(local.getAttribute('aria-disabled')).toBe('true');
  expect(document.getElementById(local.getAttribute('aria-describedby')!)?.textContent).toBe('Another action is in progress.');
  // A successful enrollment includes the saved source in the returned list.
  await act(async () => { enrolled = true; release({ ok: true, value: [gallery('ready')] }); });
  await waitFor(() => expect(store.getSnapshot()).toEqual([expect.objectContaining({ tone: 'success', title: 'Gallery enrolled' })]), FAST);
});

it('keeps a refused gallery in the form with its address, and says nothing was changed', async () => {
  const store = mount({ sources: sourcesOk(route => route === 'enrollGallery' ? { ok: false, kind: 'invalid' } : { ok: true, value: [] }) });
  fireEvent.click(await screen.findByRole('button', { name: 'Enroll a gallery…' }));
  const url = screen.getByLabelText('Gallery base URL') as HTMLInputElement;
  fireEvent.change(url, { target: { value: 'http://example.com/gallery/' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enroll gallery' }));
  await waitFor(() => expect(url.getAttribute('aria-invalid')).toBe('true'), FAST);
  // The form and its row carry the failure; a toast would only repeat it.
  expect(store.getSnapshot()).toEqual([]);
  expect(screen.getAllByText(/nothing was changed/i).length).toBeGreaterThan(0);
  expect(url.value).toBe('http://example.com/gallery/');
});

it('states why Jones actions are unavailable until a connection is saved and authorized', async () => {
  mount({ sources: sourcesOk(() => ({ ok: true, value: [] })), jonesCode: { call: vi.fn(async () => jonesStatus('not-configured')) } });
  await screen.findByText('Not set up');
  const reasonOf = (button: HTMLElement) => document.getElementById(button.getAttribute('aria-describedby')!)?.textContent;
  for (const [name, reason] of [['Authorize in browser…', 'Save a Jones connection first.'], ['Read Jones projects', 'Save a Jones connection first.'], ['Enroll Jones projects', 'Save a Jones connection first.']] as const) {
    const button = screen.getByRole('button', { name });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    button.focus();
    expect(document.activeElement).toBe(button);
    expect(reasonOf(button)).toBe(reason);
  }
  fireEvent.click(screen.getByRole('button', { name: 'Read Jones projects' }));
  expect(screen.queryByLabelText('Request destination project')).toBeNull();
});

it('keeps both sections and states why when native enrollment and Jones are missing', async () => {
  mount({});
  expect(screen.getByRole('heading', { name: 'Project sources' })).toBeTruthy();
  expect(screen.getByRole('heading', { name: 'Jones change requests' })).toBeTruthy();
  for (const name of ['Choose local projects folder…', 'Enroll a gallery…']) {
    const button = screen.getByRole('button', { name });
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toBe("Native source enrollment isn't available in this window.");
  }
  const authorize = screen.getByRole('button', { name: 'Authorize in browser…' });
  expect(document.getElementById(authorize.getAttribute('aria-describedby')!)?.textContent).toBe("Native Jones connection isn't available in this window.");
});

const gallery = (state: string) => ({
  sourceId: 'gallery-1', kind: 'gallery', label: 'Studio', hostId: 'host', rootId: 'root',
  state, generation: 1, lastSuccessAt: '2026-10-01T12:00:00Z',
});

it.each(['unavailable', 'lost'])('rechecks local selection once after removal (%s reply) without repeating the action', async outcome => {
  const local = { ...gallery('ready'), sourceId: 'local-catalog', kind: 'local', label: 'Local' };
  let selected = true;
  const sources = sourcesOk(route => {
    if (route === 'remove') {
      selected = false;
      if (outcome === 'lost') throw Error('response lost');
      return { ok: false, kind: 'unavailable' };
    }
    return { ok: true, value: selected ? [local] : [] };
  });
  const observe = vi.fn(() => selected);
  window.addEventListener('hq-sources-changed', observe);
  try {
    mount({ sources });
    fireEvent.click(await screen.findByRole('button', { name: 'Remove enrollment for Local' }));
    expect(observe).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole('button', { name: 'Remove enrollment' }));
    await waitFor(() => expect(observe).toHaveBeenCalledTimes(1), FAST);
    expect(observe).toHaveReturnedWith(false);
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Refresh Local' })).toBeNull(), FAST);
    expect(sources.call.mock.calls.filter(([route]) => route === 'remove')).toEqual([['remove', { sourceId: local.sourceId }]]);
  } finally { window.removeEventListener('hq-sources-changed', observe); }
});

it('does not announce a new enrollment when the picker returns a refreshed copy of the existing folder', async () => {
  let generation = 1;
  const store = mount({ sources: sourcesOk(route => {
    if (route === 'chooseLocal') generation++;
    return { ok: true, value: [{ ...gallery('ready'), sourceId: 'local-catalog', kind: 'local', label: 'Local', generation }] };
  }) });
  await screen.findByRole('button', { name: 'Refresh Local' });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Choose local projects folder…' })); });
  expect(generation).toBe(2);
  expect(store.getSnapshot()).toEqual([]);
});

it('reports a saved gallery whose catalog could not be read without claiming success', async () => {
  let enrolled = false;
  const store = mount({ sources: sourcesOk(route => {
    if (route === 'enrollGallery') enrolled = true;
    return { ok: true, value: enrolled ? [{ ...gallery('unavailable'), lastSuccessAt: null }] : [] };
  }) });
  fireEvent.click(await screen.findByRole('button', { name: 'Enroll a gallery…' }));
  fireEvent.change(screen.getByLabelText('Gallery base URL'), { target: { value: 'https://example.test/gallery/' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enroll gallery' }));
  expect(await screen.findByText('Studio saved · Unavailable')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Refresh Studio' })).toBeTruthy();
  expect(store.getSnapshot()).toEqual([]);
});

it('keeps a failed refresh on its own source even when the bridge returned a successful status list', async () => {
  let state = 'ready';
  const sources = sourcesOk(route => {
    if (route === 'refresh') state = 'stale';
    return { ok: true, value: [gallery(state)] };
  });
  const store = mount({ sources });
  const refresh = await screen.findByRole('button', { name: 'Refresh Studio' });
  fireEvent.click(refresh);
  expect(await screen.findByText("Couldn't refresh Studio")).toBeTruthy();
  expect(screen.getByText('Stale')).toBeTruthy();
  expect(screen.getByText(/Showing the previous catalog/)).toBeTruthy();
  expect(store.getSnapshot()).toEqual([]);
  expect(sources.call.mock.calls.filter(([route]) => route === 'refresh')).toEqual([['refresh', { sourceId: 'gallery-1' }]]);
});

it('keeps the catalog usable when Jones fails and retries only the failed read', async () => {
  const sources = sourcesOk(() => ({ ok: true, value: [gallery('ready')] }));
  const call = vi.fn().mockRejectedValueOnce(new Error('private details')).mockResolvedValue(jonesStatus('needs-authorization'));
  mount({ sources, jonesCode: { call } });
  await screen.findByText("Couldn't read the Jones connection");
  expect(screen.getByRole('button', { name: 'Refresh Studio' }).hasAttribute('aria-disabled')).toBe(false);
  const authorize = screen.getByRole('button', { name: 'Authorize in browser…' });
  fireEvent.click(authorize);
  expect(call).toHaveBeenCalledOnce();
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await screen.findByText('Needs authorization');
  await waitFor(() => expect(authorize.hasAttribute('aria-disabled')).toBe(false), FAST);
  expect(call.mock.calls).toEqual([['jonesCode.status', {}], ['jonesCode.status', {}]]);
  expect(sources.call).toHaveBeenCalledOnce();
  expect(screen.queryByText('private details')).toBeNull();
});

it('marks a retained catalog as historical, blocks removal and recovers without replaying a write', async () => {
  let failing = false;
  const sources = sourcesOk(() => failing ? { ok: false, kind: 'unavailable' } : { ok: true, value: [gallery('ready')] });
  mount({ sources });
  const remove = await screen.findByRole('button', { name: 'Remove enrollment for Studio' });
  failing = true;
  act(() => { window.dispatchEvent(new Event('hq-sources-changed')); });
  await screen.findByText('Last known');
  fireEvent.click(remove);
  expect(screen.queryByRole('button', { name: 'Remove enrollment' })).toBeNull();
  failing = false;
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  await waitFor(() => expect(remove.hasAttribute('aria-disabled')).toBe(false), FAST);
  expect(screen.queryByText('Last known')).toBeNull();
  expect(sources.call.mock.calls.map(([route]) => route)).toEqual(['status', 'status', 'status']);
});

it('enrolls the active environment, independent of an unsaved connection draft', async () => {
  const connected = jonesStatus('connected');
  const jonesCode = { call: vi.fn(async (_route: string) => ({ ...connected, value: {
    ...connected.value, profiles: [{ token: 'selected', active: true, label: 'Active studio' }],
  } })) };
  let enrolled = false;
  const sources = sourcesOk(route => {
    if (route === 'enrollJones') enrolled = true;
    return { ok: true, value: enrolled ? [{ ...gallery('ready'), sourceId: 'jones-1', kind: 'jones', label: 'Active studio' }] : [] };
  });
  mount({ sources, jonesCode });
  await screen.findByText('Connected');
  fireEvent.click(screen.getByRole('button', { name: 'Save a connection…' }));
  fireEvent.change(screen.getByLabelText('Environment label'), { target: { value: 'Unsaved' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enroll Jones projects' }));
  await waitFor(() => expect(sources.call).toHaveBeenCalledWith('enrollJones', { label: 'Active studio' }), FAST);
  expect(jonesCode.call.mock.calls.every(([route]) => route === 'jonesCode.status')).toBe(true);
});

it('says when a gallery was published apart from when HQ last checked it', async () => {
  const rows = [
    { ...gallery('ready'), publishedAt: '2026-08-01T09:00:00Z' },
    { ...gallery('stale'), sourceId: 'gallery-2', label: 'Undated' },
    { ...gallery('ready'), sourceId: 'jones-1', kind: 'jones', label: 'Team' },
  ];
  const jonesCode = { call: vi.fn(async () => jonesStatus('not-configured')) };
  mount({ sources: sourcesOk(() => ({ ok: true, value: structuredClone(rows) })), jonesCode });
  const at = (value: string) => new Date(value).toLocaleString();
  const checked = at('2026-10-01T12:00:00Z');
  await screen.findByText(`Catalog available in Design → Projects. Published ${at('2026-08-01T09:00:00Z')}. Last checked ${checked}.`);
  screen.getByText(`Refresh failed. Showing the previous catalog. Publish date unknown. Last checked ${checked}.`);
  screen.getByText(`Catalog available in Design → Projects. Last read ${checked}.`);
  rows[0]!.lastSuccessAt = '2026-10-02T12:00:00Z';
  act(() => { window.dispatchEvent(new Event('hq-sources-confirmed')); });
  await screen.findByText(new RegExp(`Last checked ${at('2026-10-02T12:00:00Z')}`));
  expect(jonesCode.call).toHaveBeenCalledTimes(1);
});
