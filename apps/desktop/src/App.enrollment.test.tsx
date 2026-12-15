import { webcrypto } from 'node:crypto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { createDesignComposition } from '../../../modules/design/app/index.ts';
import { createBridgedWorkspace } from '../../../modules/design/app/compose/bridged-workspace.ts';
import { projectRegistry, registerProject } from '../../../modules/design/app/compose/screen-versions.ts';
import { enrollmentFixture } from './enrollment-fixture';
import { selectDesktopProject } from './interactive-runtime';

let host: Awaited<ReturnType<typeof enrollmentFixture>>;
let App: typeof import('./App').App;
const changes = vi.fn();
beforeAll(async () => {
  window.localStorage.clear();
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  host = await enrollmentFixture();
  // Desktop binds storage at import. Attach the manual source port before render, without arming its background timer.
  vi.stubGlobal('hqServices', { design: host.design });
  App = (await import('./App')).App;
  vi.stubGlobal('hqServices', { design: host.design, sources: host.sources, preview: host.preview });
  window.addEventListener('hq-sources-changed', changes);
});

afterAll(() => {
  cleanup();
  window.removeEventListener('hq-sources-changed', changes);
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const FAST = { interval: 5 };
const scope = (selector: string) => document.querySelector<HTMLElement>(selector) ?? document.body;

async function press(name: string | RegExp, container?: HTMLElement) {
  const button = await waitFor(() => {
    const control = within(container ?? document.body).getByRole<HTMLButtonElement>('button', { name });
    expect(control.disabled).toBe(false);
    expect(control.getAttribute('aria-disabled')).not.toBe('true');
    return control;
  }, FAST);
  await act(async () => { fireEvent.click(button); });
}

async function projectSettings() {
  await press('Settings', scope('aside[aria-label="HQ navigation"]'));
  await press('Projects & Jones', scope('nav[aria-label="Settings categories"]'));
}

it('binds only the chosen same-title gallery source and reopens its saved image offline after removal', async () => {
  const { records, south } = host;
  const decoy = await registerProject(records, 'old-harbor', 'Harbor');
  const chosen = await registerProject(records, 'field-notes', 'Field notes');

  await act(async () => { render(<App />); });
  const main = () => scope('main');
  const gallery = await within(main()).findByRole('region', { name: 'Project gallery' }, FAST);
  const northCard = 'Harbor on North coast, read-only source entry';
  const southCard = 'Harbor on South coast, read-only source entry';
  await within(gallery).findByRole('button', { name: northCard }, FAST);
  expect(within(gallery).queryByLabelText(southCard)).toBeNull();

  await projectSettings();
  const settings = () => scope('[role="region"][aria-label="Settings page"]');
  await press('Enroll a gallery…', settings());
  fireEvent.change(within(settings()).getByLabelText('Gallery label'), { target: { value: south.status.label } });
  fireEvent.change(within(settings()).getByLabelText('Gallery base URL'), { target: { value: south.baseUrl } });
  await press('Enroll gallery', settings());
  await within(gallery).findByLabelText(southCard, undefined, FAST);
  expect(changes).toHaveBeenCalledTimes(1);
  expect(gallery.closest('main')?.hidden).toBe(true);
  await press('Back to Design', scope('header[aria-label="HQ workspace"]'));
  expect(within(main()).getByRole('region', { name: 'Project gallery' })).toBe(gallery);
  expect(within(gallery).getByRole('button', { name: northCard })).toBeTruthy();
  fireEvent.click(within(gallery).getByRole('button', { name: southCard }));
  const details = within(main()).getByRole('region', { name: 'Harbor source details' });
  expect(within(details).getByText('south-v1', { selector: 'code' })).toBeTruthy();
  expect(within(details).getByText('Revision').nextElementSibling?.textContent).toBe('south-v1');

  const picker = await within(main()).findByRole<HTMLSelectElement>('combobox', { name: 'Interactive source project' }, FAST);
  const group = await within(picker).findByRole('group', { name: 'South coast' }, FAST);
  const source = within(group).getByRole<HTMLOptionElement>('option', { name: /^Harbor · Website/ });
  await waitFor(() => expect(picker.disabled).toBe(false), FAST);
  await act(async () => { fireEvent.change(picker, { target: { value: source.value } }); });
  const destination = await within(main()).findByRole<HTMLSelectElement>('combobox', { name: 'Save captures to' }, FAST);
  await waitFor(() => expect(destination.disabled).toBe(false), FAST);
  expect(destination.value).toBe('');
  const target = within(destination).getByRole<HTMLOptionElement>('option', { name: chosen.name });
  fireEvent.change(destination, { target: { value: target.value } });
  expect(within(main()).getByRole<HTMLButtonElement>('button', { name: 'Open live preview' }).disabled).toBe(true);
  expect(await within(details).findByText('Apply or cancel the capture destination change first.', undefined, FAST)).toBeTruthy();
  expect(within(details).queryByRole('button', { name: /^Open website/i })).toBeNull();
  expect(await records.getDocument('design/projects/source-bindings')).toBeNull();
  await press('Link project', main());
  await within(main()).findByRole('button', { name: 'Unlink project' }, FAST);
  const { hostId, rootId, sourceProjectId } = south.item.entry;
  expect(await records.getDocument('design/projects/source-bindings')).toMatchObject({
    revision: 1, value: { links: [{ hostId, rootId, sourceProjectId, projectId: chosen.id }] },
  });
  expect(host.launches).toEqual([]);

  await press('Open live preview', main());
  const review = await within(main()).findByRole('complementary', { name: 'Review' }, FAST);
  expect(host.launches).toEqual([south.launchUrl]);
  expect(review.textContent).toContain('Saving captures to Field notes.');
  expect(host.captures).toEqual([]);
  await press('Capture', main());
  await within(review).findByRole('img', { name: 'Capture of /harbor#today' }, FAST);
  expect(host.captures).toEqual([{ sessionId: 'coast-preview', expectedGeneration: 1 }]);
  await press('Close preview', main());
  await projectSettings();
  await press('Remove enrollment for South coast', settings());
  await press('Remove enrollment', settings());
  await press('Back to Design', scope('header[aria-label="HQ workspace"]'));
  await within(main()).findByText(/Saved preview unavailable/, undefined, FAST);
  expect(changes).toHaveBeenCalledTimes(2);
  await within(gallery).findByRole('button', { name: northCard }, FAST);
  expect(within(gallery).queryByLabelText(southCard)).toBeNull();
  cleanup();

  // A new Design composition must recover the original from storage with both live capabilities offline.
  const { MODULES } = await import('./modules');
  vi.stubGlobal('hqServices', { design: host.design });
  const offlinePreview = vi.fn(async () => ({ ok: false as const, kind: 'unavailable' as const }));
  const restarted = createDesignComposition({
    sources: { async list() { throw Error('Offline'); } }, preview: { call: offlinePreview }, onSelectProject: selectDesktopProject,
  }, { projectFirst: true });
  await act(async () => { render(<App modules={{ ...MODULES, design: restarted.designDomain.Component }} />); });
  await within(main()).findByText(/Couldn’t read preview sources/, undefined, FAST);
  const reopened = await within(main()).findByRole('region', { name: 'Project gallery' }, FAST);
  fireEvent.click(await within(reopened).findByRole('button', { name: chosen.name }, FAST));
  await press(/^Field notes, version 1: Live capture \/harbor,/, main());
  await press('Annotate', main());
  const dialog = await screen.findByRole('dialog', { name: 'Review Field notes · v1' }, FAST);
  const capture = await within(dialog).findByLabelText('Saved capture', undefined, FAST);
  expect(capture.querySelector('img')?.getAttribute('src')).toBe(host.image);
  expect(within(dialog).getByText('south-v1', { selector: 'dd' })).toBeTruthy();
  expect(within(dialog).getByText(host.digest, { selector: 'dd' })).toBeTruthy();

  const reader = createBridgedWorkspace(records);
  expect((await reader.contentFor(chosen)).content).toMatchObject({
    links: [{ sourceProjectId, observedRevision: 'south-v1' }],
    versions: [{ capture: { route: '/harbor#today', captureDigest: host.digest }, thumbnail: { digest: host.digest } }],
  });
  expect((await reader.contentFor(decoy)).content.versions).toEqual([]);
  expect(await projectRegistry(records).list()).toHaveLength(2);
  expect(host.launches).toEqual([south.launchUrl]);
  expect(offlinePreview).not.toHaveBeenCalled();
});
