// @vitest-environment happy-dom
import { cleanup, fireEvent, render, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { reviewTime } from '../../../requests/ui/model.ts';
import { brandId } from '../../../requests/src/validate.ts';
import { RequestsSection } from '../requests/View.tsx';
import { RequestsWorkbench, type WorkbenchPorts } from '../requests/Workbench.tsx';
import { createRequestsEnvironment } from '../requests/env.ts';
import { compareSlot, doubles, source } from './doubles.ts';

afterEach(cleanup);

test('review times distinguish the repeated hour at the Eastern daylight saving boundary', () => {
  expect(reviewTime('2026-11-01T05:30:00Z', 'short')).toBe('1:30 AM EDT');
  expect(reviewTime('2026-11-01T06:30:00Z', 'short')).toBe('1:30 AM EST');
});

test('returning to a renamed draft identifies its saved version even when a newer screen has the same label', async () => {
  const env = createRequestsEnvironment({ ...doubles(), compareSlot });
  const session = await env.create({ title: 'Adjust the spacing', sources: [source] });
  session.edit({ type: 'set-title', title: 'Move the heading' });
  await session.flush();
  const version = {
    id: source.versionId, viewId: source.viewId, viewTitle: 'Home', label: 'Header', ordinal: 1,
    detail: 'Home page', unavailableReason: null,
  };
  const ports: WorkbenchPorts = {
    loadRequests: async () => [session],
    loadVersions: async () => [{ ...version, id: 'newer', ordinal: 2 }, version],
    readSelected: () => session.state.requestId, writeSelected: vi.fn(), createRequest: vi.fn(),
    openProjects: vi.fn(), openRequests: vi.fn(), openRuns: vi.fn(),
  };
  const view = render(<RequestsWorkbench mode="requests" ports={ports} compareSlot={compareSlot}>
    {(current, context) => <RequestsSection env={env} session={current} sourceLabel={context.sourceLabel}
      onOpenReturned={context.openReturned} />}
  </RequestsWorkbench>);
  const row = await view.findByRole('button', { name: /Move the heading.*Home · v1 · Header/u });
  expect(row.getAttribute('aria-current')).toBe('true');
  const tabs = view.getByRole('tablist', { name: 'Requests and returned work' });
  fireEvent.keyDown(tabs, { key: 'ArrowRight' });
  expect(view.getByRole('tab', { selected: true }).textContent).toBe('Returned (0)');
  fireEvent.keyDown(tabs, { key: 'ArrowLeft' });
  const draft = within(view.getByRole('region', { name: 'Requests' }));
  expect(draft.getByText('Source').parentElement?.textContent).toContain('Home · v1 · Header');
  expect(draft.getByText('Saved 7:00 PM EST')).toBeTruthy();
  expect((draft.getByRole('textbox', { name: 'Title' }) as HTMLInputElement).value).toBe('Move the heading');
  fireEvent.click(view.getByRole('button', { name: 'New request' }));
  expect(await view.findByRole('radio', { name: /v1 · Header/u })).toBeTruthy();
  expect(view.getByRole('radio', { name: /v2 · Header/u })).toBeTruthy();
  expect(ports.createRequest).not.toHaveBeenCalled();
  expect(session.state.sends).toHaveLength(0);
});

test('a frozen request with multiple sources shows their count and makes no delivery claim', async () => {
  const env = createRequestsEnvironment({ ...doubles(), compareSlot });
  const session = await env.create({ title: 'Compare headings', sources: [source, { ...source, versionId: brandId<'VersionId'>('other') }] });
  session.edit({ type: 'set-intent', intent: 'Match the spacing.' });
  await session.freeze();
  const view = render(<RequestsSection env={env} session={session} sourceLabel={() => 'Home'} />);
  expect(view.getByText('Source').parentElement?.textContent).toContain('2 versions');
  const progress = view.getByRole('list', { name: 'Request progress' });
  expect(progress.textContent).toContain('No returns yet');
  expect(session.state.sends).toHaveLength(0);
});
