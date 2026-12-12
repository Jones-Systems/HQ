import { createContext, useContext, useLayoutEffect, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';

/**
 * A command a view contributes to the shell's command palette. The shell owns the palette; views own their commands
 * and register them for as long as they are mounted (`useRegisterCommands`). Registering starts no work: `run` is
 * called only when the user chooses the command.
 */
export interface HostCommand {
  /** Stable, unique id across every scope, for example `design.canvas.fit`. When two scopes register the same id, the command from the scope that was first registered later wins (scopes keep the order of their first registration, and updating a scope does not move it), and it takes the place the id first held. */
  id: string;
  /** What the palette shows and matches. */
  title: string;
  /** Section heading in the palette, for example `Design`. */
  group?: string;
  /** Extra words the palette should match besides the title. */
  keywords?: string[];
  /** Display hint such as `Ctrl+K`; the registry does not bind it. */
  shortcut?: string;
  /** When set the command is shown but cannot run; the palette shows this as the reason. */
  disabledReason?: string;
  run(): void;
}

interface Registration {
  readonly scope: string;
  readonly commands: readonly HostCommand[];
}

interface CommandStore {
  set(scope: string, commands: readonly HostCommand[]): void;
  remove(scope: string): void;
  subscribe(listener: () => void): () => void;
  getSnapshot(): HostCommand[];
}

const EMPTY: HostCommand[] = [];

/** Flattens scopes in the order they were first registered; for a duplicate id the later scope's command wins and takes the first one's place. */
function flatten(registrations: ReadonlyMap<string, Registration>): HostCommand[] {
  const byId = new Map<string, HostCommand>();
  for (const { commands } of registrations.values()) for (const command of commands) byId.set(command.id, command);
  return byId.size === 0 ? EMPTY : [...byId.values()];
}

function createCommandStore(): CommandStore {
  const registrations = new Map<string, Registration>();
  const listeners = new Set<() => void>();
  let snapshot = EMPTY;
  const publish = () => {
    snapshot = flatten(registrations);
    for (const listener of listeners) listener();
  };
  return {
    set(scope, commands) {
      // Re-registering a scope keeps its place in the order.
      registrations.set(scope, { scope, commands });
      publish();
    },
    remove(scope) {
      if (registrations.delete(scope)) publish();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
  };
}

const CommandRegistryContext = createContext<CommandStore | null>(null);

/**
 * Hosts one registry. The shell mounts it once above the palette and every view that registers commands; a nested
 * provider starts a separate, empty registry (useful in tests and isolated windows).
 */
export function CommandRegistryProvider({ children }: { readonly children?: ReactNode }) {
  const store = useMemo(createCommandStore, []);
  return <CommandRegistryContext.Provider value={store}>{children}</CommandRegistryContext.Provider>;
}

/** What a command looks like to the palette: `run` stays the same function while the registering view re-renders. */
function signature(commands: readonly HostCommand[]): string {
  return JSON.stringify(commands.map(({ id, title, group, keywords, shortcut, disabledReason }) => [id, title, group, keywords, shortcut, disabledReason]));
}

/**
 * Registers `commands` under `scope` while the calling component is mounted. Changing them updates the registry,
 * and unmounting (or changing `scope`) removes them. Pass a fresh array every render if you like: the registry only
 * republishes when what the palette shows changes, and the `run` it hands out always calls your latest closure, so
 * a command never runs stale state. A command with a `disabledReason` never runs. Outside a
 * `CommandRegistryProvider` this does nothing.
 */
export function useRegisterCommands(scope: string, commands: HostCommand[]): void {
  const store = useContext(CommandRegistryContext);
  const latest = useRef(commands);
  const registration = useRef<{ active: boolean } | null>(null);
  useLayoutEffect(() => { latest.current = commands; });
  const shown = signature(commands);

  // One effect owns the lifetime (unmount or a new scope removes the scope) and one owns the content, so a content
  // change updates the scope in place instead of moving it to the end of the order. A `run` handed out earlier (an
  // open palette still showing the item) does nothing once its registration is gone.
  useLayoutEffect(() => {
    if (!store) return;
    const lifetime = { active: true };
    registration.current = lifetime;
    return () => { lifetime.active = false; store.remove(scope); };
  }, [store, scope]);

  useLayoutEffect(() => {
    const lifetime = registration.current;
    if (!store || !lifetime) return;
    const stable: HostCommand[] = latest.current.map((command) => {
      const { id } = command;
      return {
        ...command,
        run() {
          const live = lifetime.active ? latest.current.find((candidate) => candidate.id === id) : undefined;
          if (live && !live.disabledReason) live.run();
        },
      };
    });
    store.set(scope, stable);
    // `shown` stands for the commands' visible content; `latest` carries the callbacks.
  }, [store, scope, shown]);
}

/** Every command registered in the nearest provider, in registration order; empty outside a provider. */
export function useRegisteredCommands(): HostCommand[] {
  const store = useContext(CommandRegistryContext);
  return useSyncExternalStore(store?.subscribe ?? noSubscribe, store?.getSnapshot ?? emptySnapshot, emptySnapshot);
}

function noSubscribe(): () => void { return () => {}; }
function emptySnapshot(): HostCommand[] { return EMPTY; }
