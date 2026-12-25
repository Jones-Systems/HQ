import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { parseProjectContext } from '@hq/contracts';
import { WorkDomain } from '..';
import { fixedNow, installPlanner, uninstallPlanner } from './support';

afterEach(() => { cleanup(); uninstallPlanner(); });

it('N on a Review triage row saves Need and does not open quick capture', async () => {
  const { recorded } = installPlanner();
  const context = parseProjectContext({ id: 'triage-n', name: 'Triage' })!;
  render(<WorkDomain context={context} destination="review" appearance="light" navigate={vi.fn()} desktop={{ platform: 'browser', versions: { electron: null } }} now={fixedNow} />);
  const inbox = await screen.findByRole('region', { name: 'Sort the Inbox' });
  act(() => { inbox.querySelector<HTMLElement>('[data-triage]')!.focus(); });
  await userEvent.setup().keyboard('n');
  await waitFor(() => expect(recorded.writes()).toHaveLength(1));
  expect(recorded.writes()[0]!.args[2]).toEqual({ motivation: 'need' });
  expect(document.querySelector('dialog[open], [role="dialog"]')).toBeNull();
});
