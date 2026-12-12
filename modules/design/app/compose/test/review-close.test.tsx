// @vitest-environment happy-dom
import { webcrypto } from 'node:crypto';
import { useEffect } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { CatalogEntry } from '@hq/contracts/catalog';
import { createToastStore, ToastStoreProvider, ToastViewport } from '@hq/ui';
import type { AnnotationController } from '../../../annotations/src/controller.ts';
import { createBridgedWorkspace } from '../bridged-workspace.ts';
import { reviewDraftFor, type ReviewDraftStore } from '../interactive-drafts.ts';
import { ReviewCloseBoundary, useProtectComments, useProtectLiveDrafts } from '../ReviewCloseBoundary.tsx';
import type { InteractiveCatalogItem } from '../runtime-ports.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { alpha, durableFixture, png, saveVersion } from './content-fixtures.ts';

beforeEach(() => { vi.stubGlobal('crypto', webcrypto); });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const item: InteractiveCatalogItem = {
  entry: {
    sourceProjectId: 'a'.repeat(64) as CatalogEntry['sourceProjectId'], hostId: 'host' as CatalogEntry['hostId'],
    rootId: 'root' as CatalogEntry['rootId'], displayName: 'Website', relativePath: 'site', revision: 'r1',
    repoIdentity: { localOnly: true }, previews: [],
    metadata: { experienceKind: 'website', launchStatus: 'available', launchUrl: 'https://example.com/plans' },
  },
  freshness: 'fresh', hostLabel: 'Fixture',
};
const version = 'capture-' + 'a'.repeat(64);
const proposal = { kind: 'proposal', version, text: 'Change the title', excluded: [], pending: false } as const;

function Review({ notes, live }: { notes?: AnnotationController; live?: ReviewDraftStore }) {
  useProtectComments(notes ?? null);
  useProtectLiveDrafts(live ?? null);
  useEffect(() => notes?.autosave(), [notes]);
  return null;
}

function desktop(children: React.ReactNode) {
  const toast = createToastStore();
  const shell = (content: React.ReactNode) => <ToastStoreProvider store={toast}>
    <ReviewCloseBoundary>{content}</ReviewCloseBoundary>
    <ToastViewport />
  </ToastStoreProvider>;
  const view = render(shell(children));
  return (next: React.ReactNode) => view.rerender(shell(next));
}

function vetoed() {
  const event = new Event('beforeunload', { cancelable: true });
  act(() => { window.dispatchEvent(event); });
  return event.defaultPrevented;
}

async function savedNote() {
  const f = durableFixture();
  await saveVersion(f, alpha, { id: 'v1', digest: f.store(png(1)) });
  const { controller } = (await f.workspace.annotationSessionFor(alpha, { selection: 'v1' }))!;
  controller.selectTool('comment');
  controller.draw('comment', [{ x: 10, y: 12 }], 'Initial note');
  await controller.save();
  const { id } = controller.snapshot.editor.document.annotations[0]!;
  return { f, id, controller };
}

it('holds Quit before the keystroke timer and reopens the last note after leaving both review views', async () => {
  const { f, controller, id } = await savedNote();
  const show = desktop(<><Review notes={controller} /><Review notes={controller} /></>);
  const group = Symbol();
  controller.setNote(id, 'An edit', group);
  controller.setNote(id, 'Last character ✓', group);
  expect(controller.snapshot.save).toBe('dirty');
  expect(vetoed()).toBe(true);
  show(<p>Work</p>);
  await screen.findByText('Screen comments saved');
  expect(vetoed()).toBe(false);
  const reopened = await createBridgedWorkspace(f.documents).annotationSessionFor(alpha, { selection: 'v1' });
  expect(reopened?.controller.snapshot.editor.document.annotations).toMatchObject([{ id, note: 'Last character ✓' }]);
  expect(f.double.documents.get('design/annotations/v1')?.revision).toBe(2);
});

it('holds through a suspended live write, another edit and unmount, then reopens exact unsent text', async () => {
  const f = durableFixture();
  const open = () => reviewDraftFor(createDesignWorkspace(f.documents), item);
  const live = open();
  const show = desktop(<Review live={live} />);
  await waitFor(() => expect(live.snapshot().status).toBe('ready'));
  const write = Promise.withResolvers<void>();
  const call = f.double.transport.call;
  f.double.transport.call = async (route, params) => {
    if (route === 'doc.put') await write.promise;
    return call(route, params);
  };
  live.set(proposal);
  expect(vetoed()).toBe(true);
  const final = { ...proposal, text: 'Revised while saving' };
  const comment = { kind: 'comment', version, tool: 'label', points: [{ x: 12, y: 25 }], text: 'Spacing', pending: false } as const;
  live.set(final);
  live.set(comment);
  live.nextNote('Use this for Pick');
  show(<p>Work</p>);
  expect(vetoed()).toBe(true);
  await act(async () => { write.resolve(); await live.flush(); });
  await screen.findByText('Live review saved');
  expect(vetoed()).toBe(false);
  const reopened = open();
  show(<Review live={reopened} />);
  await waitFor(() => expect(reopened.snapshot().status).toBe('saved'));
  expect(reopened.snapshot()).toMatchObject({ entries: [final, comment], nextNote: 'Use this for Pick' });
  expect([...f.double.documents.keys()].some(key => key.startsWith('design/requests/'))).toBe(false);
});

it('offers local text on refusal without retrying, and an explicit retry can still save it', async () => {
  const f = durableFixture();
  const live = reviewDraftFor(createDesignWorkspace(f.documents), item);
  const show = desktop(<Review live={live} />);
  await waitFor(() => expect(live.snapshot().status).toBe('ready'));
  f.fail(route => route === 'doc.put' ? { ok: false, kind: 'read-only' } : undefined);
  live.set(proposal);
  show(null);
  await live.flush();
  expect(live.snapshot().status).toBe('refused');
  expect(vetoed()).toBe(true);
  expect(screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Local review text' }).value).toContain(proposal.text);
  fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }));
  expect(f.double.calls.filter(call => call.route === 'doc.put')).toHaveLength(1);
  f.fail(null);
  await live.retry();
  expect(live.snapshot().status).toBe('saved');
  expect(vetoed()).toBe(false);
});

it('allows only one reviewed close for the exact stopped edit and never replaces another window’s note', async () => {
  const { f, controller, id } = await savedNote();
  const other = await createBridgedWorkspace(f.documents).annotationSessionFor(alpha, { selection: 'v1' });
  other!.controller.setNote(id, 'Saved in the other window');
  await other!.controller.save();
  desktop(<Review notes={controller} />);
  controller.setNote(id, 'Copy this edit', Symbol());
  expect(vetoed()).toBe(true);
  await screen.findByRole('dialog', { name: 'Review unsaved edits' });
  const allow = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Allow close without saving' });
  expect(allow().disabled).toBe(true);
  function confirm() {
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(allow());
  }
  confirm();
  controller.setNote(id, 'A later local edit');
  expect(vetoed()).toBe(true);
  expect(screen.getByRole<HTMLTextAreaElement>('textbox').value).toContain('A later local edit');
  confirm();
  expect(vetoed()).toBe(false);
  expect(vetoed()).toBe(true);
  const reopened = await createBridgedWorkspace(f.documents).annotationSessionFor(alpha, { selection: 'v1' });
  expect(reopened?.controller.snapshot.editor.document.annotations[0]?.note).toBe('Saved in the other window');
});

it('never vetoes for the session-only example or an unavailable initial read', async () => {
  const f = durableFixture();
  const memory = reviewDraftFor(createDesignWorkspace(null), item);
  const show = desktop(<Review live={memory} />);
  memory.set(proposal);
  expect(memory.snapshot().status).toBe('memory');
  expect(vetoed()).toBe(false);
  f.fail(() => ({ ok: false, kind: 'unavailable' }));
  const empty = reviewDraftFor(createDesignWorkspace(f.documents), item);
  show(<Review live={empty} />);
  await waitFor(() => expect(empty.snapshot().status).toBe('unavailable'));
  expect(vetoed()).toBe(false);
});
