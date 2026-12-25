// @vitest-environment happy-dom
import { createToastStore, ToastStoreProvider } from '@hq/ui';
import { cleanup, render } from '@testing-library/react';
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

test('a pasted description longer than the limit is not silently dropped', async () => {
  const { session, field } = await open('Long');
  await userEvent.click(field('What should change'));
  await userEvent.paste('a'.repeat(20_001));
  expect(session.state.draft!.intent.length).toBeGreaterThan(0);
});
