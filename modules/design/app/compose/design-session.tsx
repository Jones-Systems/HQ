/**
 * Which workspace Design shows: the owner's (durable) or the session-only sample.
 *
 * The sample opens when the owner chooses it, and on its own only when their workspace has no project at all, so a
 * first visit shows a populated board instead of a blank one. It is always labelled, it is dropped by "Leave sample"
 * or when the app closes, and it never writes to the owner's store. Leaving it is remembered for the session, so an
 * empty workspace does not pull the owner back in.
 */
import { createContext, Fragment, Suspense, use, useContext, useSyncExternalStore, type ReactNode } from 'react';
import { createProjectsStorage, type WorkspaceRecords } from '../storage/index.ts';
import { createProvisionalLocalRegistry } from '../../projects/src/registry.ts';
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
  /** Returns to the owner's workspace and remembers the choice for this session. */
  leaveSample(): void;
  /** Resolves once the first mode is known (empty workspaces open the sample). */
  readonly decided: Promise<DesignSessionMode>;
  /** The sample, built on first use and rebuilt after it was left. */
  sample(): Promise<SampleWorkspace>;
}

/** True only when the registry can be read and holds no project. Any failure keeps the owner's workspace. */
export async function workspaceHasNoProjects(documents: WorkspaceRecords | null): Promise<boolean> {
  if (documents === null) return false;
  try {
    const registry = createProvisionalLocalRegistry({ storage: createProjectsStorage(documents), clock: { now: () => new Date().toISOString() }, ids: { next: () => 'unused' } });
    return (await registry.list()).length === 0;
  } catch {
    return false;
  }
}

export function createDesignSession(options: { readonly documents: WorkspaceRecords | null; readonly build?: () => Promise<SampleWorkspace> }): DesignSession {
  const build = options.build ?? createSampleWorkspace;
  let mode: DesignSessionMode = 'durable';
  let sample: Promise<SampleWorkspace> | null = null;
  let left = false;
  const listeners = new Set<() => void>();
  const emit = () => { for (const listener of [...listeners]) listener(); };
  const enter = () => {
    if (mode === 'sample') return;
    sample ??= build();
    mode = 'sample';
    emit();
  };
  let decided: Promise<DesignSessionMode> | undefined;
  const decide = () => decided ??= workspaceHasNoProjects(options.documents).then((empty) => {
    if (empty && !left && mode === 'durable') enter();
    return mode;
  });
  return {
    mode: () => mode,
    subscribe(listener) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    enterSample() { left = false; enter(); },
    leaveSample() {
      left = true;
      if (mode === 'durable') return;
      mode = 'durable';
      sample = null;
      emit();
    },
    get decided() { return decide(); },
    sample() { sample ??= build(); return sample; },
  };
}

const unavailable: DesignSession = {
  mode: () => 'durable', subscribe: () => () => {}, enterSample() {}, leaveSample() {},
  decided: Promise.resolve('durable'), sample: () => Promise.reject(new Error('No sample workspace in this composition')),
};
export const DesignSessionContext = createContext<DesignSession>(unavailable);

/** The session's mode and its two switches. `canSample` is false where no composition provides one. */
export function useDesignSession() {
  const session = useContext(DesignSessionContext);
  const mode = useSyncExternalStore(session.subscribe, session.mode, session.mode);
  return { mode, canSample: session !== unavailable, enterSample: session.enterSample, leaveSample: session.leaveSample };
}

function Decided({ session, durable, children }: { readonly session: DesignSession; readonly durable: DesignWorkspace; readonly children?: ReactNode }) {
  use(session.decided);
  const mode = useSyncExternalStore(session.subscribe, session.mode, session.mode);
  return <Fragment key={mode}>{mode === 'sample'
    ? <Suspense fallback={<p role="status" className="hqd-session-wait">Opening the sample workspace…</p>}><Sample session={session}>{children}</Sample></Suspense>
    : <DesignWorkspaceContext.Provider value={durable}>{children}</DesignWorkspaceContext.Provider>}</Fragment>;
}

function Sample({ session, children }: { readonly session: DesignSession; readonly children?: ReactNode }) {
  const { workspace } = use(session.sample());
  return <DesignWorkspaceContext.Provider value={workspace}>{children}</DesignWorkspaceContext.Provider>;
}

export function DesignSessionProvider({ session, durable, children }: { readonly session: DesignSession; readonly durable: DesignWorkspace; readonly children?: ReactNode }) {
  return <DesignSessionContext.Provider value={session}>
    <Suspense fallback={<p role="status" className="hqd-session-wait">Opening Design…</p>}><Decided session={session} durable={durable}>{children}</Decided></Suspense>
  </DesignSessionContext.Provider>;
}
