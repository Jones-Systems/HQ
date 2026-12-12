import { useCallback, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';
import { useControllableState } from './internal';

export interface SegmentedOption {
  readonly value: string;
  readonly label: ReactNode;
  /** Decorative glyph before the label. */
  readonly icon?: ReactNode;
  /** Accessible name when the label is not text (an icon-only segment). */
  readonly ariaLabel?: string;
  readonly disabled?: boolean;
}

export interface SegmentedControlProps {
  /** Accessible name of the group, for example "Calendar view". */
  readonly label: string;
  readonly options: readonly SegmentedOption[];
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  readonly size?: 'sm' | 'md';
  readonly disabled?: boolean;
  readonly className?: string;
}

/**
 * Mutually exclusive choice with radio semantics: a `radiogroup` of `radio` buttons with one tab stop (the chosen
 * segment, or the first enabled one when none is chosen). Arrow keys move choice and focus together, wrapping and
 * skipping disabled segments; Home and End jump. Segments share the width of the widest, so the selected fill
 * (the same filled selection as tabs, with no stripe) is one element that slides on `transform` between them, and
 * does not move under reduced motion.
 */
export function SegmentedControl({ label, options, value, defaultValue, onValueChange, size = 'md', disabled, className }: SegmentedControlProps) {
  const [current, setCurrent] = useControllableState<string>(value, defaultValue ?? '', onValueChange);
  const refs = useRef(new Map<string, HTMLButtonElement>());
  const enabled = options.filter((option) => !(disabled || option.disabled));
  const selectedIndex = options.findIndex((option) => option.value === current);
  const stop = enabled.find((option) => option.value === current) ?? enabled[0];

  const move = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const index = enabled.findIndex((option) => refs.current.get(option.value) === document.activeElement);
    const last = enabled.length - 1;
    let target = -1;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') target = index >= last ? 0 : index + 1;
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') target = index <= 0 ? last : index - 1;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = last;
    if (target === -1 || enabled.length === 0) return;
    event.preventDefault();
    const option = enabled[target]!;
    refs.current.get(option.value)?.focus();
    setCurrent(option.value);
  }, [enabled, setCurrent]);

  // Custom properties carry the thumb's place; React writes them through CSSOM, which the app CSP allows.
  const thumbPlace = { '--hq-seg-count': options.length, '--hq-seg-index': Math.max(0, selectedIndex) } as CSSProperties;

  return (
    <div role="radiogroup" aria-label={label} aria-disabled={disabled || undefined} data-empty={selectedIndex === -1 || undefined}
      className={cx('hq-segmented', `hq-segmented--${size}`, className)} style={thumbPlace} onKeyDown={move}>
      <span className="hq-segmented-thumb" aria-hidden="true" />
      {options.map((option) => {
        const off = Boolean(disabled || option.disabled);
        return (
          <button
            key={option.value}
            ref={(node) => { if (node) refs.current.set(option.value, node); else refs.current.delete(option.value); }}
            type="button"
            role="radio"
            aria-checked={option.value === current}
            aria-label={option.ariaLabel}
            disabled={off}
            tabIndex={option === stop ? 0 : -1}
            className="hq-segmented-item"
            onClick={() => setCurrent(option.value)}
          >
            {option.icon && <span className="hq-segmented-icon" aria-hidden="true">{option.icon}</span>}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
