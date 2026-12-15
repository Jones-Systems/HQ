/** Drives the real requests code (PR33 head 896a726d) (RequestStore/RequestSession) over a storage port. Synthetic data only. */
import type { IdKind, RequestId, StoragePort as T6StoragePort } from '../../../requests/src/contract.ts';
import { ManualSchedulerFake, SequentialIdsFake, StepClockFake } from '../../../requests/src/fakes.ts';
import { RequestSession } from '../../../requests/src/session.ts';
import { RequestStore } from '../../../requests/src/store.ts';
import { annotation, connectorReturn, DESTINATION, evidence, imageBytes, source, versionless } from '../../../requests/test/fixtures.ts';

export { connectorReturn, imageBytes, versionless };
export { LifecycleConnectorFake } from '../../../requests/src/fakes.ts';

export interface T6Context {
  readonly clock: StepClockFake;
  readonly ids: SequentialIdsFake;
  readonly scheduler: ManualSchedulerFake;
}

const clockTicks = new WeakMap<StepClockFake, { count: number }>();
const idCalls = new WeakMap<SequentialIdsFake, IdKind[]>();

function createTrackedContext(initialClockTicks = 0, initialIdCalls: readonly IdKind[] = []): T6Context {
  const clock = new StepClockFake();
  for (let i = 0; i < initialClockTicks; i += 1) clock.now();
  const ticks = { count: initialClockTicks };
  const rawNow = clock.now.bind(clock);
  clock.now = () => { ticks.count += 1; return rawNow(); };
  clockTicks.set(clock, ticks);

  const ids = new SequentialIdsFake();
  for (const kind of initialIdCalls) ids.next(kind);
  const calls = [...initialIdCalls];
  const rawNext = ids.next.bind(ids);
  ids.next = (kind: IdKind) => { calls.push(kind); return rawNext(kind); };
  idCalls.set(ids, calls);

  return { clock, ids, scheduler: new ManualSchedulerFake() };
}

export const newT6Context = (): T6Context => createTrackedContext();

/** Creates a fresh context positioned at the exact clock and ID sequence reached by `source`. */
export const cloneT6Context = (source: T6Context): T6Context =>
  createTrackedContext(clockTicks.get(source.clock)?.count ?? 0, idCalls.get(source.ids) ?? []);

export function t6Store(storage: T6StoragePort, context: T6Context): RequestStore {
  return new RequestStore({ storage, clock: context.clock, ids: context.ids });
}

export function t6Session(store: RequestStore, context: T6Context, requestId: RequestId): Promise<RequestSession> {
  return RequestSession.open(store, context.scheduler, requestId, { now: () => context.clock.now(), debounceMs: 400 });
}

/** A request with edits flushed to storage, ready to freeze. */
export async function t6ReadyDraft(store: RequestStore, context: T6Context, title = 'Tighten home heading', options: { readonly destination?: boolean } = {}) {
  const created = await store.createRequest({ title, sources: [source()] });
  const session = await t6Session(store, context, created.requestId);
  session.edit({ type: 'set-intent', intent: 'Reduce the gap above the second heading.' });
  session.edit({ type: 'add-annotation', annotation: annotation('A') });
  session.edit({ type: 'add-evidence', evidence: evidence() });
  if (options.destination) session.edit({ type: 'set-destination', destination: DESTINATION });
  await session.flush();
  return { requestId: created.requestId, session };
}
