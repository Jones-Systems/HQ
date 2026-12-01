import type { ReactNode } from 'react';
import { cx } from './cx';

interface ChipBase {
  readonly children: ReactNode;
  /** Decorative glyph before the label. */
  readonly icon?: ReactNode;
  readonly size?: 'sm' | 'md';
  readonly disabled?: boolean;
  readonly className?: string;
}

export interface StaticChipProps extends ChipBase {
  readonly variant?: 'static';
}

export interface FilterChipProps extends ChipBase {
  readonly variant: 'filter';
  /** Whether the filter is on. Exposed as `aria-pressed`; the on state takes the shared filled selection. */
  readonly selected: boolean;
  readonly onSelectedChange: (selected: boolean) => void;
}

export interface RemovableChipProps extends ChipBase {
  readonly variant: 'removable';
  readonly onRemove: () => void;
  /** Accessible name of the remove button. Defaults to "Remove <label>" for a text label. */
  readonly removeLabel?: string;
}

export type ChipProps = StaticChipProps | FilterChipProps | RemovableChipProps;

const REMOVE_ICON = <svg viewBox="0 0 24 24"><path d="m7.5 7.5 9 9M16.5 7.5l-9 9" /></svg>;

/**
 * Compact label. `static` is plain text; `filter` is a toggle button (`aria-pressed`); `removable` shows its label
 * and a separate remove button, which also answers Delete and Backspace while it has focus.
 */
export function Chip(props: ChipProps) {
  const { children, icon, size = 'md', disabled, className } = props;
  const base = cx('hq-chip', `hq-chip--${size}`, className);
  const body = <>{icon && <span className="hq-chip-icon" aria-hidden="true">{icon}</span>}<span className="hq-chip-label">{children}</span></>;

  if (props.variant === 'filter') {
    return (
      <button type="button" className={cx(base, 'hq-chip--filter')} aria-pressed={props.selected} disabled={disabled}
        onClick={() => props.onSelectedChange(!props.selected)}>{body}</button>
    );
  }
  if (props.variant === 'removable') {
    const name = props.removeLabel ?? (typeof children === 'string' ? `Remove ${children}` : 'Remove');
    return (
      <span className={cx(base, 'hq-chip--removable')} data-disabled={disabled || undefined}>
        {body}
        <button type="button" className="hq-chip-remove" aria-label={name} disabled={disabled} onClick={props.onRemove}
          onKeyDown={(event) => { if (event.key === 'Delete' || event.key === 'Backspace') { event.preventDefault(); props.onRemove(); } }}>
          <span aria-hidden="true">{REMOVE_ICON}</span>
        </button>
      </span>
    );
  }
  return <span className={cx(base, 'hq-chip--static')} data-disabled={disabled || undefined}>{body}</span>;
}
