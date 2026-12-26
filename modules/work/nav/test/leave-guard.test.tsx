import { act, cleanup, render, screen } from '@testing-library/react';
import { ToastViewport, toastStore } from '@hq/ui';
import { afterEach, expect, it } from 'vitest';
import { registerWorkDurability, resetWorkDurability } from '../../core/durability';
import { gate, memoryPersistence, settled } from '../../core/test/queue-support';
import { WorkDomain } from '../WorkDomain';
import { workSession } from '../session';
import { fixedNow, installPlanner, uninstallPlanner } from './support';

/** A guard stays on the window for good, so each test leaves its own with nothing to hold. */
let done = () => {};
afterEach(() => { act(() => { done(); toastStore.dismiss(); }); cleanup(); uninstallPlanner(); resetWorkDurability(); });

/** Work open on a device whose storage the test controls. `null`: a Planner that stores nothing, like the example. */
async function open(key: string, device: ReturnType<typeof memoryPersistence> | null = memoryPersistence()) {
  const env = installPlanner();
  if (device) registerWorkDurability(env.recorded.port, device.persistence);
  const show = (work: boolean) => (
    <>
      {work && <WorkDomain context={{ id: key, name: 'Larkspur project' }} destination="board" navigate={() => {}} appearance="light"
        desktop={{ platform: 'browser', versions: { electron: null } }} now={fixedNow} pollMs={1e9} />}
      <ToastViewport />
    </>
  );
  const view = render(show(true));
  await act(settled);
  const { store } = workSession(key);
  const { id } = store.getState().items[0]!;
  done = () => store.discardText(id, 'notes');
  return { store, id, leaveWork: () => view.rerender(show(false)) };
}

/** What HQ asks the window before it quits, closes or reloads. True: it may go. */
function mayLeave(): boolean {
  let allowed = true;
  act(() => { allowed = window.dispatchEvent(new Event('beforeunload', { cancelable: true })); });
  return allowed;
}
const flush = () => act(async () => { await settled(); await settled(); });

it('holds HQ open while the last words are still on their way to this device, also from another domain', async () => {
  const device = memoryPersistence();
  const { store, id, leaveWork } = await open('leave-saving', device);
  expect(mayLeave()).toBe(true);
  const disk = gate();
  device.control.saveGate = disk.opened;
  act(() => store.typeText(id, 'notes', 'fir'));
  await flush();
  act(() => store.typeText(id, 'notes', 'first and last'));
  leaveWork();
  expect(mayLeave()).toBe(false);
  expect(screen.getByText('Your last Work changes are still being stored on this device')).toBeTruthy();
  disk.open();
  await flush();
  expect(device.last()).toMatchObject({ typed: [{ text: 'first and last' }] });
  expect(toastStore.getSnapshot()).toEqual([]);
  expect(mayLeave()).toBe(true);
});

it('says when this device cannot store them, and lets the person go once they were told', async () => {
  const device = memoryPersistence();
  const { store, id } = await open('leave-failed', device);
  const disk = gate();
  device.control.saveGate = disk.opened;
  device.control.failSave = true;
  act(() => store.typeText(id, 'notes', 'mine'));
  expect(mayLeave()).toBe(false);
  disk.open();
  await flush();
  // The first notice said that they were being stored. They were not, so that is a new question.
  expect(mayLeave()).toBe(false);
  expect(screen.getByText('Your last Work changes could not be stored on this device')).toBeTruthy();
  expect(mayLeave()).toBe(true);
});

it('does not hold when there is nothing to lose, or for the example Planner', async () => {
  const device = memoryPersistence();
  device.control.failSave = true;
  const { store, id } = await open('leave-nothing', device);
  act(() => store.typeText(id, 'notes', 'mine'));
  await flush();
  act(() => store.discardText(id, 'notes'));
  await flush();
  expect(mayLeave()).toBe(true);
  cleanup();
  const example = await open('leave-example', null);
  act(() => example.store.typeText(example.id, 'notes', 'mine'));
  expect(mayLeave()).toBe(true);
});
