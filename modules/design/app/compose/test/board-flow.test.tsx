// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toastStore } from '@hq/ui';
import {
  addArtboard, addPlacements, artboardId, canvasItemId, emptyArrangement, providerId, saveArrangement, setConnection,
} from '../../../canvas/src/index.ts';
import { projectId } from '../../../flows/src/contract.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { PROJECT_VERSIONS_PROVIDER_ID, projectVersionEntity } from '../project-versions.ts';
import { CanvasView } from '../views/CanvasView.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, durableFixture, png, saveVersion, seedRawContent } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); toastStore.dismiss(); vi.unstubAllGlobals(); });

async function mountBoard() {
  const f = durableFixture();
  for (const [index, id] of ['A', 'B-v1', 'B-v2', 'C', 'long'].entries()) {
    const view = id.split('-')[0]!;
    await saveVersion(f, alpha, { id, view, route: id === 'long' ? '/'.repeat(513) : `/${view}`, digest: f.store(png(index + 1)) });
  }
  const workspace = createDesignWorkspace(f.documents);
  if (!workspace.bridged) throw new Error('Expected a stored project');
  workspace.activeProject.set(alpha);
  const env = await workspace.canvasFor(alpha);
  if (!env) throw new Error('Expected a project canvas');
  const content = await workspace.readContent(alpha);
  const board = addArtboard(emptyArrangement(env.canvasId, env.projectId), {
    id: artboardId('artboard'), name: 'Group', frame: { x: 0, y: 320, width: 120, height: 240 },
  });
  const cards = addPlacements(board, [...content.versions, content.versions[1]!].map((version, index) => ({
    id: canvasItemId(index === content.versions.length ? 'copy' : version.id),
    ref: { providerId: providerId(PROJECT_VERSIONS_PROVIDER_ID), entityId: projectVersionEntity(alpha.id, version.viewId), revision: version.id },
    frame: { x: index * 140, y: 0, width: 120, height: 240 },
  })));
  const arranged = setConnection(cards, canvasItemId('A'), canvasItemId('C'), 'Sketch only');
  expect((await saveArrangement(env.storage, arranged, null)).status).toBe('saved');
  const writes = () => f.double.calls.filter((call) => call.route === 'doc.put').map((call) => call.params);
  const before = writes().length;
  const navigate = vi.fn();
  const props: DesignSectionProps = {
    context: beta, appearance: 'dark', sectionId: 'canvas', state: { read: () => undefined, write: () => true },
    sub: null, subExplicit: false, navigateSub: () => undefined, navigate,
    proposeProjectSwitch: () => undefined, onCommand: () => () => undefined, surface: surfaceProps,
  };
  await act(async () => {
    render(<DesignWorkspaceContext.Provider value={workspace}>
      <Suspense fallback={<p>Opening</p>}><CanvasView {...props} /></Suspense>
    </DesignWorkspaceContext.Provider>);
  });
  await waitFor(() => expect(node('C')).toBeTruthy());
  const { repository } = await workspace.flowsFor(alpha);
  return { f, content, navigate, flows: () => repository.listForProject(projectId(alpha.id)), writes: () => writes().slice(before) };
}

const node = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`)!;
function select(id: string, shiftKey = false) {
  const card = node(id);
  act(() => card.focus());
  fireEvent.keyDown(card, { key: 'Enter', shiftKey });
}
const create = () => screen.getByRole('button', { name: 'Create flow' });
const shortcut = (card: HTMLElement) => fireEvent.keyDown(card, { key: 'F', shiftKey: true });
const editor = () => within(screen.getByRole('dialog', { name: 'New flow' }));
const steps = () => [...editor().getByRole('region', { name: 'Screen order' }).querySelectorAll<HTMLElement>('[data-flow-step]')];
const edit = (name: string, value: string) => fireEvent.change(editor().getByLabelText(name), { target: { value } });
const action = (name: string) => fireEvent.click(editor().getByRole('button', { name }));

it('opens C, A, B-v1 in selection order and saves an edited flow without changing the board or its selection', async () => {
  const { content, navigate, flows, writes } = await mountBoard();
  expect(screen.queryByRole('button', { name: 'Create flow' })).toBeNull();
  select('C');
  select('A', true);
  select('B-v1', true);
  const opener = create();
  act(() => opener.focus());
  fireEvent.click(opener);
  const [c, a, b] = steps();
  expect(steps()).toHaveLength(3);
  expect(c!.textContent).toContain('Version C');
  expect(c!.textContent).toContain('Start');
  expect(a!.textContent).toContain('Version A');
  expect(b!.textContent).toContain('Version B-v1');
  expect(writes()).toEqual([]);
  edit('Flow name', 'Checkout');
  fireEvent.click(b!);
  action('Earlier');
  action('Set as start');
  action('Add link');
  edit('Link name', 'Continue');
  edit('Destination', `screen:${c!.dataset.flowStep}`);
  action('Create flow');
  await waitFor(() => expect(node('B-v1').getAttribute('aria-description')).toContain('Checkout, start'));
  expect(screen.queryByRole('dialog', { name: 'New flow' })).toBeNull();
  expect(document.activeElement).toBe(opener);
  expect(navigate).not.toHaveBeenCalled();
  expect(within(screen.getByRole('application')).getByRole('button', { name: 'Board only · Sketch only' })).toBeTruthy();
  expect(node('B-v2').getAttribute('aria-description')).toBeNull();
  expect(['C', 'A', 'B-v1', 'B-v2'].map((id) => node(id).getAttribute('aria-pressed'))).toEqual(['true', 'true', 'true', 'false']);
  expect(writes()).toEqual([expect.objectContaining({ key: expect.stringMatching(/^design\/flows\//u), expectedRevision: null })]);
  const [flow] = await flows();
  expect(flow!.screens.map((item) => item.versionId)).toEqual(['C', 'B-v1', 'A']);
  expect(flow!.screens[1]?.captureDigest).toBe(content.versions.find((version) => version.id === 'B-v1')!.capture.captureDigest);
  expect(flow!.start).toBe(b!.dataset.flowStep);
  expect(flow!.hotspots).toMatchObject([{ screenId: flow!.start, label: 'Continue', transition: { target: { screenId: c!.dataset.flowStep } } }]);
  fireEvent.click(opener);
  expect(steps().map((step) => step.textContent)).toEqual(['C', 'A', 'B-v1'].map((id) => expect.stringContaining(`Version ${id}`)));
  action('Cancel');
});

it('starts with one exact version by keyboard, cancels cleanly and accepts two distinct versions of the same view', async () => {
  const { writes } = await mountBoard();
  select('B-v1');
  expect(create().getAttribute('aria-keyshortcuts')).toBe('Shift+F');
  shortcut(node('B-v1'));
  expect(steps()).toHaveLength(1);
  expect(steps()[0]!.textContent).toContain('Version B-v1');
  action('Cancel');
  expect(document.activeElement).toBe(node('B-v1'));
  select('B-v2', true);
  fireEvent.click(create());
  expect(steps().map((step) => step.textContent)).toEqual([expect.stringContaining('B-v1'), expect.stringContaining('B-v2')]);
  action('Cancel');
  expect(writes()).toEqual([]);
});

it('explains incompatible and duplicate selections and never opens a partial draft by button or shortcut', async () => {
  const { writes } = await mountBoard();
  for (const [id, message] of [['artboard', /visible project screens/u], ['long', /route is too long/u], ['copy', /one copy/u]] as const) {
    select('B-v1');
    select(id, true);
    const button = create();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(button.getAttribute('aria-describedby')!)?.textContent).toMatch(message);
    fireEvent.click(button);
    shortcut(node(id));
    expect(screen.queryByRole('dialog', { name: 'New flow' })).toBeNull();
  }
  select('copy', true);
  expect(create().hasAttribute('aria-disabled')).toBe(false);
  expect(writes()).toEqual([]);
});

it('keeps the draft open and blocks a second attempt when a selected capture changes before save', async () => {
  const { f, content, writes } = await mountBoard();
  select('B-v1');
  fireEvent.click(create());
  edit('Flow name', 'Retain my draft');
  await seedRawContent(f, alpha, { ...content, versions: content.versions.map((version) => version.id === 'B-v1'
    ? { ...version, capture: { ...version.capture, captureDigest: f.store(png(90)) } } : version) });
  action('Create flow');
  await editor().findByText(/version is no longer available/u);
  expect((editor().getByLabelText('Flow name') as HTMLInputElement).value).toBe('Retain my draft');
  expect(editor().getByRole('button', { name: 'Create flow' }).getAttribute('aria-disabled')).toBe('true');
  action('Create flow');
  expect(writes()).toEqual([]);
});
