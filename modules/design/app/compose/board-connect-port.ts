/**
 * The board's link tool, wired to this project's saved flows. The canvas module owns the gesture and the words; this
 * owns what a link means: it reads the project's flows and versions, plans the write with `planConnect`, saves it with the
 * flows module's own repository, and hands back an undo and a redo that apply only while the flow is as the edit left it.
 */
import type { ConnectPort, ConnectResult } from '../../canvas/src/connect.ts';
import type { ActionResult } from '../../canvas/src/action-log.ts';
import type { Placement } from '../../canvas/src/contract.ts';
import type { FlowDocument } from '../../flows/src/contract.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import type { ProjectContent } from '../../projects/src/content.ts';
import { CONNECT_ANIMATION, CONNECT_DURATION_MS, commitConnect, planConnect, reapplyEntry, reverseEntry, type ConnectEnd, type FlowEntry } from './board-connect.ts';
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

export function createBoardConnectPort(deps: BoardConnectDeps): ConnectPort {
  return {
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
      if (saved.status === 'changed') return { status: 'changed', message: `${saved.flowTitle} changed while you were linking. Nothing was written. Try again.` };
      if (saved.status === 'failed') return { status: 'failed', message: `Couldn’t save ${plan.flowTitle}: ${saved.reason}. Nothing was linked.` };
      deps.changed();
      const entry: FlowEntry = saved.entry;
      const run = (apply: typeof reverseEntry, stale: string) => async (): Promise<ActionResult> => {
        const outcome = await apply(store.repository, entry);
        if (outcome.status === 'done') { deps.changed(); return { ok: true }; }
        if (outcome.status === 'changed') return { ok: false, message: stale.replace('{flow}', outcome.flowTitle), open: deps.open };
        return { ok: false, message: `Couldn’t save the flow: ${outcome.reason}` };
      };
      return {
        status: 'linked', flowTitle: plan.flowTitle, summary,
        spoken: `Linked ${source.title} to ${target.title} in ${plan.flowTitle}. ${CONNECT_ANIMATION[0]!.toUpperCase()}${CONNECT_ANIMATION.slice(1)}, ${CONNECT_DURATION_MS} milliseconds.`,
        undo: run(reverseEntry, '{flow} changed since this link was made. Nothing was undone.'),
        redo: run(reapplyEntry, '{flow} changed since this link was undone. Nothing was redone.'),
      };
    },
  };
}
