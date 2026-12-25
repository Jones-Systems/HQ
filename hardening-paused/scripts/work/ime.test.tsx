import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { Host } from '../../board/test/host';
import { setup, writes } from '../../board/test/fixtures';

afterEach(cleanup);

it('Enter that ends an input-method composition does not save the capture', async () => {
  const h = await setup();
  render(<Host store={h.store} feedback={h.feedback} drafts={h.drafts} detail={h.detail} />);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Capture to Inbox/ })); });
  const title = screen.getByRole('textbox', { name: 'Title' });
  fireEvent.change(title, { target: { value: 'にほ' } });
  await act(async () => { fireEvent.keyDown(title, { key: 'Enter', isComposing: true }); });
  expect(writes(h.calls)).toEqual([]);
});
