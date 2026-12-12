// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { Suspense } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { toastStore } from '@hq/ui';
import {
  addArtboard, addPlacements, artboardId, canvasItemId, emptyArrangement, providerId, saveArrangement, setConnection,
} from '../../../canvas/src/index.ts';
import { flowId, hotspotId, projectId, screenId, type FlowDocument, type Hotspot } from '../../../flows/src/contract.ts';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { surfaceProps } from '../../../ui/src/theme.ts';
import { PROJECT_VERSIONS_PROVIDER_ID, projectVersionEntity } from '../project-versions.ts';
import { createProjectResume, type ProjectResume } from '../project-resume.ts';
import { screenTarget, walkthroughs } from '../screen-actions.ts';
import { CanvasView } from '../views/CanvasView.tsx';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { alpha, beta, durableFixture, png, saveVersion, seedRawContent } from './content-fixtures.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); toastStore.dismiss(); vi.unstubAllGlobals(); });

async function mountBoard(resume?: ProjectResume) {
  const f = durableFixture();
  for (const [index, id] of ['A', 'B-v1', 'B-v2', 'C', 'long'].entries()) {
    const view = id.split('-')[0]!;
    await saveVersion(f, alpha, { id, view, route: id === 'long' ? '/'.repeat(513) : `/${view}`, digest: f.store(png(index + 1)) });
  }
  const workspace = createDesignWorkspace(f.documents, {}, { resume });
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
    for (let i = 0; i < 4; i += 1) await new Promise((resolve) => setTimeout(resolve, 0));
  });
  await waitFor(() => expect(node('C')).toBeTruthy(), { interval: 5 });
  const { repository } = await workspace.flowsFor(alpha);
  return { f, content, navigate, workspace, repository, flows: () => repository.listForProject(projectId(alpha.id)), writes: () => writes().slice(before) };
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

async function sharedScreen() {
  const storage = new Map<string, string>();
  const resume = createProjectResume({
    getItem: key => storage.get(key) ?? null, setItem: (key, value) => { storage.set(key, value); },
  });
  const board = await mountBoard(resume);
  const target = screenTarget(alpha, board.content, 'B-v1')!;
  const quick = walkthroughs(target, [], 'browse')[0]!;
  const browse = { ...quick.flow, title: 'Browse' };
  const [a, b, c] = browse.screens;
  const pay = { ...b!, id: screenId('pay') };
  const link = (from: string, to: string): Hotspot => ({
    id: hotspotId(`go-${to}`), screenId: screenId(from), label: `Go to ${to}`,
    rect: { x: 10, y: 10, width: 40, height: 20 },
    transition: { target: { kind: 'screen', screenId: screenId(to) }, animation: 'instant', durationMs: 0 },
  });
  const purchase: FlowDocument = { ...browse, id: flowId('purchase'), title: 'Purchase', screens: [a!, pay, c!],
    hotspots: [link(a!.id, c!.id), link(c!.id, pay.id)] };
  await board.repository.save(browse, null);
  await board.repository.save(purchase, null);
  resume.screens.step(target.version.id, { flow: browse, entry: b!.id, saved: true }, c!);
  await act(async () => { board.workspace.contentEvents.notify(alpha.id); });
  const chip = await screen.findByRole('button', { name: /^Purchase, .*Focus this flow/ });
  select('B-v1');
  return { ...board, chip, purchase };
}

const play = () => screen.getByRole('button', { name: 'Play from here' });
const openPlayback = async (source = play()) => {
  await act(async () => { fireEvent.click(source); });
  return within(await screen.findByRole('dialog', { name: alpha.name }));
};
const player = () => document.querySelector<HTMLElement>('[data-player]');
const back = () => fireEvent.click(screen.getByRole('button', { name: 'Back to canvas' }));

it('plays the focused flow at B even when the first match remembers C and B has a different hotspot number', async () => {
  const { chip, navigate, writes } = await sharedScreen();
  const before = writes();
  fireEvent.click(chip);
  expect(document.querySelector('.hq-canvas-focus-banner')?.textContent).toContain('Hotspot order from Start 3 of 3 · Saved order 2 of 3');
  expect(node('B-v1').getAttribute('aria-description')).toContain('Purchase, Hotspot order from Start 3 of 3 · Saved order 2 of 3');
  const opener = play();
  act(() => opener.focus());
  await openPlayback(opener);
  await waitFor(() => expect(player()?.dataset.player).toBe('purchase'));
  expect(player()?.dataset.current).toBe('pay');
  expect(player()?.querySelector('[data-player-position]')?.getAttribute('data-player-position')).toBe('2');
  expect(screen.queryByRole('button', { name: /Resume at step/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(player()?.dataset.current).toBe('step-3');
  back();
  await waitFor(() => expect(document.activeElement).toBe(opener));
  expect(chip.getAttribute('aria-pressed')).toBe('true');
  expect(node('B-v1').getAttribute('aria-pressed')).toBe('true');
  await openPlayback();
  const resume = await screen.findByRole('button', { name: 'Resume at step 3' });
  expect(player()?.dataset.current).toBe('pay');
  fireEvent.click(resume);
  expect(player()?.dataset.current).toBe('step-3');
  back();
  fireEvent.keyDown(node('B-v1'), { key: 'Escape' });
  await openPlayback();
  const picker = await screen.findByRole('combobox', { name: 'Play in flow' });
  expect(player()).toBeNull();
  const browse = screen.getByRole<HTMLOptionElement>('option', { name: 'Browse · 3 steps' });
  fireEvent.change(picker, { target: { value: browse.value } });
  await waitFor(() => expect(player()?.dataset.player).toBe('browse'));
  expect(player()?.dataset.current).toBe('step-2');
  expect(navigate).not.toHaveBeenCalled();
  expect(writes()).toEqual(before);
});

it('refuses a different version and a flow edited outside the cached board, without playing another match', async () => {
  const { chip, repository, purchase, navigate } = await sharedScreen();
  fireEvent.click(chip);
  select('B-v2');
  const warning = await openPlayback();
  await warning.findByText('The focused flow can’t play this version');
  expect(player()).toBeNull();
  expect(screen.queryByText('Save as flow')).toBeNull();
  back();
  select('B-v1');
  await repository.save({ ...purchase, title: 'Revised' }, 1);
  await openPlayback();
  await screen.findByText('This saved flow is no longer available as shown');
  expect(player()).toBeNull();
  expect(navigate).not.toHaveBeenCalled();
});

it('keeps a missing focus explicit across a project refresh until the user leaves it', async () => {
  const { chip, repository, purchase, workspace } = await sharedScreen();
  fireEvent.click(chip);
  await repository.save({ ...purchase, projectId: projectId(beta.id) }, 1);
  await act(async () => { workspace.contentEvents.notify(alpha.id); });
  await screen.findByText('“Purchase” is unavailable.');
  const warning = await openPlayback();
  await warning.findByText('The focused flow can’t play this version');
  expect(player()).toBeNull();
  back();
  fireEvent.click(screen.getByRole('button', { name: 'Leave focus' }));
  await openPlayback();
  await waitFor(() => expect(player()?.dataset.player).toBe('browse'));
  expect(player()?.dataset.current).toBe('step-2');
});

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
