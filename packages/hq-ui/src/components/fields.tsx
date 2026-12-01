import {
  forwardRef, useId, type InputHTMLAttributes, type ReactNode, type Ref, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { FieldError } from '../feedback/FieldError';
import { cx } from './cx';

export type FieldSize = 'sm' | 'md' | 'lg';

/** Props shared by TextField and Select. */
export interface FieldCommonProps {
  /** Visible label and accessible name. Always required: a placeholder is never a label. */
  readonly label: ReactNode;
  /** Keeps the label for assistive technology but hides it visually (toolbars, table cells). */
  readonly hideLabel?: boolean;
  /** Help text, tied to the control with `aria-describedby`. */
  readonly description?: ReactNode;
  /** Error message: marks the control invalid and is announced with it. Nothing renders when empty. */
  readonly error?: ReactNode;
  /** Marks the control invalid without a message (for a message shown elsewhere). */
  readonly invalid?: boolean;
  /** Work in progress on this value (validating, saving): `aria-busy`, a spinner and a progress cursor. Stays editable. */
  readonly busy?: boolean;
  /** Control height: sm 24px, md 30px (default), lg 36px. */
  readonly size?: FieldSize;
  /** Leading content inside the control, for example a search glyph. Decorative; keep the label meaningful. */
  readonly startAdornment?: ReactNode;
  /** Trailing content inside the control, for example a unit or a clear button. */
  readonly endAdornment?: ReactNode;
  /** Class on the outer wrapper. */
  readonly className?: string;
}

type InputAttributes = Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'style' | 'className' | 'children'>;
type TextAreaAttributes = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'style' | 'className' | 'children'>;

export type TextFieldProps =
  | (FieldCommonProps & InputAttributes & { readonly multiline?: false })
  | (FieldCommonProps & TextAreaAttributes & { readonly multiline: true });

interface Shell {
  readonly id: string;
  readonly describedBy: string | undefined;
}

function useFieldIds(idProp: string | undefined, hasDescription: boolean, hasError: boolean, extra?: string): Shell & { errorId: string; descriptionId: string } {
  const generated = useId();
  const id = idProp ?? generated;
  const descriptionId = `${id}-description`;
  const errorId = `${id}-error`;
  const ids = [extra, hasDescription ? descriptionId : undefined, hasError ? errorId : undefined].filter(Boolean).join(' ');
  return { id, descriptionId, errorId, describedBy: ids || undefined };
}

function hasContent(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== '';
}

const SPINNER = <span className="hq-spinner hq-field-spinner" aria-hidden="true" />;

/**
 * Text input or, with `multiline`, a textarea. The label is always present (visually hidden on request), help and
 * error text are tied to the control, `error` and `invalid` set `aria-invalid`, `busy` sets `aria-busy`, and the
 * native `disabled` and `readOnly` attributes drive their styles. Focus draws the shared 2px ring around the control
 * (it also shows in forced-colours mode).
 */
export const TextField = forwardRef<HTMLInputElement | HTMLTextAreaElement, TextFieldProps>(function TextField(props, ref) {
  const {
    label, hideLabel, description, error, invalid, busy, size = 'md', startAdornment, endAdornment, className, multiline, id: idProp, ...rest
  } = props;
  const hasError = hasContent(error);
  const ids = useFieldIds(idProp, hasContent(description), hasError, (rest as { 'aria-describedby'?: string })['aria-describedby']);
  const isInvalid = invalid || hasError;
  const common = {
    id: ids.id,
    className: 'hq-field-input',
    'aria-invalid': isInvalid || undefined,
    'aria-describedby': ids.describedBy,
    'aria-busy': busy || undefined,
  };
  const disabled = (rest as { disabled?: boolean }).disabled;
  const readOnly = (rest as { readOnly?: boolean }).readOnly;
  return (
    <div className={cx('hq-field', `hq-field--${size}`, multiline && 'hq-field--multiline', isInvalid && 'hq-field--invalid', busy && 'hq-field--busy', className)}
      data-disabled={disabled || undefined} data-readonly={readOnly || undefined}>
      <label htmlFor={ids.id} className={cx('hq-field-label', hideLabel && 'hq-sr-only')}>{label}</label>
      <div className="hq-field-control">
        {startAdornment && <span className="hq-field-adornment" aria-hidden="true">{startAdornment}</span>}
        {multiline
          ? <textarea {...(rest as TextAreaAttributes)} {...common} ref={ref as Ref<HTMLTextAreaElement>} />
          : <input {...(rest as InputAttributes)} {...common} ref={ref as Ref<HTMLInputElement>} />}
        {busy && SPINNER}
        {endAdornment && <span className="hq-field-adornment">{endAdornment}</span>}
      </div>
      {hasContent(description) && <p id={ids.descriptionId} className="hq-field-description">{description}</p>}
      <FieldError id={ids.errorId}>{error}</FieldError>
    </div>
  );
});

/** A textarea with the same label, help, error, busy and state handling as `TextField`. */
export const TextArea = forwardRef<HTMLTextAreaElement, FieldCommonProps & TextAreaAttributes>(function TextArea(props, ref) {
  return <TextField {...props} multiline ref={ref} />;
});

export interface SelectOption {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

export type SelectProps = FieldCommonProps & Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'style' | 'className' | 'children'> & {
  /** Rendered as options; use `children` (native `<option>` and `<optgroup>`) for anything richer. */
  readonly options?: readonly SelectOption[];
  /** Shown while the value is empty (`""`); it cannot be chosen again once another option is picked. */
  readonly placeholder?: string;
  readonly children?: ReactNode;
};

const CHEVRON = <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>;

/** A styled native `<select>`: the platform supplies the list, keyboard behaviour and accessibility. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(props, ref) {
  const {
    label, hideLabel, description, error, invalid, busy, size = 'md', startAdornment, endAdornment, className, id: idProp,
    options, placeholder, children, ...rest
  } = props;
  const hasError = hasContent(error);
  const ids = useFieldIds(idProp, hasContent(description), hasError, rest['aria-describedby']);
  const isInvalid = invalid || hasError;
  return (
    <div className={cx('hq-field', 'hq-field--select', `hq-field--${size}`, isInvalid && 'hq-field--invalid', busy && 'hq-field--busy', className)}
      data-disabled={rest.disabled || undefined}>
      <label htmlFor={ids.id} className={cx('hq-field-label', hideLabel && 'hq-sr-only')}>{label}</label>
      <div className="hq-field-control">
        {startAdornment && <span className="hq-field-adornment" aria-hidden="true">{startAdornment}</span>}
        <select {...rest} id={ids.id} ref={ref} className="hq-field-input hq-select-input"
          aria-invalid={isInvalid || undefined} aria-describedby={ids.describedBy} aria-busy={busy || undefined}>
          {placeholder !== undefined && <option value="" disabled hidden>{placeholder}</option>}
          {options?.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
          {children}
        </select>
        {busy && SPINNER}
        {endAdornment && <span className="hq-field-adornment">{endAdornment}</span>}
        <span className="hq-field-chevron" aria-hidden="true">{CHEVRON}</span>
      </div>
      {hasContent(description) && <p id={ids.descriptionId} className="hq-field-description">{description}</p>}
      <FieldError id={ids.errorId}>{error}</FieldError>
    </div>
  );
});
