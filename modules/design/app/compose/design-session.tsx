import { createContext, Fragment, use, useContext, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { Opening } from '../../ui/src/view/Opening.tsx';
import { DesignWorkspaceContext } from './workspace-context.tsx';
import { createSampleWorkspace, type SampleWorkspace } from './sample/index.ts';
import type { DesignWorkspace } from './workspace.ts';

export type DesignSessionMode = 'durable' | 'sample';

export interface DesignSession {
  /** What the next render shows. */
  mode(): DesignSessionMode;
  subscribe(listener: () => void): () => void;
  /** Opens the sample workspace. A no-op while it is already open. */
  enterSample(): void;
  /** Returns to the real workspace and discards this sample. */
  leaveSample(): void;
  /** The sample, built on first use and rebuilt after it was left. */
  sample(): Promise<SampleWorkspace>;
}

/** Start on the real workspace even when its gallery is empty. A source may be available before the first save. */
export function createDesignSession({ build = createSampleWorkspace }: { readonly build?: () => Promise<SampleWorkspace> } = {}): DesignSession {
  let mode: DesignSessionMode = 'durable';
  let sample: Promise<SampleWorkspace> | null = null;
  const listeners = new Set<() => void>();
  const emit = () => { for (const listener of [...listeners]) listener(); };
  const enter = () => {
    if (mode === 'sample') return;
    sample ??= build();
    mode = 'sample';
    emit();
  };
  return {
    mode: () => mode,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    enterSample: enter,
    leaveSample() {
      if (mode === 'durable') return;
      mode = 'durable';
      sample = null;
      emit();
    },
    sample() { sample ??= build(); return sample; },
  };
}

const unavailable: DesignSession = {
  mode: () => 'durable', subscribe: () => () => {}, enterSample() {}, leaveSample() {},
  sample: () => Promise.reject(new Error('No sample workspace in this composition')),
};
export const DesignSessionContext = createContext<DesignSession>(unavailable);

/** The session's mode and its two switches. `canSample` is false where no composition provides one. */
export function useDesignSession() {
  const session = useContext(DesignSessionContext);
  const mode = useSyncExternalStore(session.subscribe, session.mode, session.mode);
  return { mode, canSample: session !== unavailable, enterSample: session.enterSample, leaveSample: session.leaveSample };
}

function WorkspaceSwitch({ session, durable, children }: { readonly session: DesignSession; readonly durable: DesignWorkspace; readonly children?: ReactNode }) {
  const mode = useSyncExternalStore(session.subscribe, session.mode, session.mode);
  const library = mode === 'durable' ? durable.screenLibrary : null;
  useEffect(() => {
    if (!library) return;
    let last = 0;
    const refresh = () => {
      if (document.hidden || library.snapshot().busy || Date.now() - last < 30_000) return;
      last = Date.now();
      void library.refresh();
    };
    refresh();
    const interval = window.setInterval(() => {
      if (library.snapshot().folders.length) refresh();
    }, 5 * 60_000);
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, [library]);
  return <Fragment key={mode}>{mode === 'sample'
    ? <Opening fallback={<p role="status" className="hqd-session-wait">Opening the sample workspace…</p>}><Sample session={session}>{children}</Sample></Opening>
    : <DesignWorkspaceContext.Provider value={durable}>{children}</DesignWorkspaceContext.Provider>}</Fragment>;
}

function Sample({ session, children }: { readonly session: DesignSession; readonly children?: ReactNode }) {
  const { workspace } = use(session.sample());
  return <DesignWorkspaceContext.Provider value={workspace}>{children}</DesignWorkspaceContext.Provider>;
}

export function DesignSessionProvider({ session, durable, children }: { readonly session: DesignSession; readonly durable: DesignWorkspace; readonly children?: ReactNode }) {
  return <DesignSessionContext.Provider value={session}>
    <WorkspaceSwitch session={session} durable={durable}>{children}</WorkspaceSwitch>
  </DesignSessionContext.Provider>;
}
