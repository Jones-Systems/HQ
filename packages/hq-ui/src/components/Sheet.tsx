import { useId, useRef, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { usePresence } from '../motion/Presence';
import { IconButton } from './Button';
import { cx } from './cx';
import { handleModalKeyDown, ModalParent, useModalFocus } from './modal';

export interface SheetProps {
  readonly open: boolean;
  /** Called for Escape, the scrim (when `dismissOnScrim`) and the close button. */
  readonly onClose: () => void;
  readonly title: ReactNode;
  readonly description?: ReactNode;
  readonly children?: ReactNode;
  /** Footer actions, typically Buttons. */
  readonly actions?: ReactNode;
  /** Edge it slides from. Default `end`. */
  readonly side?: 'start' | 'end';
  /** Element to focus on open; defaults to the first focusable element (the close button), then the sheet itself. */
  readonly initialFocusRef?: RefObject<HTMLElement | null>;
  readonly dismissOnScrim?: boolean;
  /** Omit the built-in close button (the caller then renders its own way out). */
  readonly hideClose?: boolean;
  readonly className?: string;
}

const CLOSE_ICON = <svg viewBox="0 0 24 24"><path d="m7 7 10 10M17 7 7 17" /></svg>;

/**
 * Modal side sheet. Like Dialog, focus moves in, Tab cycles, Escape closes and focus returns to the opener. It
 * slides in from its edge with the soft spring while the content behind stays put, and on close stays mounted
 * (inert and hidden from assistive technology) until its exit ends; reduced motion skips both.
 */
export function Sheet({
  open, onClose, title, description, children, actions, side = 'end', initialFocusRef, dismissOnScrim = true, hideClose, className,
}: SheetProps) {
  const id = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const presence = usePresence<HTMLDivElement>(open, { motion: side === 'end' ? 'sheet-end' : 'sheet-start', exitWhenIdle: true });
  useModalFocus(open, panelRef, initialFocusRef);

  if (!presence.mounted) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => { handleModalKeyDown(event, panelRef.current, () => onCloseRef.current()); };
  const leaving = !open;

  return (
    <ModalParent.Provider value={panelRef}>
      <div ref={presence.ref} {...presence.props} className="hq-sheet-layer" data-hq-overlay="open"
        inert={leaving || undefined} aria-hidden={leaving || undefined}>
        <div className="hq-sheet-scrim" aria-hidden="true" onMouseDown={(event) => event.preventDefault()}
          onClick={dismissOnScrim ? () => onCloseRef.current() : undefined} />
        <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby={`${id}-title`} aria-describedby={description ? `${id}-description` : undefined}
          tabIndex={-1} className={cx('hq-sheet', `hq-sheet--${side}`, className)} onKeyDown={onKeyDown}>
          <header className="hq-sheet-header">
            <h2 id={`${id}-title`} className="hq-sheet-title">{title}</h2>
            {!hideClose && <IconButton label="Close" size="sm" icon={CLOSE_ICON} onClick={() => onCloseRef.current()} />}
          </header>
          {description && <p id={`${id}-description`} className="hq-sheet-description">{description}</p>}
          {children && <div className="hq-sheet-body">{children}</div>}
          {actions && <footer className="hq-sheet-actions">{actions}</footer>}
        </div>
      </div>
    </ModalParent.Provider>
  );
}
