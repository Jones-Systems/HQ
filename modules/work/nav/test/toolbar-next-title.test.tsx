import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PlannerPortError, type PlannerPort } from '../../core';
import { ToolbarCapture } from '../ToolbarCapture';
import { setWorkSessionPort, useWorkUi, workSession, type WorkSession } from '../session';
import { fixedNow, installPlanner, uninstallPlanner } from './support';

afterEach(() => { cleanup(); uninstallPlanner(); vi.restoreAllMocks(); });

function Toolbar({ session }: { session: WorkSession }) {
  useWorkUi(session.ui);
  return <ToolbarCapture session={session} state={session.store.getState()} now={fixedNow} onMore={() => {}} />;
}

/** A Planner that answers each new card only when told to, or refuses it then as unreachable. */
function slowPlanner(key: string) {
  const env = installPlanner();
  let answer = (_refused = false) => {};
  setWorkSessionPort({ ...env.recorded.port, create: async (...args: Parameters<PlannerPort['create']>) => {
    if (await new Promise<boolean>((resolve) => { answer = (refused = false) => resolve(refused); })) throw new PlannerPortError({ kind: 'unavailable' });
    return env.recorded.port.create(...args);
  } });
  const session = workSession(key);
  render(<Toolbar session={session} />);
  const titles = () => env.recorded.writes().map((call) => (call.args[0] as { title: string }).title);
  return { session, titles, field: screen.getByLabelText<HTMLInputElement>('Capture to Inbox'), answer: (refused = false) => act(async () => { answer(refused); await new Promise((done) => setTimeout(done)); }) };
}

it('keeps only the next title, typed on while the last one was still being saved', async () => {
  const user = userEvent.setup(), { field, answer, titles } = slowPlanner('toolbar-next-title');
  await user.type(field, 'Order timber{Enter}');
  await user.type(field, 'Call the plumber');
  await answer();
  expect(field.value).toBe('Call the plumber');
  await user.type(field, '{Enter}');
  await answer();
  expect(titles()).toEqual(['Order timber', 'Call the plumber']);
  expect(field.value).toBe('');
});

it('does not give the date of the saved title to the next one', async () => {
  const user = userEvent.setup(), { session, field, answer } = slowPlanner('toolbar-next-date');
  act(() => session.ui.setCapture({ date: { kind: 'target', precision: 'day', value: '2026-10-22' } }));
  await user.type(field, 'Order timber{Enter}');
  await user.type(field, 'Call the plumber');
  await answer();
  expect(session.ui.getState().capture).toMatchObject({ text: 'Call the plumber', date: null });
});

it('leaves a title that was rewritten during the save as it is', async () => {
  const user = userEvent.setup(), { field, answer } = slowPlanner('toolbar-rewritten-title');
  await user.type(field, 'Order timber{Enter}');
  await user.clear(field);
  await user.type(field, 'Call the plumber');
  await answer();
  expect(field.value).toBe('Call the plumber');
});

it.each([['begins like the one on its way', 'Get milk today'], ['is the same once more', 'Get milk']])('keeps all of a next title that %s', async (_how, next) => {
  const user = userEvent.setup(), { field, answer, titles } = slowPlanner(`toolbar-same-start-${next}`);
  await user.type(field, 'Get milk{Enter}');
  await user.clear(field);
  await user.type(field, next);
  await answer();
  expect(field.value).toBe(next);
  await user.type(field, '{Enter}');
  await answer();
  expect(titles()).toEqual(['Get milk', next]);
});

it('puts a title that was not saved back into its field, with its date', async () => {
  const user = userEvent.setup(), { session, field, answer } = slowPlanner('toolbar-refused');
  const date = { kind: 'target', precision: 'day', value: '2026-10-22' } as const;
  act(() => session.ui.setCapture({ date }));
  await user.type(field, 'Order timber{Enter}');
  await answer(true);
  expect(session.ui.getState().capture).toEqual({ text: 'Order timber', date, unavailable: true, error: null, sending: false });
  expect(session.feedback.getState()).toEqual([]);
});

it('keeps both when a title was not saved and the next one is already typed', async () => {
  const user = userEvent.setup(), { session, field, answer } = slowPlanner('toolbar-refused-next');
  await user.type(field, 'Order timber{Enter}');
  await user.type(field, 'Call the plumber');
  await answer(true);
  expect(field.value).toBe('Call the plumber');
  const [toast] = session.feedback.getState();
  expect(toast).toMatchObject({ tone: 'warning', message: 'Not saved: “Order timber”' });
  await session.drafts.ready();
  act(() => toast!.action!.onAction());
  expect(session.drafts.getState().drafts).toMatchObject([{ fields: { title: 'Order timber', status: 'inbox' } }]);
});
