// @vitest-environment happy-dom
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { act, cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { afterEach, expect, test } from 'vitest';
import type { RequestSession } from '../src/session.ts';
import { DraftEditor } from '../ui/DraftEditor.tsx';
import { env, source } from './fixtures.ts';

afterEach(cleanup);

function Editor({ session }: { readonly session: RequestSession }) {
  const state = useSyncExternalStore(listener => session.subscribe(listener), () => session.state);
  return <DraftEditor session={session} state={state} draft={state.draft!} newId={kind => `${kind}-1`} />;
}

async function open(title = '') {
  const e = env();
  const { requestId } = await e.store.createRequest({ title, sources: [source()] });
  const session = await e.open(requestId);
  const view = render(<ToastStoreProvider store={createToastStore()}><Editor session={session} /></ToastStoreProvider>);
  return { session, view, field: (name: string) => view.getByRole('textbox', { name }) as HTMLInputElement };
}

test('a title typed one key at a time keeps its spaces', async () => {
  const { session, field } = await open();
  await userEvent.type(field('Title'), 'Fix the header');
  expect(field('Title').value).toBe('Fix the header');
  expect(session.state.draft!.title).toBe('Fix the header');
});

test('a pasted title drops its outer spaces from the draft but not from the field', async () => {
  const { session, field } = await open('Old');
  await userEvent.tripleClick(field('Title'));
  await userEvent.paste('New title ');
  expect(field('Title').value).toBe('New title ');
  expect(session.state.draft!.title).toBe('New title');
});

test.each([
  ['Title', 'Fix\tthe header', 'Remove the hidden character'],
  ['Title', 'a'.repeat(301), 'Use up to 300 characters'],
  ['What should change', 'a'.repeat(20_001), 'Use up to 20000 characters'],
  ['What should change', 'page one\fpage two', 'Remove the hidden character'],
])('%s keeps refused text on screen, says why and holds Freeze', async (name, text, reason) => {
  const { session, view, field } = await open('Header');
  const stored = session.state.draft!;
  await userEvent.tripleClick(field(name));
  await userEvent.paste(text);
  expect(field(name).value).toBe(text);
  expect(view.getByRole('alert').textContent).toContain(reason);
  expect(field(name).getAttribute('aria-describedby')).toBe(view.getByRole('alert').id);
  expect(session.state.draft).toEqual(stored);
  expect(view.getByRole('list', { name: 'Why freezing is unavailable' }).textContent).toContain('Fix the text that is not saved.');

  await userEvent.tripleClick(field(name));
  await userEvent.paste('Shorter');
  expect(view.queryByRole('alert')).toBeNull();
  expect([session.state.draft!.title, session.state.draft!.intent]).toContain('Shorter');
});

test('a draft that changes underneath replaces the typed text', async () => {
  const { session, view, field } = await open('Header');
  await userEvent.type(field('Title'), ' ');
  await userEvent.click(field('What should change'));
  await userEvent.paste('a'.repeat(20_001));
  act(() => { session.edit({ type: 'set-title', title: 'Saved elsewhere' }); session.edit({ type: 'set-intent', intent: 'Saved text' }); });
  expect(field('Title').value).toBe('Saved elsewhere');
  expect(field('What should change').value).toBe('Saved text');
  expect(view.queryByRole('alert')).toBeNull();
});

test('a question or answer longer than the limit stays on screen with the reason', async () => {
  const { session, view, field } = await open('Header');
  await userEvent.click(field('New clarifying question'));
  await userEvent.paste('q'.repeat(4_001));
  await userEvent.click(view.getByRole('button', { name: 'Ask' }));
  expect(view.getByRole('alert').textContent).toContain('Use up to 4000 characters');
  expect(field('New clarifying question').value).toHaveLength(4_001);
  expect(session.state.draft!.clarifications).toEqual([]);

  await userEvent.clear(field('New clarifying question'));
  await userEvent.type(field('New clarifying question'), 'Which header?{Enter}');
  expect(session.state.draft!.clarifications).toHaveLength(1);
  await userEvent.click(field('Answer: Which header?'));
  await userEvent.paste('a'.repeat(4_001));
  await userEvent.click(view.getByRole('button', { name: 'Save answer' }));
  expect(view.getByRole('alert').textContent).toContain('Use up to 4000 characters');
  expect(session.state.draft!.clarifications[0]!.answer).toBeUndefined();
});
