// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { ReferenceEnvelope } from '@hq/contracts';
import { LinkList, SegmentedControl, Tabs } from '../src';
import { useShellShortcuts } from '../../../apps/desktop/src/navigation/shortcuts';
import { ReturnPill } from '../../../apps/desktop/src/navigation/ReturnPill';

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-25T12:00:00.000Z')); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
const envelope: ReferenceEnvelope = { version: 1, domain: 'work', projectId: 'hq-local', kind: 'item', entityId: 'a', title: 'Card', returnDestination: { domain: 'work', destination: 'item/a' } };

it('I: a link that was just checked can be opened at once', async () => {
  const view = (resolution?: { status: 'available'; observedAt: string }) => <LinkList projectId="hq-local" onOpen={() => {}} entries={[{ envelope, ...(resolution ? { resolution } : {}) }]} />;
  const { rerender } = render(view());
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  rerender(view({ status: 'available', observedAt: new Date().toISOString() }));
  const seen = () => `${document.querySelector('.hq-reference')?.getAttribute('data-reference-status')} disabled=${screen.getByRole('button', { name: 'Open Card' }).hasAttribute('disabled')}`;
  const at0 = seen();
  await act(async () => { await vi.advanceTimersByTimeAsync(850); });
  const at850 = seen();
  await act(async () => { await vi.advanceTimersByTimeAsync(100); });
  expect([at0, at850, seen()]).toEqual(Array(3).fill('available disabled=false'));
});

it('J: Alt+Left goes back while focus is on kit tabs or a segmented control', () => {
  vi.useRealTimers();
  const back = vi.fn(); const change = vi.fn();
  function Shell() {
    useShellShortcuts({ switchDomain() {}, openSettings() {} }, { mac: false });
    return <><ReturnPill label="Card" onBack={back} mac={false} />
      <SegmentedControl label="View" options={[{ value: 'a', label: 'A' }, { value: 'b', label: 'B' }]} value="b" onValueChange={change} />
      <Tabs label="Pages" tabs={[{ id: 'x', label: 'X', panel: 'x' }, { id: 'y', label: 'Y', panel: 'y' }]} selectedId="y" onSelectedChange={change} /></>;
  }
  render(<Shell />);
  const segment = screen.getByRole('radio', { name: 'B' }); segment.focus();
  fireEvent.keyDown(segment, { key: 'ArrowLeft', altKey: true });
  const afterSegment = { back: back.mock.calls.length, change: change.mock.calls.length };
  back.mockClear(); change.mockClear();
  const tab = screen.getByRole('tab', { name: 'Y' }); tab.focus();
  fireEvent.keyDown(tab, { key: 'ArrowLeft', altKey: true });
  expect({ afterSegment, afterTab: { back: back.mock.calls.length, change: change.mock.calls.length } })
    .toEqual({ afterSegment: { back: 1, change: 0 }, afterTab: { back: 1, change: 0 } });
});
