// @vitest-environment happy-dom
import { cleanup, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, test } from 'vitest';
import { openGraph, websiteTree } from '../test/graph-fixtures.ts';
import { ReferenceGraphPanel } from './ReferenceGraphPanel.tsx';

afterEach(cleanup);

test('closing subject details with Enter returns focus to the last selected subject', async () => {
  const { graph } = await openGraph();
  await graph.importTree(websiteTree());
  const user = userEvent.setup();
  const { getByRole, getByText, queryByRole } = render(<ReferenceGraphPanel graph={graph} currentProject={null} />);
  const pricing = getByRole('button', { name: /Page Pricing/u });

  await user.click(getByRole('button', { name: /Page Home/u }));
  pricing.focus();
  await user.keyboard('{Enter}');
  const close = getByRole('button', { name: 'Close subject details' });
  close.focus();
  await user.keyboard('{Enter}');

  expect(queryByRole('button', { name: 'Close subject details' })).toBeNull();
  expect(getByText('Select a site, page, app, flow or screen.')).toBeTruthy();
  expect(document.activeElement).toBe(pricing);
});
