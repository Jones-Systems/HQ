// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { screenTarget, walkthroughs } from '../screen-actions.ts';
import { useScreenActions } from '../views/ScreenActions.tsx';
import { createProjectResume } from '../project-resume.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, durableFixture, png, saveVersion } from './content-fixtures.ts';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

it('returns from keyboard review to the chosen flow and step, then to the project opener', async () => {
  vi.stubGlobal('crypto', webcrypto);
  const source = durableFixture();
  await saveVersion(source, alpha, { id: 'first', view: 'home', digest: source.store(png(1, 16, 32)) });
  await saveVersion(source, alpha, { id: 'second', view: 'detail', digest: source.store(png(2, 16, 32)) });
  const storage = new Map<string, string>();
  const reopen = () => createDesignWorkspace(source.documents, {}, { resume: createProjectResume({
    getItem: name => storage.get(name) ?? null, setItem: (name, value) => { storage.set(name, value); },
  }) });
  const workspace = reopen();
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
  const mounted = render(<DesignWorkspaceContext.Provider value={workspace}><Host /></DesignWorkspaceContext.Provider>);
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
  mounted.unmount();
  render(<DesignWorkspaceContext.Provider value={reopen()}><Host /></DesignWorkspaceContext.Provider>);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Play' })); });
  const jump = await screen.findByRole('button', { name: 'Resume at step 2' });
  expect(stage().closest('[data-player]')?.getAttribute('data-player')).toBe('Purchase');
  expect(stage().closest('[data-player]')?.getAttribute('data-current')).toBe('step-1');
  fireEvent.click(jump);
  expect(stage().closest('[data-player]')?.getAttribute('data-current')).toBe('step-2');
  expect(document.activeElement).toBe(stage());
  expect(screen.queryByRole('button', { name: /Resume at step/ })).toBeNull();
});
