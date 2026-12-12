// @vitest-environment happy-dom
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { createToastApi, createToastStore } from '@hq/ui';
import type { DomainId } from '@hq/contracts';
import { staysAcrossDomains, trackToastScope, useToastScope } from './toast-scope';

afterEach(cleanup);

const titles = (store: ReturnType<typeof createToastStore>) => store.getSnapshot().map(record => record.title);
function setup() {
  const store = createToastStore();
  const api = createToastApi(store);
  const unsubscribe = store.subscribe(() => undefined);
  return { store, api, unsubscribe };
}

describe('toast scope', () => {
  it('clears the toasts the previous domain raised, whatever their tone, once another domain shows', () => {
    const { store, api, unsubscribe } = setup();
    const tracker = trackToastScope('work', store);
    api.success('Card moved');
    api.info('Filter saved');
    api.warning('Planner is slow');
    api.error('Could not save the card');
    expect(tracker.leave('social')).toBe(4);
    expect(titles(store)).toEqual([]);
    tracker.stop(); unsubscribe();
  });

  it('keeps what the user may still need: unconfirmed results, work in progress, actions and the shell’s own toasts', () => {
    const { store, api, unsubscribe } = setup();
    const tracker = trackToastScope('work', store);
    api.unknown('Unclear whether the export finished', { action: undefined as never });
    api.loading('Indexing');
    api.error('Could not save', { action: { label: 'Retry', onAction: () => undefined } });
    api.show({ id: 'hq-appearance', title: 'Appearance: Dark' });
    api.show({ id: 'hq-onboarding-hidden', tone: 'info', title: 'Getting started hidden' });
    api.success('Card moved');
    tracker.leave('social');
    expect(titles(store)).toEqual(['Unclear whether the export finished', 'Indexing', 'Could not save', 'Appearance: Dark', 'Getting started hidden']);
    tracker.stop(); unsubscribe();
  });

  it('leaves alone the toasts of the domain it is moving to, those raised in Settings, and ones it never saw', () => {
    const { store, api } = setup();
    api.success('Already there before tracking');
    const unsubscribe = store.subscribe(() => undefined);
    const tracker = trackToastScope('work', store);
    tracker.setScope('settings');
    api.success('Update downloaded');
    tracker.setScope('social');
    api.success('Post scheduled');
    tracker.leave('social');
    expect(titles(store)).toEqual(['Already there before tracking', 'Update downloaded', 'Post scheduled']);
    tracker.stop(); unsubscribe();
  });

  it('re-tags a toast that a domain updates in place, so the later domain owns it', () => {
    const { store, api, unsubscribe } = setup();
    const tracker = trackToastScope('work', store);
    api.show({ id: 'sync', tone: 'info', title: 'Syncing' });
    tracker.setScope('social');
    api.show({ id: 'sync', tone: 'info', title: 'Synced' });
    tracker.leave('social');
    expect(titles(store)).toEqual(['Synced']);
    tracker.leave('wiki');
    expect(titles(store)).toEqual([]);
    tracker.stop(); unsubscribe();
  });

  it('says which records stay', () => {
    expect(staysAcrossDomains({ id: 'x', tone: 'success' })).toBe(false);
    expect(staysAcrossDomains({ id: 'x', tone: 'danger' })).toBe(false);
    expect(staysAcrossDomains({ id: 'x', tone: 'unknown' })).toBe(true);
    expect(staysAcrossDomains({ id: 'hq-appearance', tone: 'neutral' })).toBe(true);
  });
});

describe('useToastScope', () => {
  function Probe({ domain, settingsOpen, store }: { readonly domain: DomainId; readonly settingsOpen: boolean; readonly store: ReturnType<typeof createToastStore> }) {
    useToastScope(domain, settingsOpen, store);
    return null;
  }

  it('clears the old domain’s toast on a domain switch, but not when only Settings opens and closes', () => {
    const { store, api, unsubscribe } = setup();
    const view = render(<Probe domain="work" settingsOpen={false} store={store} />);
    act(() => { api.success('Card moved'); });
    view.rerender(<Probe domain="work" settingsOpen store={store} />);
    act(() => { api.success('Update downloaded'); });
    view.rerender(<Probe domain="work" settingsOpen={false} store={store} />);
    expect(titles(store)).toEqual(['Card moved', 'Update downloaded']);
    view.rerender(<Probe domain="social" settingsOpen={false} store={store} />);
    expect(titles(store)).toEqual(['Update downloaded']);
    view.unmount(); unsubscribe();
  });

  it('gives a toast raised while the new domain mounts to the new domain', () => {
    const { store, api, unsubscribe } = setup();
    const view = render(<Probe domain="work" settingsOpen={false} store={store} />);
    act(() => { api.success('Card moved'); });
    view.rerender(<Probe domain="social" settingsOpen={false} store={store} />);
    act(() => { api.success('Channels loaded'); });
    view.rerender(<Probe domain="social" settingsOpen={false} store={store} />);
    expect(titles(store)).toEqual(['Channels loaded']);
    view.unmount(); unsubscribe();
  });
});
