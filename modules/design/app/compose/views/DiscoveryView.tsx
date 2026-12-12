import { use, useCallback, useSyncExternalStore } from 'react';
import { animateElement, Button, InlineNotice, Presence, Skeleton, StatusIndicator, useListMotion, useReducedMotion, useToast } from '@hq/ui';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import { DiscoveryCatalog, type DiscoveryKit } from '../../../discovery/src/CatalogView.ts';
import type { CatalogRow } from '../../../discovery/src/view-model.ts';
import '../../../discovery/src/discovery.css';
import { sendToTaste } from '../sources/taste-handoff.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';
import { SectionFrame } from './SectionFrame.tsx';

/** F1's motion and feedback primitives. The section takes them as props so Node can still render it without CSS. */
const KIT: DiscoveryKit = { Button, StatusIndicator, InlineNotice, Skeleton, Presence, useToast, useListMotion, useReducedMotion, animateElement };

/**
 * Opening discovery reads the existing snapshot; it never refreshes a source. Enrolled folders are re-read in the
 * background (see compose/discovery-auto-refresh.ts); what the page shows is the last successful read.
 */
export function DiscoveryView({ navigate }: DesignSectionProps) {
  const workspace = useDesignWorkspace();
  const environment = use<Awaited<ReturnType<typeof workspace.discoveryEnv>>>(workspace.discoveryEnv());
  const { service, clock, adapterLabels, tag, readPort } = environment;
  // A folder change can replace the service while this section is mounted.
  const status = useSyncExternalStore(readPort.subscribe, readPort.status, readPort.status);
  const notice = [
    status.localUnavailable && 'Local folder unavailable. Try Refresh.',
    status.enrolled === 'loading' && 'Reading saved sources…',
    status.enrolled === 'unavailable' && 'Saved sources unavailable. Try Refresh.',
    status.enrolled === 'partial' && 'Some source entries could not be verified.',
  ].filter(Boolean).join(' ');
  const toast = useToast();
  // Hands a discovered project to Taste's waiting queue. It does not rate anything or touch the source.
  const onSendToTaste = useCallback((row: CatalogRow, { imageUrl }: { readonly imageUrl: string | null }) => {
    sendToTaste({
      id: row.key, kind: 'other', label: row.displayName, detail: row.hostLabel, ...(imageUrl ? { imageUrl } : {}), from: 'discovery',
    }, navigate, toast, workspace.tasteQueue);
  }, [navigate, toast, workspace.tasteQueue]);
  return <SectionFrame lane="T15 discovery" entry="discovery/src/CatalogView.ts › DiscoveryCatalog" tags={[tag]} fill
    scope={notice ? <span role="status">{notice}</span> : undefined}
    notes={['Saved catalog snapshot. Opening this page does not refresh sources.',
      ...(status.enrolled ? ['Refresh checks the local folder and rereads the saved inventory. Refresh Gallery and Jones sources in Settings.'] : [])]}>
    <DiscoveryCatalog service={service} now={() => clock.now()} adapterLabels={adapterLabels} kit={KIT} onSendToTaste={onSendToTaste} />
  </SectionFrame>;
}
