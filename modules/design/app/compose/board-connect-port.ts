/**
 * The board's link tool, wired to this project's saved flows. The canvas module owns the gesture and the words; this
 * owns what a link means: it reads the project's flows and versions, plans the write with `prepareConnect`, saves it with the
 * flows module's own repository, and hands back an undo and a redo that apply only while the flow is as the edit left it.
 */
import type { ConnectPort, ConnectPreparation, ConnectResult } from '../../canvas/src/connect.ts';
import type { ActionResult } from '../../canvas/src/action-log.ts';
import type { Placement } from '../../canvas/src/contract.ts';
import type { FlowDocument, FlowId } from '../../flows/src/contract.ts';
import { drawnRect } from '../../flows/src/authoring.ts';
import type { FlowRepository } from '../../flows/src/repository.ts';
import type { ProjectContent } from '../../projects/src/content.ts';
import { CONNECT_ANIMATION, CONNECT_DURATION_MS, commitConnect, prepareConnect, planRetarget, reapplyEntry, reverseEntry, retargetChoices, type ConnectEnd, type FlowEntry } from './board-connect.ts';
import { openFlowEdit } from './flow-authoring.ts';
import { PROJECT_VERSIONS_PROVIDER_ID, projectVersionEntity } from './project-versions.ts';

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
  if (placement.ref.providerId !== PROJECT_VERSIONS_PROVIDER_ID) return null;
  const version = content.versions.find((candidate) => candidate.id === placement.ref.revision);
  if (version === undefined) return null;
  // Legacy direct callers only supply a revision. Actual board cards must also match the project and view.
  if (placement.ref.entityId !== undefined && placement.ref.entityId !== projectVersionEntity(content.projectId, version.viewId)) return null;
  const view = content.views.find((candidate) => candidate.id === version.viewId);
  return {
    versionId: version.id, title: view?.title ?? version.label, route: version.capture.route, viewport: { ...version.capture.viewport },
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

function unchanged(end: ConnectEnd, now: ConnectEnd | null): boolean {
  return !!now && end.versionId === now.versionId && end.route === now.route && end.captureDigest === now.captureDigest
    && end.viewport.w === now.viewport.w && end.viewport.h === now.viewport.h && end.viewport.dpr === now.viewport.dpr;
}

export function createBoardConnectPort(deps: BoardConnectDeps): ConnectPort {
  const canConnect = (placement: Placement) => placement.ref.providerId === PROJECT_VERSIONS_PROVIDER_ID && !placement.hidden && deps.isScreen(placement);
  const stale = (title: string) => {
    deps.changed();
    return { status: 'changed' as const, message: `${title} changed. Reopen the link and review its saved versions before trying again.` };
  };

  async function prepare(from: Placement, to: Placement, flowId?: string, edit?: { readonly linkId?: string }): Promise<ConnectPreparation> {
    try {
      const [content, store] = await Promise.all([deps.readContent(), deps.flows()]);
      const source = endFor(content, from), target = endFor(content, to);
      if (!source || !target || !canConnect(from) || !canConnect(to)) {
        return { status: 'refused', message: 'Choose two available saved versions from this project.' };
      }
      const flows = (await store.list()).filter((flow) => String(flow.projectId) === content.projectId);
      const prepared = prepareConnect({ flows, from: source, to: target, flowId, newId: deps.newId }, edit);
      switch (prepared.status) {
        case 'choose-flow': return prepared;
        case 'not-in-a-flow': return { status: 'not-in-a-flow', message: `${source.title} isn’t in a flow yet. Add it in Flows to play this link, or keep it on the board only.` };
        case 'refused': return { status: 'refused', message: prepared.reason };
        case 'ready': break;
      }
      const { before, editing, label, initial, areas, problem } = prepared;
      const base = await openFlowEdit({ ...deps, project: content.projectId, repository: store.repository }, before);
      if (!base) return stale(before.title);
      const viewport = prepared.source.viewport;
      const summary = editing ? `adjusted the hotspot for ${label}` : `linked ${source.title} to ${target.title}`;
      return { status: 'place-hotspot', draft: {
        flowTitle: before.title, sourceVersion: source.versionId, sourceTitle: source.title, targetTitle: target.title,
        viewport, label, editing, initial, areas, problem,
        draw: (start, end) => drawnRect(start, end, viewport),
        async save(rect) {
          const plan = prepared.apply(rect);
          if (plan.status === 'refused') return { status: 'refused', message: plan.reason };
          let current: ProjectContent;
          try { current = await deps.readContent(); }
          catch { return { status: 'failed', message: 'Couldn’t check the saved versions. Check the project and try again.' }; }
          if (current.projectId !== content.projectId || !canConnect(from) || !canConnect(to)
            || !unchanged(source, endFor(current, from)) || !unchanged(target, endFor(current, to))) return stale('A saved screen');
          const saved = await commitConnect(store.repository, plan, summary, base.revision);
          if (saved.status === 'changed') return stale(saved.flowTitle);
          if (saved.status === 'uncertain') { deps.changed(); return { status: 'uncertain', message: uncertainMessage(saved.flowTitle) }; }
          if (saved.status === 'failed') return { status: 'failed', message: `Couldn’t save ${before.title}. Check that the workspace is writable and try again.` };
          deps.changed();
          const run = entryRunner(deps, store, saved.entry);
          const updated = `Adjusted the hotspot for ${label} in ${before.title}`;
          return {
            status: 'linked', flowTitle: before.title, summary,
            ...(editing ? { message: updated } : {}),
            spoken: editing ? `${updated}.` : `Linked ${source.title} to ${target.title} in ${before.title}. ${CONNECT_ANIMATION[0]!.toUpperCase()}${CONNECT_ANIMATION.slice(1)}, ${CONNECT_DURATION_MS} milliseconds.`,
            undo: run(reverseEntry, editing ? '{flow} changed since this hotspot was adjusted. Nothing was undone.' : '{flow} changed since this link was made. Nothing was undone.'),
            redo: run(reapplyEntry, '{flow} changed since this link was undone. Nothing was redone.'),
          };
        },
      } };
    } catch {
      return { status: 'failed', message: 'Couldn’t read the saved screens or flows. Check this project and try again.' };
    }
  }

  return {
    retarget: {
      async options(flowId, hotspot) {
        try {
          const loaded = await (await deps.flows()).repository.load(flowId as FlowId);
          if (loaded.status !== 'ok') return null;
          const choices = retargetChoices(loaded.flow, hotspot);
          return choices === null ? null : { label: choices.label, flowTitle: loaded.flow.title, revision: loaded.revision, screens: choices.screens };
        } catch { return null; }
      },
      async apply(flowId, hotspot, choice, revision): Promise<ConnectResult> {
        let store: Store;
        let flow: FlowDocument;
        try {
          store = await deps.flows();
          const loaded = await store.repository.load(flowId as FlowId);
          if (loaded.status !== 'ok') return { status: 'refused', message: 'That flow can\u2019t be opened, so nothing was changed.' };
          if (revision !== undefined && revision !== loaded.revision) return stale(loaded.flow.title);
          flow = loaded.flow;
        } catch {
          return { status: 'failed', message: 'Couldn\u2019t read this project\u2019s flows, so nothing was changed.' };
        }
        const plan = planRetarget(flow, hotspot, choice);
        if (plan.status === 'refused') return { status: 'refused', message: plan.reason };
        const summary = `pointed ${plan.label} at ${plan.targetName}`;
        const saved = await commitConnect(store.repository, plan, summary, revision);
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
    canConnect,
    prepare: (from, to, flowId, linkId) => prepare(from, to, flowId, { linkId }),
    async link(from, to, flowId, rect) {
      const result = await prepare(from, to, flowId);
      return result.status === 'place-hotspot' ? result.draft.save(rect ?? result.draft.initial) : result;
    },
  };
}
