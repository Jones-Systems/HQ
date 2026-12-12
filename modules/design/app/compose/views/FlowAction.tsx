import type { ComponentProps } from 'react';
import { Button, Tooltip } from '@hq/ui';

/** Keep unavailable actions discoverable with both the pointer and keyboard. */
export function FlowAction({ reason, hint, onClick, ...props }: ComponentProps<typeof Button> & {
  readonly reason?: string | null;
  readonly hint?: string;
}) {
  return <Tooltip content={reason || hint} disabled={!reason && !hint}>
    <Button size="sm" {...props} aria-disabled={reason ? true : undefined} onClick={reason ? undefined : onClick} />
  </Tooltip>;
}
