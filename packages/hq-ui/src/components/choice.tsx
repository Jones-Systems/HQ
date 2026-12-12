import {
  forwardRef, useCallback, useId, useLayoutEffect, useRef, type InputHTMLAttributes, type KeyboardEvent, type MouseEvent, type ReactNode,
} from 'react';
import { FieldError } from '../feedback/FieldError';
import { cx } from './cx';
import { mergeRefs, useControllableState } from './internal';

function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== '';
}

const CHECK_MARK = <svg className="hq-check-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 12.5 4 4 9-9.5" /></svg>;
const DASH_MARK = <svg className="hq-check-dash" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12" /></svg>;

interface ChoiceCommon {
  /** Visible label and accessible name. */
  readonly label: ReactNode;
  readonly hideLabel?: boolean;
  /** Help text, tied to the control with `aria-describedby`. */
  readonly description?: ReactNode;
  readonly className?: string;
}

type NativeInput = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'style' | 'className' | 'children' | 'size' | 'role'>;

export type CheckboxProps = ChoiceCommon & NativeInput & {
  /** Error message: marks the checkbox invalid. */
  readonly error?: ReactNode;
  readonly invalid?: boolean;
  /** Mixed state: shown with a dash and exposed as `aria-checked="mixed"` until the user changes it. */
  readonly indeterminate?: boolean;
};

/**
 * Native checkbox drawn by the kit: Space toggles, the browser owns form participation, and `disabled`, `required`,
 * `readOnly` (focusable, cannot change), `invalid` and `indeterminate` all show. The tick pops in with the snappy
 * spring and is an SVG, so it survives forced-colours mode.
 */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(props, ref) {
  const { label, hideLabel, description, error, invalid, indeterminate, readOnly, className, id: idProp, onClick, onChange, ...rest } = props;
  const generated = useId();
  const id = idProp ?? generated;
  const hasError = hasContent(error);
  const isInvalid = invalid || hasError;
  const describedBy = [rest['aria-describedby'], hasContent(description) ? `${id}-description` : undefined, hasError ? `${id}-error` : undefined].filter(Boolean).join(' ') || undefined;
  const input = useRef<HTMLInputElement | null>(null);
  useLayoutEffect(() => { if (input.current) input.current.indeterminate = Boolean(indeterminate); }, [indeterminate, rest.checked]);
  const guard = (event: MouseEvent<HTMLInputElement>) => {
    if (readOnly) { event.preventDefault(); return; }
    onClick?.(event);
  };
  return (
    <div className={cx('hq-choice', 'hq-check', isInvalid && 'hq-choice--invalid', className)} data-disabled={rest.disabled || undefined} data-readonly={readOnly || undefined}>
      <label className="hq-choice-row" htmlFor={id}>
        <span className="hq-check-control">
          <input {...rest} id={id} ref={mergeRefs(ref, input)} type="checkbox" className="hq-check-input" aria-describedby={describedBy}
            aria-invalid={isInvalid || undefined} aria-readonly={readOnly || undefined} onClick={guard}
            onChange={(event) => { if (!readOnly) onChange?.(event); }} />
          {CHECK_MARK}
          {DASH_MARK}
        </span>
        <span className={cx('hq-choice-label', hideLabel && 'hq-sr-only')}>{label}</span>
      </label>
      {hasContent(description) && <p id={`${id}-description`} className="hq-choice-description">{description}</p>}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
});

export interface SwitchProps extends ChoiceCommon, NativeInput {
  /** Convenience for the new state, in addition to `onChange`. */
  readonly onCheckedChange?: (checked: boolean) => void;
  /** A change is being applied (saving a setting): `aria-busy`, a spinner on the thumb, and toggling is ignored. */
  readonly busy?: boolean;
}

/**
 * On/off setting that takes effect immediately. A native checkbox with `role="switch"`, so Space toggles, form
 * participation and `disabled` work natively. `readOnly` stays focusable but cannot change; `busy` ignores input
 * while a change is being applied. The thumb slides on `transform` with the snappy spring.
 */
export const Switch = forwardRef<HTMLInputElement, SwitchProps>(function Switch(props, ref) {
  const { label, hideLabel, description, busy, readOnly, className, id: idProp, onChange, onCheckedChange, onClick, ...rest } = props;
  const generated = useId();
  const id = idProp ?? generated;
  const describedBy = [rest['aria-describedby'], hasContent(description) ? `${id}-description` : undefined].filter(Boolean).join(' ') || undefined;
  const locked = Boolean(readOnly || busy);
  return (
    <div className={cx('hq-choice', 'hq-switch', busy && 'hq-switch--busy', className)} data-disabled={rest.disabled || undefined} data-readonly={readOnly || undefined}>
      <label className="hq-choice-row" htmlFor={id}>
        <span className="hq-switch-control">
          <input {...rest} id={id} ref={ref} type="checkbox" role="switch" className="hq-switch-input" aria-describedby={describedBy}
            aria-busy={busy || undefined} aria-readonly={readOnly || undefined}
            onClick={(event) => { if (locked) { event.preventDefault(); return; } onClick?.(event); }}
            // React reports a checkbox change from the click even when the click is cancelled, so a locked switch must ignore it here too.
            onChange={(event) => { if (locked) return; onChange?.(event); onCheckedChange?.(event.currentTarget.checked); }} />
          <span className="hq-switch-thumb" aria-hidden="true">{busy && <span className="hq-spinner" />}</span>
        </span>
        <span className={cx('hq-choice-label', hideLabel && 'hq-sr-only')}>{label}</span>
      </label>
      {hasContent(description) && <p id={`${id}-description`} className="hq-choice-description">{description}</p>}
    </div>
  );
});

export interface RadioOption {
  readonly value: string;
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly disabled?: boolean;
}

export interface RadioGroupProps {
  /** Visible group label and accessible name. */
  readonly label: ReactNode;
  readonly hideLabel?: boolean;
  readonly options: readonly RadioOption[];
  readonly value?: string;
  readonly defaultValue?: string;
  readonly onValueChange?: (value: string) => void;
  /** Shared `name` for form participation. Generated when omitted. */
  readonly name?: string;
  readonly orientation?: 'vertical' | 'horizontal';
  readonly disabled?: boolean;
  /** Focusable and readable, but the choice cannot change. */
  readonly readOnly?: boolean;
  readonly required?: boolean;
  readonly description?: ReactNode;
  readonly error?: ReactNode;
  readonly invalid?: boolean;
  readonly className?: string;
}

/**
 * Radio group with one tab stop: the chosen radio (or the first enabled one when none is chosen) is the stop, and
 * Arrow keys move the choice and focus together, wrapping and skipping disabled options (Home and End jump).
 */
export function RadioGroup({
  label, hideLabel, options, value, defaultValue, onValueChange, name, orientation = 'vertical', disabled, readOnly, required,
  description, error, invalid, className,
}: RadioGroupProps) {
  const id = useId();
  const groupName = name ?? `${id}-group`;
  const [current, setCurrent] = useControllableState<string>(value, defaultValue ?? '', onValueChange);
  const refs = useRef(new Map<string, HTMLInputElement>());
  const hasError = hasContent(error);
  const isInvalid = invalid || hasError;
  const enabled = options.filter((option) => !(disabled || option.disabled));
  const stop = enabled.find((option) => option.value === current) ?? enabled[0];
  const describedBy = [hasContent(description) ? `${id}-description` : undefined, hasError ? `${id}-error` : undefined].filter(Boolean).join(' ') || undefined;

  const move = useCallback((event: KeyboardEvent<HTMLDivElement>) => {
    const keys = orientation === 'horizontal'
      ? { next: ['ArrowRight', 'ArrowDown'], prev: ['ArrowLeft', 'ArrowUp'] }
      : { next: ['ArrowDown', 'ArrowRight'], prev: ['ArrowUp', 'ArrowLeft'] };
    const index = enabled.findIndex((option) => refs.current.get(option.value) === document.activeElement);
    const last = enabled.length - 1;
    let target = -1;
    if (keys.next.includes(event.key)) target = index >= last ? 0 : index + 1;
    else if (keys.prev.includes(event.key)) target = index <= 0 ? last : index - 1;
    else if (event.key === 'Home') target = 0;
    else if (event.key === 'End') target = last;
    if (target === -1 || enabled.length === 0) return;
    event.preventDefault();
    const option = enabled[target]!;
    refs.current.get(option.value)?.focus();
    if (!readOnly) setCurrent(option.value);
  }, [enabled, orientation, readOnly, setCurrent]);

  return (
    <div className={cx('hq-radiogroup', `hq-radiogroup--${orientation}`, isInvalid && 'hq-choice--invalid', className)} data-disabled={disabled || undefined} data-readonly={readOnly || undefined}>
      <span id={`${id}-label`} className={cx('hq-field-label', hideLabel && 'hq-sr-only')}>{label}</span>
      <div role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={describedBy} aria-invalid={isInvalid || undefined}
        aria-required={required || undefined} aria-readonly={readOnly || undefined} aria-disabled={disabled || undefined}
        aria-orientation={orientation} className="hq-radiogroup-options" onKeyDown={move}>
        {options.map((option) => {
          const optionId = `${id}-${option.value}`;
          const off = Boolean(disabled || option.disabled);
          return (
            <div key={option.value} className="hq-choice hq-radio" data-disabled={off || undefined}>
              <label className="hq-choice-row" htmlFor={optionId}>
                <span className="hq-radio-control">
                  <input id={optionId} ref={(node) => { if (node) refs.current.set(option.value, node); else refs.current.delete(option.value); }}
                    type="radio" className="hq-radio-input" name={groupName} value={option.value} checked={current === option.value}
                    disabled={off} required={required} tabIndex={option === stop ? 0 : -1}
                    aria-describedby={option.description ? `${optionId}-description` : undefined}
                    onClick={(event) => { if (readOnly) event.preventDefault(); }}
                    onChange={() => { if (!readOnly) setCurrent(option.value); }} />
                  <span className="hq-radio-dot" aria-hidden="true" />
                </span>
                <span className="hq-choice-label">{option.label}</span>
              </label>
              {option.description && <p id={`${optionId}-description`} className="hq-choice-description">{option.description}</p>}
            </div>
          );
        })}
      </div>
      {hasContent(description) && <p id={`${id}-description`} className="hq-field-description">{description}</p>}
      <FieldError id={`${id}-error`}>{error}</FieldError>
    </div>
  );
}
