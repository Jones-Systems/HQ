import { Suspense } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { webcrypto } from 'node:crypto';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { createDesignWorkspace } from '../workspace.ts';
import { DesignWorkspaceContext } from '../workspace-context.tsx';
import { ImportsView } from '../views/ImportsView.tsx';
import { createBridgeWorkspaceDocuments } from '../bridge-documents.ts';
import { createTransportDouble } from './bridge-double.ts';

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
const props: DesignSectionProps = {
  context: { id: 'rights-example', name: 'Example' }, appearance: 'light', sectionId: 'imports',
  state: { read: () => undefined, write: () => true }, navigate: () => undefined,
  sub: null, subExplicit: false, navigateSub: () => undefined,
  proposeProjectSwitch: () => undefined, onCommand: () => () => undefined,
  surface: (kind) => ({ 'data-hqd-surface': kind, style: { colorScheme: 'normal', filter: 'none', mixBlendMode: 'normal',
    opacity: 1, isolation: 'isolate', forcedColorAdjust: 'none', backgroundColor: 'transparent' } }),
};

const choose = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Choose files…' });

async function chooseFiles() {
  const button = choose();
  // Let the synthetic picker span the view's minimum busy period while the real planner runs.
  vi.useFakeTimers({ toFake: ['Date'] });
  try {
    fireEvent.click(button);
    expect(button.getAttribute('aria-busy')).toBe('true');
    vi.setSystemTime(Date.now() + 450);
    await screen.findByRole('heading', { name: 'Review the import' });
  } finally {
    vi.useRealTimers();
  }
}

it('requires explicit rights and discards a prepared plan when the statement changes', async () => {
  const workspace = createDesignWorkspace(null);
  await act(async () => { render(<DesignWorkspaceContext.Provider value={workspace}>
    <Suspense fallback={<p>Loading</p>}><ImportsView {...props} /></Suspense>
  </DesignWorkspaceContext.Provider>); });
  expect(choose().disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('Rights basis'), { target: { value: 'licensed' } });
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'Example creator' } });
  expect(choose().disabled).toBe(true);
  fireEvent.change(screen.getByLabelText('License (required)'), { target: { value: 'Example license' } });
  expect(choose().disabled).toBe(false);
  await chooseFiles();
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'Another example creator' } });
  await screen.findByRole('heading', { name: 'Choose files to import' });
  await waitFor(() => expect(screen.queryByRole('heading', { name: 'Review the import' })).toBeNull());
});

it.each(['licensed', 'permission', 'public-domain'] as const)('permits an explicit %s statement in bridged presentation', async (basis) => {
  // Compose the real bridged shape over an in-memory transport, replacing only its file-picker fixture.
  const double = createTransportDouble();
  const workspace = createDesignWorkspace(createBridgeWorkspaceDocuments(double.transport));
  if (!workspace.bridged) throw new Error('Expected the bridged presentation');
  const synthetic = createDesignWorkspace(null);
  workspace.importsFor = (context, source) => {
    if (!source) throw new Error('This fixture requires an explicit synthetic source');
    return synthetic.importsFor(context, source);
  };
  await act(async () => { render(<DesignWorkspaceContext.Provider value={workspace}>
    <Suspense fallback={<p>Loading</p>}><ImportsView {...props} /></Suspense>
  </DesignWorkspaceContext.Provider>); });
  expect(choose().disabled).toBe(true);
  expect((screen.getByRole('option', { name: basis === 'public-domain' ? 'Public domain' : basis === 'licensed' ? 'Licensed' : 'Permission' }) as HTMLOptionElement).disabled).toBe(false);
  fireEvent.change(screen.getByLabelText('Rights basis'), { target: { value: basis } });
  fireEvent.change(screen.getByLabelText('Rights holder'), { target: { value: 'Synthetic rights holder' } });
  if (basis === 'licensed') {
    expect(choose().disabled).toBe(true);
    fireEvent.change(screen.getByLabelText('License (required)'), { target: { value: 'Synthetic license' } });
  }
  expect(choose().disabled).toBe(false);
  await chooseFiles();
});
