/** `@hq/ui`: Shared visual-system tokens, the contrast helper and accessible primitives (task.ui-kit.001). */

// Loading the kit loads the tokens and the class-scoped component styles. The tokens declare only `--hq-*`
// custom properties, `color-scheme` on `:root` / `[data-theme]`, and the RS-2 `[data-hq-content]` well rules.
// `tokens/t0-bridge.css` is deliberately not loaded here: it redefines T0 shell names and is the shell owner's.
import './tokens/hq-tokens.css';
import './components/hq-ui.css';
import './components/controls.css';
import './components/overlays.css';
import './motion/motion.css';
import './feedback/feedback.css';
import './references/references.css';

export * from './components';
export * from './motion';
export * from './feedback';
export * from './contrast';
export * from './palettes';
export * from './tokens';
export { ReferenceChip, type ReferenceChipProps } from './references/ReferenceChip';
export { LinkList, type LinkListProps } from './references/LinkList';
export { LinkPicker, type LinkPickerProps } from './references/LinkPicker';
export { REFERENCE_STATUSES, referenceKey, type ReferenceStatus, type ReferenceResolution, type ReferencePort,
  type ReturnContext, type ReferenceEntry, type ReferenceUndo, type ReferenceSnapshotUpdate } from './references/types';
export { REFERENCE_MAX_AGE_MS } from './references/freshness';

export { TimeGrid, CALENDAR_DEFAULT_BLOCK_MINUTES, type TimeGridProps } from './calendar/TimeGrid';
export { calendarGridSnap, calendarInitialMinute, calendarOverlaps, calendarZonedParts, CALENDAR_HOUR_HEIGHT, layoutCalendarEvents, type CalendarGridEvent, type CalendarGridPosition } from './calendar/geometry';
export * from './panel';
export * from './nav';
