import { afterEach, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { PlannerPort } from '../../core';
import { ToolbarCapture } from '../ToolbarCapture';
import { setWorkSessionPort, useWorkUi, workSession, type WorkSession } from '../session';
import { fixedNow, installPlanner, uninstallPlanner } from './support';

afterEach(() => { cleanup(); uninstallPlanner(); vi.restoreAllMocks(); });

function Toolbar({ session }: { session: WorkSession }) {
  useWorkUi(session.ui);
  return <ToolbarCapture session={session} state={session.store.getState()} now={fixedNow} onMore={() => {}} />;
}

/** A Planner that answers each new card only when told to. */
function slowPlanner(key: string) {
  const env = installPlanner();
  let answer = () => {};
  setWorkSessionPort({ ...env.recorded.port, create: async (...args: Parameters<PlannerPort['create']>) => {
    await new Promise<void>((resolve) => { answer = resolve; });
    return env.recorded.port.create(...args);
  } });
  const session = workSession(key);
  render(<Toolbar session={session} />);
  const titles = () => env.recorded.writes().map((call) => (call.args[0] as { title: string }).title);
  return { session, titles, field: screen.getByLabelText<HTMLInputElement>('Capture to Inbox'), answer: () => act(async () => { answer(); await new Promise((done) => setTimeout(done)); }) };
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
  await user.type(field, ' Call the plumber');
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
