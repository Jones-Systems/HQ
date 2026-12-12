// @vitest-environment happy-dom
import { createElement, Profiler, use, useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { DesignSectionProps, SectionStateHandle } from '../../contract.ts';
import type { RegisteredSection } from '../../src/registry.ts';
import { SectionOutlet, type SectionOutletProps, type SectionView } from '../../src/view/SectionOutlet.tsx';

const handle: SectionStateHandle = { read: () => undefined, write: () => true } as unknown as SectionStateHandle;

function section(view: () => Promise<SectionView>): RegisteredSection<SectionView> {
  return { schema: 'hq.design.section/v1', id: 'stub', title: 'Stub', nav: 'review', order: 0, commands: [], path: 'stub', view } as unknown as RegisteredSection<SectionView>;
}

type RouteProps = Partial<Pick<SectionOutletProps, 'context' | 'sub' | 'subExplicit' | 'navigateSub'>>;

function outlet(registered: RegisteredSection<SectionView>, route: RouteProps = {}) {
  return createElement(SectionOutlet, {
    section: registered, context: { id: 'alpha', name: 'Alpha' }, appearance: 'light', state: handle,
    sub: null, subExplicit: false, navigateSub: () => undefined,
    navigate: () => undefined, propose: () => undefined, onCommand: () => () => undefined, ...route,
  });
}

// Flush the lazy view's promise and React's Suspense retry together for immediately settled loaders.
function renderSettled(registered: RegisteredSection<SectionView>, route?: RouteProps) {
  return act(async () => render(outlet(registered, route)));
}

afterEach(cleanup);

describe('section outlet', () => {
  it('shows a busy skeleton with a status while the section loads', async () => {
    let resolve: (view: SectionView) => void = () => undefined;
    const pending = new Promise<SectionView>((done) => { resolve = done; });
    render(outlet(section(() => pending)));
    expect(screen.getByRole('status').textContent).toBe('Loading Stub…');
    expect(document.querySelector('.hqd-section-loading')?.getAttribute('aria-busy')).toBe('true');
    await act(async () => { resolve(() => createElement('p', null, 'Loaded')); await pending; });
    expect(await screen.findByText('Loaded')).toBeTruthy();
    expect(document.querySelector('.hqd-section-loading')).toBeNull();
  });

  it('keeps a failure inside the section and loads it again on Try again', async () => {
    let attempts = 0;
    const view = async (): Promise<SectionView> => {
      attempts += 1;
      if (attempts === 1) throw new Error('chunk failed');
      return (_props: DesignSectionProps) => createElement('p', null, 'Recovered');
    };
    const quiet = console.error;
    console.error = () => undefined;
    try {
      await renderSettled(section(view));
      expect(await screen.findByText('Stub could not be shown')).toBeTruthy();
      expect(screen.getByText(/nothing you saved was changed/u)).toBeTruthy();
      await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Try again' })); });
      expect(await screen.findByText('Recovered')).toBeTruthy();
      expect(attempts).toBe(2);
    } finally {
      console.error = quiet;
    }
  });

  it('skips the loading commit only after a successful visit in this project', async () => {
    const registered = section(async () => ({ context }: DesignSectionProps) => createElement('button', null, context.name));
    const commits: string[] = [];
    const visit = (id: string) => act(async () => render(createElement(Profiler, {
      id, onRender: () => commits.push(document.querySelector('.hqd-section-loading') ? 'loading'
        : document.querySelector('button')?.textContent ?? 'missing'),
    }, outlet(registered, { context: { id, name: id } }))));
    const first = await visit('alpha');
    expect(commits[0]).toBe('loading');
    expect(commits.at(-1)).toBe('alpha');
    first.unmount();
    commits.length = 0;
    const second = await visit('alpha');
    expect(commits[0]).toBe('alpha');
    expect(commits).not.toContain('loading');
    second.unmount();
    commits.length = 0;
    await visit('beta');
    expect(commits[0]).toBe('loading');
    expect(commits.at(-1)).toBe('beta');
    expect(commits).not.toContain('alpha');
  });

  it('withdraws the previous project during a delayed read and ignores a late completion after a second switch', async () => {
    let finish!: (value: string) => void;
    const pending = new Promise<string>(resolve => { finish = resolve; });
    let loads = 0;
    const visits: string[] = [];
    const pane: SectionView = ({ context }) => {
      const title = context.id === 'beta' ? use(pending) : context.name;
      useEffect(() => { visits.push(context.id); }, [context.id]);
      return createElement('button', null, title);
    };
    const registered = section(async () => { loads++; return pane; });
    const mounted = await renderSettled(registered);
    expect(await screen.findByRole('button', { name: 'Alpha' })).toBeTruthy();
    await act(async () => { mounted.rerender(outlet(registered, { context: { id: 'beta', name: 'Beta' } })); });
    expect(document.querySelector('button')).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Loading Stub…');
    await act(async () => { mounted.rerender(outlet(registered, { context: { id: 'gamma', name: 'Gamma' } })); });
    const current = await screen.findByRole('button', { name: 'Gamma' });
    current.focus();
    await act(async () => { finish('Beta'); await pending; });
    expect(document.activeElement).toBe(current);
    expect(screen.queryByText('Beta')).toBeNull();
    expect(visits).toEqual(['alpha', 'gamma']);
    expect(loads).toBe(1);
  });

  it('passes the view, whether the route named it, and navigateSub straight to the section', async () => {
    const seen: DesignSectionProps[] = [];
    const picked: (string | null)[] = [];
    const view: SectionView = (props: DesignSectionProps) => {
      seen.push(props);
      return createElement('button', { type: 'button', onClick: () => props.navigateSub('swipe') }, `sub:${props.sub ?? 'none'}`);
    };
    await renderSettled(section(async () => view), { sub: 'matrix', subExplicit: true, navigateSub: (next) => { picked.push(next); } });
    fireEvent.click(await screen.findByText('sub:matrix'));
    expect(picked).toEqual(['swipe']);
    const last = seen[seen.length - 1]!;
    expect(last.sub).toBe('matrix');
    expect(last.subExplicit).toBe(true);
    expect(last.state).toBe(handle);
    expect(last.sectionId).toBe('stub');
  });

  it('a changed view re-renders the section without reloading or remounting it', async () => {
    let loads = 0;
    const mounts = { count: 0 };
    const view: SectionView = (props: DesignSectionProps) => {
      useEffect(() => { mounts.count += 1; }, []);
      return createElement('p', null, `sub:${props.sub ?? 'none'}:${String(props.subExplicit)}`);
    };
    const registered = section(async () => { loads += 1; return view; });
    const mounted = await renderSettled(registered, { sub: 'strip' });
    expect(await screen.findByText('sub:strip:false')).toBeTruthy();
    mounted.rerender(outlet(registered, { sub: 'swipe', subExplicit: true }));
    expect(screen.getByText('sub:swipe:true')).toBeTruthy();
    mounted.rerender(outlet(registered, { sub: null }));
    expect(screen.getByText('sub:none:false')).toBeTruthy();
    expect(loads).toBe(1);
    expect(mounts.count).toBe(1);
  });

  it('a section that does not use views is unaffected by them', async () => {
    const view: SectionView = () => createElement('p', null, 'Plain section');
    await renderSettled(section(async () => view), { sub: 'strip', subExplicit: true });
    expect(await screen.findByText('Plain section')).toBeTruthy();
  });
});
