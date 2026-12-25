// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReferenceEnvelope } from '@hq/contracts';
import { LinkPicker } from '../src';
import { createReferencePort } from '../../../apps/desktop/src/references';

afterEach(() => { cleanup(); vi.useRealTimers(); });
const envelope = (domain: 'work' | 'social', id: string, title: string): ReferenceEnvelope => ({
  version: 1, domain, projectId: 'hq-local', kind: domain === 'work' ? 'item' : 'draft', entityId: id, title, returnDestination: { domain, destination: 'home' } });

it('F: typing one search does not start a full search per keystroke', async () => {
  vi.useFakeTimers();
  const find = vi.fn(async () => []);
  render(<LinkPicker open projectId="hq-local" port={{ find }} onClose={() => {}} onSelect={() => {}} />);
  const box = screen.getByRole('combobox', { name: 'Search references' });
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  find.mockClear();
  const word = 'architecture';
  for (let i = 1; i <= word.length; i++) {
    fireEvent.change(box, { target: { value: word.slice(0, i) } });
    await act(async () => { await vi.advanceTimersByTimeAsync(80); });
  }
  await act(async () => { await vi.advanceTimersByTimeAsync(400); });
  expect(find.mock.calls.length).toBeLessThanOrEqual(2);
});

it('G: arrows and Enter that belong to an IME candidate window do not link a result', async () => {
  const select = vi.fn();
  render(<LinkPicker open projectId="hq-local" port={{ find: async () => [envelope('work', 'a', 'First'), envelope('work', 'b', 'Second')] }} onClose={() => {}} onSelect={select} />);
  const box = screen.getByRole('combobox', { name: 'Search references' });
  await screen.findByRole('option', { name: /First/ });
  fireEvent.keyDown(box, { key: 'ArrowDown', isComposing: true, keyCode: 229 });
  fireEvent.keyDown(box, { key: 'Enter', isComposing: true, keyCode: 229 });
  expect(select).not.toHaveBeenCalled();
});

it('H: a Work card is found although another area already has a full page of matches', async () => {
  const drafts = Array.from({ length: 40 }, (_, i) => envelope('social', `d${i}`, `Blend note ${i}`));
  const port = createReferencePort([
    { domain: 'social', kinds: ['draft'], find: async (_q, scope) => drafts.slice(0, scope.limit), resolve: async () => ({ status: 'unknown', observedAt: '' }) },
    { domain: 'work', kinds: ['item'], find: async () => [envelope('work', 'w1', 'Blend')], resolve: async () => ({ status: 'unknown', observedAt: '' }) },
  ], { projectId: () => 'hq-local', open() {}, notice() {} });
  const found = await port.find('Blend', { projectId: 'hq-local', limit: 30 });
  expect(found.map(item => item.title)).toContain('Blend');
});
