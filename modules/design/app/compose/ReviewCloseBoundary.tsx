import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Button, Dialog, Portal, useToast } from '@hq/ui';
import type { AnnotationController } from '../../annotations/src/controller.ts';
import type { ReviewDraftStore } from './interactive-drafts.ts';
import { liveReview, protectReviews, screenComments, type UnsavedReview } from './review-close.ts';

const ReviewProtection = createContext<ReturnType<typeof protectReviews> | null>(null);

export function useProtectComments(controller: AnnotationController | null) {
  const guard = useContext(ReviewProtection);
  useLayoutEffect(() => controller ? guard?.protect(screenComments(controller)) : undefined, [guard, controller]);
}

export function useProtectLiveDrafts(store: ReviewDraftStore | null) {
  const guard = useContext(ReviewProtection);
  useLayoutEffect(() => store ? guard?.protect(liveReview(store)) : undefined, [guard, store]);
}

/** The desktop shell stays mounted across domains. Closing from Work must also protect Design. */
export function ReviewCloseBoundary({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [failure, review] = useState<UnsavedReview | null>(null);
  const [guard] = useState(() => protectReviews(toast, review));
  useLayoutEffect(() => guard.attach(window), [guard]);
  return <ReviewProtection.Provider value={guard}>
    {children}
    {failure && <Recovery edits={failure} close={() => review(null)} />}
  </ReviewProtection.Provider>;
}

function Recovery({ edits, close }: { edits: UnsavedReview; close: () => void }) {
  const keep = useRef<HTMLButtonElement>(null);
  const toast = useToast();
  const [confirmed, confirm] = useState<UnsavedReview | null>(null);
  function leave() {
    if (confirmed !== edits) return;
    if (edits.allowNextClose()) {
      toast.info('Ready to close without saving', { description: 'Close HQ again to leave these edits behind.' });
    } else {
      toast.info('Review edits changed', { description: 'Close HQ again to check the latest edits.' });
    }
    close();
  }
  return <Portal>
    <Dialog open title="Review unsaved edits" initialFocusRef={keep} dismissOnScrim={false} onClose={close}
      description="HQ couldn’t confirm the save. Copy any text you need before closing. Your saved screens and drafts will stay on this device."
      actions={<>
        <Button ref={keep} onClick={close}>Keep editing</Button>
        <Button variant="danger" disabled={confirmed !== edits} onClick={leave}>Allow close without saving</Button>
      </>}>
      <textarea aria-label="Local review text" readOnly rows={6} value={edits.text}
        style={{ display: 'block', width: '100%', boxSizing: 'border-box', maxHeight: '32vh' }} />
      <label><input type="checkbox" checked={confirmed === edits}
        onChange={event => confirm(event.target.checked ? edits : null)} /> I understand that unsaved edits may be lost.</label>
    </Dialog>
  </Portal>;
}
