import { useEffect, useRef } from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { parseProjectContext, type ModulePort } from '@hq/contracts';
import { isTypingControl, shouldUndo, WorkDomain, workSession, workUndoHandler } from '..';
import { fixedNow, installPlanner, uninstallPlanner, type RecordedPlanner } from './support';

/**
 * RW-8 and ac.work-domain.001: the planning views handle Ctrl/⌘+Z themselves and mark it handled; the Work-level
 * handler around them skips handled events and typing controls, so one keypress consumes exactly one undo entry.
 */

const CONTEXT = parseProjectContext({ id: 'undo-project', name: 'Undo fixture project' })!;
let recorded: RecordedPlanner;

beforeEach(() => {
  ({ recorded } = installPlanner());
});

afterEach(() => {
  cleanup();
  uninstallPlanner();
});

function port(destination: string): ModulePort {
  return { context: CONTEXT, destination, appearance: 'light', desktop: { platform: 'browser', versions: { electron: null } }, navigate: () => {} };
}

const session = () => workSession(CONTEXT.id);
const undoWrites = () => recorded.writes().length;

/** Two recorded moves, so the undo stack holds two entries. */
async function twoMoves() {
  await act(async () => {
    await session().store.move('ex-bread', 'active', { place: 'top' });
    await session().store.move('ex-bike', 'next', { place: 'top' });
  });
  expect(session().store.getState().undo).toHaveLength(2);
  return recorded.writes().length;
}

async function settle() {
  // Let any second, wrongly dispatched undo reach the port before counting.
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
}

const keys = userEvent.setup();

describe('Work-level Ctrl/⌘+Z', () => {
  it('consumes exactly one undo entry for one keypress inside the nested PlanningViews', async () => {
    const { container } = render(<WorkDomain {...port('list')} now={fixedNow} />);
    await waitFor(() => expect(container.querySelector('.wv')).not.toBeNull());
    const link = within(container.querySelector<HTMLElement>('.wv')!).getByText('Learn three bread recipes').closest('button')!;
    const before = await twoMoves();
    expect(link.closest('.wv')).not.toBeNull();

    link.focus();
    await keys.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(session().store.getState().undo).toHaveLength(1));
    await settle();

    expect(session().store.getState().undo).toHaveLength(1);
    expect(recorded.writes().slice(before).map((call) => [call.method, call.args[0]])).toStrictEqual([['move', 'ex-bike']]);
    expect(recorded.execution()).toHaveLength(0);
  });

  it('consumes exactly one entry for ⌘+Z outside the views, through the Work-level handler', async () => {
    const { container } = render(<WorkDomain {...port('list')} now={fixedNow} />);
    await waitFor(() => expect(container.querySelector('.wv')).not.toBeNull());
    const before = await twoMoves();

    within(container.querySelector<HTMLElement>('nav[aria-label="Work"]')!).getByRole('button', { name: 'List' }).focus();
    await keys.keyboard('{Meta>}z{/Meta}');
    await waitFor(() => expect(session().store.getState().undo).toHaveLength(1));
    await settle();

    expect(recorded.writes().slice(before).map((call) => call.method)).toStrictEqual(['move']);
    expect(await waitFor(() => within(document.querySelector<HTMLElement>('.hq-toast-list')!).getByRole('group', { name: /^Undone:/u }))).toBeTruthy();
  });

  it('consumes exactly one entry on the Board, whose cards leave Ctrl/⌘+Z to the domain', async () => {
    const { container } = render(<WorkDomain {...port('home')} now={fixedNow} />);
    await waitFor(() => expect(container.querySelector('[data-card-id="ex-shed-paint"]')).not.toBeNull());
    const before = await twoMoves();

    container.querySelector<HTMLElement>('[data-card-id="ex-shed-paint"]')!.focus();
    await keys.keyboard('{Control>}z{/Control}');
    await waitFor(() => expect(session().store.getState().undo).toHaveLength(1));
    await settle();
    expect(recorded.writes().length - before).toBe(1);
  });

  it('leaves Ctrl/⌘+Z to typing controls: capture input, filter select and detail title', async () => {
    const { container } = render(<WorkDomain {...port('item/ex-shed-paint')} now={fixedNow} />);
    await waitFor(() => expect(container.querySelector('.wd-detail-host')).not.toBeNull());
    const before = await twoMoves();
    const filterGroup = container.querySelector<HTMLElement>('[role="group"][aria-label="Filter planning"]')!;
    fireEvent.click(within(filterGroup).getByRole('button', { name: 'Filters' }));

    for (const target of [
      within(container.querySelector<HTMLElement>('.wd-topbar')!).getByLabelText('Capture to Inbox'),
      within(filterGroup).getByLabelText('Kind'),
      within(container.querySelector<HTMLElement>('.wd-detail-host')!).getByRole('textbox', { name: 'Card title' }),
    ]) {
      target.focus();
      await keys.keyboard('{Control>}z{/Control}');
    }
    await settle();
    expect(session().store.getState().undo).toHaveLength(2);
    expect(undoWrites()).toBe(before);
  });
});

describe('the outer handler in isolation', () => {
  function Harness({ inner }: { inner: 'react' | 'native' | 'editable' | 'plain' }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
      const el = ref.current;
      if (inner !== 'native' || !el) return;
      const mark = (event: KeyboardEvent) => event.preventDefault();
      el.addEventListener('keydown', mark);
      return () => el.removeEventListener('keydown', mark);
    }, [inner]);
    const s = session();
    return (
      <div onKeyDown={workUndoHandler(s.store, s.feedback)}>
        <div
          ref={ref}
          tabIndex={0}
          data-testid="inner"
          contentEditable={inner === 'editable' ? true : undefined}
          suppressContentEditableWarning
          onKeyDown={inner === 'react' ? (event) => event.preventDefault() : undefined}
        >
          inner
        </div>
      </div>
    );
  }

  async function press(inner: 'react' | 'native' | 'editable' | 'plain') {
    await act(() => session().store.load());
    const before = await twoMoves();
    render(<Harness inner={inner} />);
    screen.getByTestId('inner').focus();
    await keys.keyboard('{Control>}z{/Control}');
    await settle();
    return { consumed: 2 - session().store.getState().undo.length, writes: recorded.writes().length - before };
  }

  it('undoes once for a plain focused element', async () => {
    expect(await press('plain')).toStrictEqual({ consumed: 1, writes: 1 });
  });

  it('skips an event an inner React handler marked handled', async () => {
    expect(await press('react')).toStrictEqual({ consumed: 0, writes: 0 });
  });

  it('skips an event an inner native listener marked handled', async () => {
    expect(await press('native')).toStrictEqual({ consumed: 0, writes: 0 });
  });

  it('skips contenteditable content', async () => {
    expect(await press('editable')).toStrictEqual({ consumed: 0, writes: 0 });
  });

  it('classifies typing controls and undo keys', () => {
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    const child = document.createElement('span');
    editable.append(child);
    const off = document.createElement('div');
    off.setAttribute('contenteditable', 'false');
    for (const el of [document.createElement('input'), document.createElement('textarea'), document.createElement('select'), editable, child]) {
      expect(isTypingControl(el)).toBe(true);
    }
    for (const el of [document.createElement('button'), document.createElement('div'), off, null]) {
      expect(isTypingControl(el)).toBe(false);
    }
    const event = (init: Partial<Record<'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'repeat', boolean>> & { key: string }) => ({
      ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...init,
      target: document.createElement('button'), isDefaultPrevented: () => false, nativeEvent: { defaultPrevented: false },
    }) as unknown as Parameters<typeof shouldUndo>[0];
    expect(shouldUndo(event({ key: 'z', ctrlKey: true }))).toBe(true);
    expect(shouldUndo(event({ key: 'Z', metaKey: true }))).toBe(true);
    expect(shouldUndo(event({ key: 'z', metaKey: true, repeat: true }))).toBe(false);
    const inDialog = event({ key: 'z', ctrlKey: true });
    document.createElement('dialog').append(inDialog.target as Node);
    expect(shouldUndo(inDialog)).toBe(false);
    expect(shouldUndo(event({ key: 'z', ctrlKey: true, shiftKey: true }))).toBe(false);
    expect(shouldUndo(event({ key: 'z', ctrlKey: true, altKey: true }))).toBe(false);
    expect(shouldUndo(event({ key: 'z' }))).toBe(false);
  });
});
