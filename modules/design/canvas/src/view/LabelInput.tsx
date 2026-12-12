import { useLayoutEffect, useRef } from 'react';
import { MAX_LABEL, validLabel } from '../contract.ts';

/** Inline and inspector names share the same edit boundary. A blank placement label restores its source title. */
export function LabelInput({ value, label, disabled = false, allowEmpty = false, inline = false, onCommit, onFinish }: {
  value: string; label: string; disabled?: boolean; allowEmpty?: boolean; inline?: boolean;
  onCommit: (value: string) => void; onFinish?: (returnFocus: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const returnFocus = useRef(false);
  useLayoutEffect(() => {
    if (inline) { input.current?.focus({ preventScroll: true }); input.current?.select(); }
  }, [inline]);
  return <input ref={input} aria-label={label} disabled={disabled} defaultValue={value} maxLength={MAX_LABEL}
    autoComplete="off" spellCheck={false} onPointerDown={(event) => event.stopPropagation()}
    onDoubleClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => {
      event.stopPropagation();
      if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
      event.preventDefault();
      if (event.key === 'Escape') event.currentTarget.value = value;
      returnFocus.current = true;
      event.currentTarget.blur();
    }}
    onBlur={(event) => {
      const next = event.currentTarget.value.trim();
      if (next !== value && (validLabel(next) || (allowEmpty && !next))) { event.currentTarget.value = next || value; onCommit(next); }
      else event.currentTarget.value = value;
      onFinish?.(returnFocus.current);
      returnFocus.current = false;
    }} />;
}
