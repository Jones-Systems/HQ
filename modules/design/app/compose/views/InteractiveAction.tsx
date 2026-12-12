import { useId } from 'react';
import { Button, type ButtonProps } from '@hq/ui';

interface ActionProps extends ButtonProps {
  readonly reason: string | null;
  readonly explain?: (reason: string | null) => void;
}

/** Keep a disabled control discoverable. The toolbar explains it in its own row, never over the native view. */
export function InteractiveAction({ reason, explain, children, ...props }: ActionProps) {
  const id = useId();
  // Keep the same button mounted while catalog or storage reads temporarily disable it.
  return <span className={reason ? 'hqw-blocked' : 'hqw-action'} tabIndex={reason ? 0 : undefined} role={reason ? 'group' : undefined}
    aria-disabled={!!reason || undefined} aria-describedby={reason ? id : undefined}
    aria-label={reason ? props['aria-label'] ?? (typeof children === 'string' ? children : undefined) : undefined}
    onMouseEnter={() => explain?.(reason)} onMouseLeave={() => explain?.(null)}
    onFocus={() => explain?.(reason)} onBlur={() => explain?.(null)}>
    <Button size="sm" {...props} disabled={!!reason || props.disabled} aria-describedby={reason ? id : props['aria-describedby']}>{children}</Button>
    {reason && <span id={id} className={explain ? 'hqw-visually-hidden' : 'hqw-reason'}>{reason}</span>}
  </span>;
}
