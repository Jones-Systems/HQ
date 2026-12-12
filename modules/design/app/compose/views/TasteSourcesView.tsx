import { useMemo } from 'react';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { designModule as components } from '../../../components/design-module.ts';
import { designModule as discovery } from '../../../discovery/design-module.ts';
import { designModule as flows } from '../../../flows/design-module.ts';
import { designModule as references } from '../../../references/design-module.ts';
import { isReferenceId } from '../../../references/src/provenance.ts';
import { TasteQueueContext, type TasteQueueItem, type TasteQueueValue } from '../../../taste/src/ui/queue-context.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';
import { useHandoffQueue } from '../sources/taste-handoff.ts';
import { TasteView } from './TasteView.tsx';

// Navigation comes only from known Design descriptors. A handoff cannot supply a URL or a command.
const senders = new Map([references, components, flows, discovery].map((descriptor) => [descriptor.id, descriptor] as const));

/** A workspace-local queue. Only the front item can request a verified preview. */
export function TasteSourcesView(props: DesignSectionProps) {
  const { tasteQueue, closure } = useDesignWorkspace();
  const items = useHandoffQueue(tasteQueue);
  const front = items[0];
  const readImage = useMemo(() => {
    // Rate taste is available before the originating grid finishes decoding its image.
    // The immutable reference id includes the asset digest. No URL or title lookup.
    if (front?.kind !== 'reference' || front.from !== references.id || front.imageUrl || !isReferenceId(front.id)) return;
    return async () => {
      const env = await closure.references();
      const record = env.library.state.references[front.id];
      if (!record?.asset || record.tombstonedAt !== null || record.id !== front.id || !env.previewImage) return null;
      return env.previewImage(record.asset);
    };
  }, [closure, front]);
  const value = useMemo<TasteQueueValue>(() => {
    // A late save must never consume a newer handoff that happens to have the same source id.
    const remove = (item: TasteQueueItem) => {
      if (tasteQueue.snapshot().includes(item)) tasteQueue.remove(item.id, item.kind);
    };
    const sender = front && senders.get(front.from);
    return {
      items, onRated: remove, onSkipped: remove,
      ...(readImage && { readImage }),
      originLabel: (from) => senders.get(from)?.title ?? '',
      ...(sender && { source: {
        label: sender.title,
        open: () => props.navigate({ nav: sender.nav, section: sender.id }),
      } }),
    };
  }, [items, front, readImage, tasteQueue, props.navigate]);
  return <TasteQueueContext value={value}><TasteView {...props} /></TasteQueueContext>;
}
