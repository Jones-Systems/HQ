// Failing reproductions for the renderer area (phase 1). Not for commit as is.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, createEvent, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { Dialog } from '@hq/ui';

const late: { navigate?: (to: string) => void } = {};
let wikiThrows = false;
vi.mock('./modules', () => ({
  designReferenceReads: { list: vi.fn(async () => []), read: vi.fn(async () => ({ status: 'unavailable' as const })) },
  DOMAIN_LABELS: { design: 'Design', social: 'Social', work: 'Work', wiki: 'Wiki' },
  MODULES: {
    design: ({ navigate }: { navigate: (to: string) => void }) => { late.navigate = navigate; return <DesignStub />; },
    work: () => <div>Work stub</div>, social: () => <div>Social stub</div>, wiki: () => { if (wikiThrows) throw Error('wiki broke'); return <div>Wiki stub</div>; },
  },
  MODULE_PRESENTATION: { design: 'fill' },
}));
function DesignStub() {
  const [open, setOpen] = useState(false);
  return <div><input aria-label="Design draft" /><button onClick={() => setOpen(true)}>Open dialog</button>
    <Dialog open={open} title="Module dialog" onClose={() => setOpen(false)}><input aria-label="Dialog field" /></Dialog></div>;
}
import { App } from './App';
beforeEach(() => {
  window.localStorage.clear();
  window.matchMedia = vi.fn().mockReturnValue({ matches: false, addEventListener() {}, removeEventListener() {} });
});
afterEach(cleanup);
const settings = () => screen.queryByRole('region', { name: 'Settings page' });
const domains = () => within(document.querySelector<HTMLElement>('nav[aria-label="Domains"]')!);

it('A: pressing Ctrl+, again inside Settings still returns focus to where Settings was opened from', () => {
  render(<App />);
  const draft = screen.getByRole('textbox', { name: 'Design draft' }); draft.focus();
  fireEvent.keyDown(draft, { key: ',', ctrlKey: true });
  expect(settings()).toBeTruthy();
  fireEvent.keyDown(document.activeElement!, { key: ',', ctrlKey: true });
  fireEvent.click(screen.getByRole('button', { name: 'Back to Design' }));
  expect(settings()).toBeNull();
  expect(document.activeElement).toBe(draft);
});

it('A0 control: one Ctrl+, returns focus', () => {
  render(<App />);
  const draft = screen.getByRole('textbox', { name: 'Design draft' }); draft.focus();
  fireEvent.keyDown(draft, { key: ',', ctrlKey: true });
  fireEvent.click(screen.getByRole('button', { name: 'Back to Design' }));
  expect(document.activeElement).toBe(draft);
});

it('B: a navigate call from a module that is no longer on screen does not pull the user back', () => {
  render(<App />);
  const stale = late.navigate!;
  fireEvent.click(domains().getByRole('button', { name: 'Work' }));
  expect(screen.getByText('Work stub')).toBeTruthy();
  act(() => stale('projects'));
  expect(screen.queryByText('Work stub')).toBeTruthy();
});

it('D: Escape that ends an IME composition does not close a dialog', () => {
  render(<App />);
  fireEvent.click(screen.getByRole('button', { name: 'Open dialog' }));
  const field = screen.getByRole('textbox', { name: 'Dialog field' });
  const event = createEvent.keyDown(field, { key: 'Escape', isComposing: true, keyCode: 229 });
  fireEvent(field, event);
  expect(screen.getByRole('dialog', { name: 'Module dialog' }).closest('[inert]')).toBeNull();
  expect(document.activeElement).toBe(field);
});

it('E: a module that throws keeps the rail usable', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  wikiThrows = true;
  try {
    render(<App />);
    fireEvent.click(domains().getByRole('button', { name: 'Wiki' }));
    expect(domains().getByRole('button', { name: 'Work' })).toBeTruthy();
    fireEvent.click(domains().getByRole('button', { name: 'Work' }));
    expect(screen.getByText('Work stub')).toBeTruthy();
  } finally { wikiThrows = false; }
});
