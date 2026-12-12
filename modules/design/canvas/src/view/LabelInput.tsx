import { useLayoutEffect, useRef } from 'react';
import { MAX_LABEL, validLabel } from '../contract.ts';

/** Inline and inspector names share the same edit boundary. A blank placement label restores its source title. */
export function LabelInput({ value, label, disabled = false, allowEmpty = false, inline = false, onCommit, onFinish }: {
  value: string; label: string; disabled?: boolean; allowEmpty?: boolean; inline?: boolean;
  onCommit: (value: string) => void; onFinish?: (returnFocus: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const finish = useRef<'Enter' | 'Escape' | 'done' | null>(null);
  useLayoutEffect(() => {
    if (inline) { input.current?.focus({ preventScroll: true }); input.current?.select(); }
  }, [inline]);
  return <input ref={input} aria-label={label} disabled={disabled} defaultValue={value} maxLength={MAX_LABEL}
    aria-description={inline ? 'Enter to save, Escape to cancel' : undefined}
    autoComplete="off" spellCheck={false} onPointerDown={(event) => event.stopPropagation()}
    onFocus={() => { finish.current = null; }}
    onDoubleClick={(event) => event.stopPropagation()}
    onKeyDown={(event) => {
      event.stopPropagation();
      if (event.nativeEvent.isComposing || (event.key !== 'Enter' && event.key !== 'Escape')) return;
      event.preventDefault();
      finish.current = event.key;
      event.currentTarget.blur();
    }}
    onBlur={(event) => {
      const key = finish.current;
      if (key === 'done') return;
      finish.current = 'done';
      const next = event.currentTarget.value.trim();
      if (key !== 'Escape' && event.currentTarget.value !== value && next !== value && (validLabel(next) || (allowEmpty && !next))) {
        event.currentTarget.value = next || value;
        onCommit(next);
      } else event.currentTarget.value = value;
      onFinish?.(key !== null);
    }} />;
}
