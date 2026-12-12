import { use, useCallback, useSyncExternalStore } from 'react';
import { animateElement, Button, InlineNotice, Presence, Skeleton, StatusIndicator, useListMotion, useReducedMotion, useToast } from '@hq/ui';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { DiscoveryCatalog, type DiscoveryKit } from '../../../discovery/src/CatalogView.ts';
import type { CatalogRow } from '../../../discovery/src/view-model.ts';
import '../../../discovery/src/discovery.css';
import { sendToTaste } from '../sources/taste-handoff.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';
import { EnrolledSources, SOURCE_NOTE } from './EnrolledSources.tsx';
import { SectionFrame } from './SectionFrame.tsx';

/** F1's motion and feedback primitives. The section takes them as props so Node can still render it without CSS. */
const KIT: DiscoveryKit = { Button, StatusIndicator, InlineNotice, Skeleton, Presence, useToast, useListMotion, useReducedMotion, animateElement };

// Discovery reports scanned folders in its Refresh result. Without one, only the saved inventory can be reloaded.
const INVENTORY_KIT: DiscoveryKit = {
  ...KIT, Button: props => props.className === 'discovery-refresh' ? null : <Button {...props} />,
};

export function DiscoveryView({ navigate }: DesignSectionProps) {
  const workspace = useDesignWorkspace();
  const environment = use<Awaited<ReturnType<typeof workspace.discoveryEnv>>>(workspace.discoveryEnv());
  const { service, clock, adapterLabels, tag, readPort } = environment;
  // A folder change can replace the service while this section is mounted.
  const status = useSyncExternalStore(readPort.subscribe, readPort.status, readPort.status);
  const inventoryOnly = status.enrolled && 'roots' in environment && !environment.roots().length;
  const toast = useToast();
  // Hands a discovered project to Taste's waiting queue. It does not rate anything or touch the source.
  const onSendToTaste = useCallback((row: CatalogRow, { imageUrl }: { readonly imageUrl: string | null }) => {
    sendToTaste({
      id: row.key, kind: 'other', label: row.displayName, detail: row.hostLabel, ...(imageUrl ? { imageUrl } : {}), from: 'discovery',
    }, navigate, toast, workspace.tasteQueue);
  }, [navigate, toast, workspace.tasteQueue]);
  return <SectionFrame lane="T15 discovery" entry="discovery/src/CatalogView.ts › DiscoveryCatalog" tags={status.enrolled ? [] : [tag]} fill
    scope={status.enrolled && <EnrolledSources environment={environment} status={status}>
      <Button size="sm" variant="secondary" onClick={() => navigate({ nav: 'projects', section: 'projects' })}>View in Projects</Button>
    </EnrolledSources>}
    notes={status.enrolled ? [SOURCE_NOTE, 'Local folders refresh separately in the background.'] : ['Saved catalog snapshot.']}>
    {inventoryOnly && status.entries === 0
      ? <section className="hqe-empty"><h2>Source projects</h2>
        <p>{status.enrolled === 'loading' ? 'Checking for projects…'
          : status.enrolled === 'ready' && !status.localUnavailable ? 'Add a Gallery or Jones source in Settings, or choose a local folder in Projects.'
          : 'No projects to display from this read. Your saved projects are still in Projects.'}</p>
      </section>
      : <DiscoveryCatalog service={service} now={() => clock.now()} adapterLabels={adapterLabels}
          kit={inventoryOnly ? INVENTORY_KIT : KIT} onSendToTaste={onSendToTaste} />}
  </SectionFrame>;
}
