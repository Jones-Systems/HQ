import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { viewItems } from '../fixtures';
import { setup } from './harness';

afterEach(cleanup);

const captures = () => [...viewItems().filter((i) => i.status !== 'inbox'),
  ...['a', 'b', 'c', 'd', 'e'].map((k, n) => ({ ...viewItems().find((i) => i.id === 'ex-postcards')!, id: `in-${k}`, title: `Capture ${k}`, position: 1024 * (n + 1) }))];

/** What the browser does while one key is held: keydown on whatever has focus, `repeat` after the first. */
async function hold(key: string, repeats: number) {
  for (let n = 0; n <= repeats; n++) {
    fireEvent.keyDown(document.activeElement!, { key, repeat: n > 0 });
    // One auto-repeat interval at the usual 30 per second.
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 33)); });
  }
  fireEvent.keyUp(document.activeElement!, { key });
}

it('one held triage key moves one capture', async () => {
  const { rec } = await setup({ view: 'review', items: captures() });
  const row = screen.getByRole('region', { name: 'Sort the Inbox' }).querySelector<HTMLElement>('[data-triage]')!;
  row.focus();
  await hold('d', 4);
  await waitFor(() => expect(rec.writes().length).toBeGreaterThan(0));
  expect(rec.writes().map((w) => [w.args[0], w.args[2]])).toEqual([['in-a', 'done']]);
});

it('one held Why key sets the reason once', async () => {
  const { rec } = await setup({ view: 'review', items: captures() });
  screen.getByRole('region', { name: 'Sort the Inbox' }).querySelector<HTMLElement>('[data-triage]')!.focus();
  await hold('n', 4);
  await waitFor(() => expect(rec.writes().length).toBeGreaterThan(0));
  expect(rec.writes().map((w) => [w.args[0], w.args[2]])).toEqual([['in-a', { motivation: 'need' }]]);
});
