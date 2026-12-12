// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { screenTarget, walkthroughs } from '../screen-actions.ts';
import { useScreenActions } from '../views/ScreenActions.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, durableFixture, png, saveVersion } from './content-fixtures.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('returns from keyboard review to the chosen flow and step, then to the project opener', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const source = durableFixture();
  await saveVersion(source, alpha, { id: 'first', view: 'home', digest: source.store(png(1, 16, 32)) });
  await saveVersion(source, alpha, { id: 'second', view: 'detail', digest: source.store(png(2, 16, 32)) });
  const workspace = createDesignWorkspace(source.documents);
  if (!workspace.bridged) throw new Error('Expected a bridged workspace.');
  const target = screenTarget(alpha, await workspace.readContent(alpha), 'first')!;
  const { repository } = await workspace.flowsFor(alpha);
  for (const title of ['Browse', 'Purchase']) {
    const { flow } = walkthroughs(target, [], title)[0]!;
    await repository.save({ ...flow, title }, null);
  }
  workspace.contentEvents.notify(alpha.id);

  function Host() {
    const { open, dialog } = useScreenActions({ surface: surfaceProps, navigate: vi.fn() }, 'Back to project');
    return <><button onClick={() => open('play', target)}>Play</button>{dialog}</>;
  }
  render(<DesignWorkspaceContext.Provider value={workspace}><Host /></DesignWorkspaceContext.Provider>);
  const opener = screen.getByRole('button', { name: 'Play' });
  opener.focus();
  await act(async () => { fireEvent.click(opener); });
  const picker = await screen.findByRole('combobox', { name: 'Play in flow' });
  const purchase = screen.getByRole<HTMLOptionElement>('option', { name: 'Purchase · 2 steps' });
  fireEvent.change(picker, { target: { value: purchase.value } });
  const stage = () => screen.getByRole('group', { name: /^Screen preview/ });
  fireEvent.keyDown(stage(), { key: 'ArrowRight' });
  await screen.findByRole('img', { name: /Saved capture of/ });
  await act(async () => { fireEvent.keyDown(stage(), { key: 'c' }); });
  const resume = screen.getByRole('button', { name: 'Back to playback' });
  expect(document.activeElement).toBe(resume);
  const exit = screen.getByRole('button', { name: 'Back to project' });
  await screen.findByText('second', { selector: 'dd' });
  fireEvent.click(resume);
  expect(document.activeElement).toBe(stage());
  expect(stage().closest('[data-player]')?.getAttribute('data-player')).toBe('Purchase');
  expect(stage().closest('[data-player]')?.getAttribute('data-current')).toBe('step-2');
  fireEvent.click(exit);
  expect(screen.queryByRole('dialog')).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(opener));
});
