/**
 * The board's link tool, wired to this project's saved flows. The canvas module owns the gesture and the words; this
 * owns what a link means: it reads the project's flows and versions, plans the write with `planConnect`, saves it with the
 * flows module's own repository, and hands back an undo and a redo that apply only while the flow is as the edit left it.
 */
import type { ConnectPort, ConnectResult } from '../../canvas/src/connect.ts';
import type { ActionResult } from '../../canvas/src/action-log.ts';
import type { Placement } from '../../canvas/src/contract.ts';
import type { FlowDocument, FlowId } from '../../flows/src/contract.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import type { ProjectContent } from '../../projects/src/content.ts';
import { CONNECT_ANIMATION, CONNECT_DURATION_MS, commitConnect, planConnect, planRetarget, reapplyEntry, reverseEntry, retargetChoices, type ConnectEnd, type FlowEntry } from './board-connect.ts';
import { PROJECT_VERSIONS_PROVIDER_ID } from './project-versions.ts';

export interface BoardConnectDeps {
  /** Whether the provider can say this card is a screen that exists. */
  readonly isScreen: (placement: Placement) => boolean;
  readonly readContent: () => Promise<ProjectContent>;
  readonly flows: () => Promise<{ readonly repository: FlowRepository; readonly list: () => Promise<readonly FlowDocument[]> }>;
  /** Called after any write (a link, an undo, a redo), so the board re-reads its flows. */
  readonly changed: () => void;
  /** Opens Flows, for the way out of a refused undo. */
  readonly open: () => void;
  readonly newId: (prefix: 'screen' | 'hotspot') => string;
}

/** The capture record a placement pins, as the flow needs it; null when the version isn't in the project. */
export function endFor(content: ProjectContent, placement: Placement): ConnectEnd | null {
  const version = content.versions.find((candidate) => candidate.id === placement.ref.revision);
  if (version === undefined) return null;
  const view = content.views.find((candidate) => candidate.id === version.viewId);
  return {
    versionId: version.id, title: view?.title ?? version.label, route: version.capture.route, viewport: version.capture.viewport,
    ...(version.capture.captureDigest ? { captureDigest: version.capture.captureDigest } : {}),
  };
}

type Store = Awaited<ReturnType<BoardConnectDeps['flows']>>;

const uncertainMessage = (title: string) => `Couldn’t confirm the save to ${title}. Check the current flow before trying again.`;

/** An undo or redo for one flow entry: applies only while the flow is as the edit left it, and tells the board either way. */
function entryRunner(deps: BoardConnectDeps, store: Store, entry: FlowEntry) {
  return (apply: typeof reverseEntry, stale: string) => async (): Promise<ActionResult> => {
    const outcome = await apply(store.repository, entry);
    if (outcome.status === 'done') { deps.changed(); return { ok: true }; }
    if (outcome.status === 'uncertain') { deps.changed(); return { ok: false, message: uncertainMessage(outcome.flowTitle), open: deps.open }; }
    if (outcome.status === 'changed') return { ok: false, message: stale.replace('{flow}', outcome.flowTitle), open: deps.open };
    return { ok: false, message: `Couldn\u2019t save the flow: ${outcome.reason}` };
  };
}

export function createBoardConnectPort(deps: BoardConnectDeps): ConnectPort {
  return {
    retarget: {
      async options(flowId, hotspot) {
        try {
          const loaded = await (await deps.flows()).repository.load(flowId as FlowId);
          if (loaded.status !== 'ok') return null;
          const choices = retargetChoices(loaded.flow, hotspot);
          return choices === null ? null : { label: choices.label, flowTitle: loaded.flow.title, screens: choices.screens };
        } catch { return null; }
      },
      async apply(flowId, hotspot, choice): Promise<ConnectResult> {
        let store: Store;
        let flow: FlowDocument;
        try {
          store = await deps.flows();
          const loaded = await store.repository.load(flowId as FlowId);
          if (loaded.status !== 'ok') return { status: 'refused', message: 'That flow can\u2019t be opened, so nothing was changed.' };
          flow = loaded.flow;
        } catch {
          return { status: 'failed', message: 'Couldn\u2019t read this project\u2019s flows, so nothing was changed.' };
        }
        const plan = planRetarget(flow, hotspot, choice);
        if (plan.status === 'refused') return { status: 'refused', message: plan.reason };
        const summary = `pointed ${plan.label} at ${plan.targetName}`;
        const saved = await commitConnect(store.repository, plan, summary);
        if (saved.status === 'uncertain') { deps.changed(); return { status: 'uncertain', message: uncertainMessage(saved.flowTitle) }; }
        if (saved.status === 'changed') return { status: 'changed', message: `${saved.flowTitle} changed while you were choosing. Nothing was written. Try again.` };
        if (saved.status === 'failed') return { status: 'failed', message: `Couldn\u2019t save ${plan.flowTitle}: ${saved.reason}. Nothing was changed.` };
        deps.changed();
        const run = entryRunner(deps, store, saved.entry);
        const goes = `${plan.label} now goes to ${plan.targetName}`;
        return {
          status: 'linked', flowTitle: plan.flowTitle, summary, message: goes, spoken: `${goes}.`,
          undo: run(reverseEntry, '{flow} changed since this link was changed. Nothing was undone.'),
          redo: run(reapplyEntry, '{flow} changed since this link was undone. Nothing was redone.'),
        };
      },
    },
    canConnect: (placement) => placement.ref.providerId === PROJECT_VERSIONS_PROVIDER_ID && deps.isScreen(placement),
    async link(from, to, flowId): Promise<ConnectResult> {
      let content: ProjectContent;
      let store: Awaited<ReturnType<BoardConnectDeps['flows']>>;
      let flows: readonly FlowDocument[];
      try {
        [content, store] = await Promise.all([deps.readContent(), deps.flows()]);
        flows = await store.list();
      } catch {
        return { status: 'failed', message: 'Couldn’t read this project’s flows, so nothing was linked.' };
      }
      const source = endFor(content, from), target = endFor(content, to);
      if (source === null || target === null) return { status: 'refused', message: 'One of those screens isn’t in this project’s saved views. Nothing was linked.' };
      const plan = planConnect({ flows, from: source, to: target, ...(flowId === undefined ? {} : { flowId }), newId: deps.newId });
      switch (plan.status) {
        case 'choose-flow': return { status: 'choose-flow', flows: plan.flows };
        case 'not-in-a-flow': return { status: 'not-in-a-flow', message: `${source.title} isn’t in a flow yet. Add it to one in Flows, then link it here.` };
        case 'refused': return { status: 'refused', message: plan.reason };
        case 'ready': break;
      }
      const summary = `linked ${source.title} to ${target.title}`;
      const saved = await commitConnect(store.repository, plan, summary);
      if (saved.status === 'uncertain') { deps.changed(); return { status: 'uncertain', message: uncertainMessage(saved.flowTitle) }; }
      if (saved.status === 'changed') return { status: 'changed', message: `${saved.flowTitle} changed while you were linking. Nothing was written. Try again.` };
      if (saved.status === 'failed') return { status: 'failed', message: `Couldn’t save ${plan.flowTitle}: ${saved.reason}. Nothing was linked.` };
      deps.changed();
      const run = entryRunner(deps, store, saved.entry);
      return {
        status: 'linked', flowTitle: plan.flowTitle, summary,
        spoken: `Linked ${source.title} to ${target.title} in ${plan.flowTitle}. ${CONNECT_ANIMATION[0]!.toUpperCase()}${CONNECT_ANIMATION.slice(1)}, ${CONNECT_DURATION_MS} milliseconds.`,
        undo: run(reverseEntry, '{flow} changed since this link was made. Nothing was undone.'),
        redo: run(reapplyEntry, '{flow} changed since this link was undone. Nothing was redone.'),
      };
    },
  };
}
