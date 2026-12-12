import { Fragment, type ReactNode } from 'react';
import { cx } from './cx';

export interface KbdProps {
  /** One key cap, for example `Esc` or `⌘`. */
  readonly children?: ReactNode;
  /** Several caps for one shortcut, for example `['Ctrl', 'K']`; assistive technology reads them joined by "plus". */
  readonly keys?: readonly string[];
  readonly className?: string;
}

/** A keyboard key as a native `<kbd>`, drawn as a small cap with a hairline edge, for shortcut hints and menus. */
export function Kbd({ children, keys, className }: KbdProps) {
  if (keys && keys.length > 0) {
    return (
      <span className={cx('hq-kbd-keys', className)}>
        {keys.map((key, index) => (
          <Fragment key={`${key}-${index}`}>
            {index > 0 && <span className="hq-sr-only"> plus </span>}
            <kbd className="hq-kbd">{key}</kbd>
          </Fragment>
        ))}
      </span>
    );
  }
  return <kbd className={cx('hq-kbd', className)}>{children}</kbd>;
}
