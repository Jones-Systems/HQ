import { lazy, useState } from 'react';
import { Opening } from '../../../ui/src/view/Opening.tsx';
import { Button, Dialog, ErrorBoundary, InlineNotice, Portal, useToast } from '@hq/ui';
import type { DesignSectionProps } from '../../../ui/contract.ts';
import type { ScreenTarget } from '../screen-actions.ts';
import { useDesignWorkspace } from '../workspace-context.tsx';
import { ScreenReviewDialog } from './ScreenReviewDialog.tsx';

const Playback = lazy(async () => ({ default: (await import('./ScreenPlayback.tsx')).ScreenPlayback }));

export type ScreenActionHost = Pick<DesignSectionProps, 'surface' | 'navigate'>;

export function useScreenActions({ surface, navigate }: ScreenActionHost, back: string) {
  const workspace = useDesignWorkspace();
  const toast = useToast();
  const [opened, setOpened] = useState<{ kind: 'review' | 'play'; target: ScreenTarget } | null>(null);
  const open = (kind: 'review' | 'play', target: ScreenTarget) => {
    if (!target.version.capture.captureDigest) {
      toast.show({ tone: 'info', title: 'This version has no saved image', description: 'Capture this view or choose a version with an image.' });
      return;
    }
    setOpened({ kind, target });
  };
  const close = () => setOpened(null);
  if (!opened || !workspace.bridged) return { open, dialog: null };
  const { kind, target } = opened;
  const dialog = kind === 'review' ? <ScreenReviewDialog title={target.title} project={target.project} navigate={navigate}
    versionId={target.version.id} captureDigest={target.version.capture.captureDigest!} surface={surface} close={close} back={back} />
    : <Portal><Dialog open className="hqd-screen-review hqd-walkthrough" title={target.project.name} onClose={close}>
      <Button size="sm" className="hqd-review-return" onClick={close}>{back}</Button>
      <ErrorBoundary fallback={({ reset }) => <InlineNotice tone="warning" title="The walkthrough couldn’t open"
        actions={[{ label: 'Try again', onAction: () => { workspace.retry(target.project.id); reset(); } }]}>
        Check that this project and its screen versions are still available.
      </InlineNotice>}>
        <Opening key={JSON.stringify([target.project.id, target.version.id])} fallback={<p role="status">Opening walkthrough…</p>}>
          <Playback workspace={workspace} target={target} surface={surface} navigate={navigate} />
        </Opening>
      </ErrorBoundary>
    </Dialog></Portal>;
  return { open, dialog };
}
