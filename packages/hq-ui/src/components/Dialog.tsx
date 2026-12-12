import { useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { usePresence } from '../motion/Presence';
import { cx } from './cx';
import { handleModalKeyDown, ModalParent, useModalFocus } from './modal';

export { focusableWithin } from './modal';

export interface DialogProps {
  readonly open: boolean;
  /** Called for Escape, the scrim (when `dismissOnScrim`) and any close control the caller renders. */
  readonly onClose: () => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
  /** Footer actions, typically Buttons. */
  readonly actions?: ReactNode;
  /** Element to focus on open; defaults to the first focusable element, then the dialog itself. */
  readonly initialFocusRef?: RefObject<HTMLElement | null>;
  readonly dismissOnScrim?: boolean;
  readonly role?: 'dialog' | 'alertdialog';
  readonly className?: string;
}

/**
 * Modal dialog: focus moves in on open, Tab and Shift+Tab cycle inside it, focus that escapes is pulled back,
 * Escape closes, and focus returns to the element that had it before opening. The scrim fades and the dialog
 * scales in; on `open={false}` the layer stays mounted (inert and hidden from assistive technology) until its exit
 * animation ends, and unmounts at once under reduced motion or when nothing animates.
 */
export function Dialog({
  open, onClose, title, description, children, actions, initialFocusRef, dismissOnScrim = true, role = 'dialog', className,
}: DialogProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const presence = usePresence<HTMLDivElement>(open, { motion: 'dialog', exitWhenIdle: true });
  const opening = useModalFocus(open, panelRef, initialFocusRef);

  if (!presence.mounted) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => { handleModalKeyDown(event, panelRef.current, () => onCloseRef.current()); };
  const leaving = !open;

  return (
    <ModalParent.Provider value={panelRef}>
      <div ref={presence.ref} {...presence.props} className="hq-dialog-layer" inert={leaving || undefined} aria-hidden={leaving || undefined}>
        {/* preventDefault on mousedown keeps focus in the panel, so Escape still works after a scrim click. */}
        <div
          className="hq-dialog-scrim"
          aria-hidden="true"
          onMouseDown={(event) => event.preventDefault()}
          onClick={dismissOnScrim ? () => onCloseRef.current() : undefined}
        />
        <div
          key={opening}
          ref={panelRef}
          role={role}
          aria-modal="true"
          aria-labelledby={`${id}-title`}
          aria-describedby={description ? `${id}-description` : undefined}
          tabIndex={-1}
          className={cx('hq-dialog', className)}
          onKeyDown={onKeyDown}
        >
          <h2 id={`${id}-title`} className="hq-dialog-title">{title}</h2>
          {description && <p id={`${id}-description`} className="hq-dialog-description">{description}</p>}
          {children && <div className="hq-dialog-body">{children}</div>}
          {actions && <div className="hq-dialog-actions">{actions}</div>}
        </div>
      </div>
    </ModalParent.Provider>
  );
}
