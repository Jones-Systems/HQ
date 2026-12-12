import { lazy } from 'react';
import { Opening } from '../../../ui/src/view/Opening.tsx';
import { Button, Dialog, Portal } from '@hq/ui';
import type { SavedScreenReviewProps } from './AnnotationsView.tsx';
import './screen-review-dialog.css';

const Review = lazy(async () => ({ default: (await import('./AnnotationsView.tsx')).SavedScreenReview }));

/** Keep the caller mounted so closing returns to the same screen, position and selection. */
export function ScreenReviewDialog({ close, back, title, ...props }: SavedScreenReviewProps & {
  readonly close: () => void;
  readonly back: string;
  readonly title: string;
}) {
  return <Portal>
    <Dialog open className="hqd-screen-review" title={`Review ${title}`} onClose={close}>
      <Button size="sm" className="hqd-review-return" onClick={close}>{back}</Button>
      <Opening key={JSON.stringify([props.project.id, props.versionId, props.captureDigest])}
        fallback={<p role="status">{props.claimVisualEdit ? 'Opening visual edit…' : 'Opening review…'}</p>}>
        <Review {...props} />
      </Opening>
    </Dialog>
  </Portal>;
}
