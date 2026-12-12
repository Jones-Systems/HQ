import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef, useRef, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MOTION_DURATIONS, MOTION_EASINGS, Splitter, Tabs } from '../src';
import { recordAnimate } from './support/animations';

// Happy-dom has no layout or animation engine: these tests give tabs a fake box model and record `element.animate`,
// which proves what is animated, how, and when it is not. Real pixels and frame timing need a browser.
const WIDTHS: Record<string, number> = { one: 80, two: 80, three: 160 };

function fakeTabLayout() {
  const proto = HTMLElement.prototype;
  const keys = ['offsetLeft', 'offsetTop', 'offsetWidth', 'offsetHeight'] as const;
  const saved = keys.map((key) => [key, Object.getOwnPropertyDescriptor(proto, key)] as const);
  const tabs = (element: HTMLElement) => [...(element.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]') ?? [])];
  const widthOf = (element: HTMLElement) => WIDTHS[element.textContent ?? ''] ?? 80;
  const get = {
    offsetWidth(this: HTMLElement) { return this.getAttribute('role') === 'tab' ? widthOf(this) : 400; },
    offsetHeight(this: HTMLElement) { return this.getAttribute('role') === 'tab' ? 30 : 31; },
    offsetTop(this: HTMLElement) { return 0; },
    offsetLeft(this: HTMLElement) {
      if (this.getAttribute('role') !== 'tab') return 0;
      return tabs(this).slice(0, tabs(this).indexOf(this)).reduce((sum, tab) => sum + widthOf(tab) + 4, 0);
    },
  };
  for (const key of keys) Object.defineProperty(proto, key, { configurable: true, get: get[key] });
  return () => { for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(proto, key, descriptor); else delete (proto as unknown as Record<string, unknown>)[key]; } };
}

const items = [
  { id: 'one', label: 'one', panel: <p>Panel one</p> },
  { id: 'two', label: 'two', panel: <p>Panel two</p> },
  { id: 'three', label: 'three', panel: <p>Panel three</p> },
];

afterEach(() => { cleanup(); document.documentElement.removeAttribute('data-hq-motion'); });

describe('Tabs selected indicator', () => {
  it('without layout the indicator stays dormant, the selected tab keeps its own fill, and roles are unchanged', () => {
    const { container } = render(<Tabs label="Sections" tabs={items} />);
    const list = screen.getByRole('tablist', { name: 'Sections' });
    expect(list.hasAttribute('data-hq-indicator')).toBe(false);
    const indicator = container.querySelector('.hq-tab-indicator')!;
    expect(indicator.getAttribute('aria-hidden')).toBe('true');
    expect(indicator.parentElement).toBe(list);
    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(screen.getByRole('tab', { name: 'one' }).getAttribute('aria-selected')).toBe('true');
  });

  describe('with layout', () => {
    let restoreLayout: () => void;
    let animations: ReturnType<typeof recordAnimate>;
    beforeEach(() => { restoreLayout = fakeTabLayout(); animations = recordAnimate(); });
    afterEach(() => { animations.restore(); restoreLayout(); });

    const place = (container: HTMLElement) => {
      const indicator = container.querySelector<HTMLElement>('.hq-tab-indicator')!;
      return ['x', 'y', 'w', 'h'].map((axis) => indicator.style.getPropertyValue(`--hq-tab-${axis}`));
    };

    it('places the indicator under the selected tab at once, without animating the first placement', () => {
      const { container } = render(<Tabs label="Sections" tabs={items} defaultSelectedId="two" />);
      expect(screen.getByRole('tablist').getAttribute('data-hq-indicator')).toBe('true');
      expect(place(container)).toEqual(['84px', '0px', '80px', '30px']);
      expect(animations.calls).toHaveLength(0);
    });

    it('glides the indicator to the newly selected tab with transform only, using the base duration and standard easing', async () => {
      const user = userEvent.setup();
      const { container } = render(<Tabs label="Sections" tabs={items} />);
      await user.click(screen.getByRole('tab', { name: 'two' }));
      expect(place(container)).toEqual(['84px', '0px', '80px', '30px']);
      expect(animations.calls).toHaveLength(1);
      const [call] = animations.calls;
      expect(call!.element).toBe(container.querySelector('.hq-tab-indicator'));
      expect(call!.keyframes).toEqual([
        { transform: 'translate(0px, 0px) scaleX(1)' },
        { transform: 'translate(84px, 0px) scaleX(1)' },
      ]);
      expect(call!.options).toMatchObject({ duration: MOTION_DURATIONS.base, easing: MOTION_EASINGS.standard, fill: 'none' });
      for (const frame of call!.keyframes) expect(Object.keys(frame)).toEqual(['transform']);
    });

    it('scales from the old width so a wider tab grows into place, and follows keyboard selection', async () => {
      const user = userEvent.setup();
      const { container } = render(<Tabs label="Sections" tabs={items} defaultSelectedId="two" />);
      await user.tab();
      await user.keyboard('{ArrowRight}');
      expect(screen.getByRole('tab', { name: 'three' }).getAttribute('aria-selected')).toBe('true');
      expect(place(container)).toEqual(['168px', '0px', '160px', '30px']);
      expect(animations.calls.at(-1)!.keyframes).toEqual([
        { transform: 'translate(84px, 0px) scaleX(0.5)' },
        { transform: 'translate(168px, 0px) scaleX(1)' },
      ]);
    });

    it('moves the indicator without animating under reduced motion, and never moves selection or roles', async () => {
      document.documentElement.setAttribute('data-hq-motion', 'reduce');
      const user = userEvent.setup();
      const { container } = render(<Tabs label="Sections" tabs={items} />);
      await user.click(screen.getByRole('tab', { name: 'three' }));
      expect(place(container)).toEqual(['168px', '0px', '160px', '30px']);
      expect(animations.calls).toHaveLength(0);
      expect(screen.getByRole('tab', { name: 'three' }).getAttribute('aria-selected')).toBe('true');
      expect(screen.getByRole('tabpanel', { name: 'three' }).textContent).toBe('Panel three');
    });

    it('does not animate when the selection did not change (a re-render or resize only re-places it)', () => {
      const { rerender } = render(<Tabs label="Sections" tabs={items} />);
      rerender(<Tabs label="Sections" tabs={items} className="again" />);
      expect(animations.calls).toHaveLength(0);
    });

    it('remeasures the selected tab after reorder and sibling width changes without changing selection', () => {
      const observers: { callback: ResizeObserverCallback; nodes: Set<Element> }[] = [];
      class ObservedResize {
        readonly nodes = new Set<Element>();
        constructor(callback: ResizeObserverCallback) { observers.push({ callback, nodes: this.nodes }); }
        observe(element: Element) { this.nodes.add(element); }
        disconnect() { this.nodes.clear(); }
      }
      vi.stubGlobal('ResizeObserver', ObservedResize);
      try {
        const { container, rerender } = render(<Tabs label="Sections" tabs={items} selectedId="two" />);
        expect(place(container)[0]).toBe('84px');
        const reordered = [items[2]!, items[0]!, items[1]!];
        rerender(<Tabs label="Sections" tabs={reordered} selectedId="two" />);
        expect(place(container)[0]).toBe('248px');
        rerender(<Tabs label="Sections" tabs={[reordered[0]!, { ...reordered[1]!, label: 'Wide label' }, reordered[2]!]} selectedId="two" />);
        WIDTHS['Wide label'] = 200;
        const wider = screen.getByRole('tab', { name: 'Wide label' });
        const latest = observers.at(-1)!;
        expect(latest.nodes.has(wider)).toBe(true);
        act(() => latest.callback([], {} as ResizeObserver));
        expect(place(container)[0]).toBe('368px');
        expect(screen.getByRole('tab', { name: 'two' }).getAttribute('aria-selected')).toBe('true');
      } finally {
        delete WIDTHS['Wide label'];
        vi.unstubAllGlobals();
      }
    });

    it('keeps working when a controlled selection changes from outside', () => {
      function Controlled() {
        const [selected, setSelected] = useState('one');
        return <><button type="button" onClick={() => setSelected('three')}>jump</button><Tabs label="Sections" tabs={items} selectedId={selected} onSelectedChange={setSelected} /></>;
      }
      const { container } = render(<Controlled />);
      fireEvent.click(screen.getByRole('button', { name: 'jump' }));
      expect(place(container)).toEqual(['168px', '0px', '160px', '30px']);
      expect(animations.calls).toHaveLength(1);
    });
  });
});

describe('Splitter glide', () => {
  let animations: ReturnType<typeof recordAnimate>;
  beforeEach(() => { animations = recordAnimate(); });
  afterEach(() => animations.restore());

  function Harness({ withPanel = true, initial = 280, onValue }: { withPanel?: boolean; initial?: number; onValue?: (value: number) => void }) {
    const [size, setSize] = useState(initial);
    const panel = useRef<HTMLElement | null>(null);
    return <>
      <aside ref={panel} data-testid="panel">Panel</aside>
      <Splitter label="Panel width" value={size} min={48} max={280} onResize={(value) => { setSize(value); onValue?.(value); }}
        onToggle={() => setSize((value) => (value > 48 ? 48 : 280))} panelRef={withPanel ? panel : undefined} />
    </>;
  }

  it('glides the panel width when the toggle collapses and restores it, with the slower duration and the soft spring', () => {
    render(<Harness />);
    const separator = screen.getByRole('separator', { name: 'Panel width' });
    fireEvent.doubleClick(separator);
    expect(separator.getAttribute('aria-valuenow')).toBe('48');
    expect(separator.getAttribute('data-collapsed')).toBe('true');
    expect(animations.calls).toHaveLength(1);
    expect(animations.calls[0]!.element).toBe(screen.getByTestId('panel'));
    expect(animations.calls[0]!.keyframes).toEqual([{ width: '280px', overflow: 'clip' }, { width: '48px', overflow: 'clip' }]);
    expect(animations.calls[0]!.options).toMatchObject({ duration: MOTION_DURATIONS.slower, easing: MOTION_EASINGS['spring-soft'] });
    fireEvent.doubleClick(separator);
    expect(separator.hasAttribute('data-collapsed')).toBe(false);
    expect(animations.calls).toHaveLength(2);
    expect(animations.calls[1]!.keyframes).toEqual([{ width: '48px', overflow: 'clip' }, { width: '280px', overflow: 'clip' }]);
  });

  it('glides on Home and End but not on a small arrow step', () => {
    render(<Harness />);
    const separator = screen.getByRole('separator', { name: 'Panel width' });
    separator.focus();
    fireEvent.keyDown(separator, { key: 'ArrowLeft' });
    expect(separator.getAttribute('aria-valuenow')).toBe('272');
    fireEvent.keyDown(separator, { key: 'ArrowLeft', shiftKey: true });
    expect(separator.getAttribute('aria-valuenow')).toBe('240');
    expect(animations.calls).toHaveLength(0);
    fireEvent.keyDown(separator, { key: 'Home' });
    expect(animations.calls).toHaveLength(1);
    fireEvent.keyDown(separator, { key: 'End' });
    expect(animations.calls).toHaveLength(2);
  });

  it('never animates a drag, however fast the pointer moves', () => {
    render(<Harness />);
    const separator = screen.getByRole('separator', { name: 'Panel width' });
    separator.setPointerCapture = vi.fn();
    fireEvent.pointerDown(separator, { pointerId: 1, button: 0, clientX: 280 });
    fireEvent.pointerMove(separator, { pointerId: 1, clientX: 60 });
    expect(separator.getAttribute('aria-valuenow')).toBe('60');
    expect(animations.calls).toHaveLength(0);
    fireEvent.pointerUp(separator, { pointerId: 1, clientX: 60 });
  });

  it.each(['arrow', 'pointer'])('cancels the active glide before direct %s resizing', (input) => {
    render(<Harness />);
    const separator = screen.getByRole('separator', { name: 'Panel width' });
    fireEvent.doubleClick(separator);
    const glide = animations.calls[0]!;
    expect(glide.cancelled).toBe(false);
    if (input === 'arrow') {
      fireEvent.keyDown(separator, { key: 'ArrowRight' });
      expect(separator.getAttribute('aria-valuenow')).toBe('56');
    } else {
      separator.setPointerCapture = vi.fn();
      fireEvent.pointerDown(separator, { pointerId: 1, button: 0, clientX: 48 });
      expect(glide.cancelled).toBe(true);
      fireEvent.pointerMove(separator, { pointerId: 1, clientX: 150 });
      expect(separator.getAttribute('aria-valuenow')).toBe('150');
      fireEvent.pointerUp(separator, { pointerId: 1, clientX: 150 });
    }
    expect(glide.cancelled).toBe(true);
    expect(animations.calls).toHaveLength(1);
  });

  it('does not animate without a panelRef (the Design preview panel keeps its box) or under reduced motion', () => {
    const { unmount } = render(<Harness withPanel={false} />);
    fireEvent.doubleClick(screen.getByRole('separator', { name: 'Panel width' }));
    expect(animations.calls).toHaveLength(0);
    unmount();
    document.documentElement.setAttribute('data-hq-motion', 'reduce');
    render(<Harness />);
    fireEvent.doubleClick(screen.getByRole('separator', { name: 'Panel width' }));
    expect(animations.calls).toHaveLength(0);
    expect(screen.getByRole('separator', { name: 'Panel width' }).getAttribute('aria-valuenow')).toBe('48');
  });

  it('keeps the separator semantics when a panelRef is given', () => {
    const ref = createRef<HTMLElement>();
    render(<Splitter label="Width" value={100} min={0} max={200} onResize={() => {}} panelRef={ref} />);
    const separator = screen.getByRole('separator', { name: 'Width' });
    expect(separator.getAttribute('aria-valuemin')).toBe('0');
    expect(separator.getAttribute('aria-valuemax')).toBe('200');
    expect(separator.getAttribute('aria-valuenow')).toBe('100');
    expect(separator.getAttribute('aria-orientation')).toBe('vertical');
  });
});
