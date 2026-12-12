import { Button, Popover, Tooltip } from '@hq/ui';
import { useLayoutEffect, useRef, useState, type ComponentProps, type KeyboardEvent } from 'react';
import type { Tool } from '../editor.ts';
import { LIMITS } from '../validate.ts';
import { ReviewIcon } from './ReviewIcon.tsx';

export interface ToolbarProps {
  readonly tool: Tool | null;
  /** False for static captures; Pick and Cite need the live preview agent. */
  readonly liveAvailable: boolean;
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  readonly readOnly: boolean;
  readonly disabledReason?: string;
  readonly editAfterPlacement?: boolean;
  readonly pendingNote: string;
  readonly onTool: (tool: Tool | null) => void;
  readonly onUndo: () => void;
  readonly onRedo: () => void;
  readonly onCopy: () => void;
  readonly onPendingNote: (note: string) => void;
}

interface ToolSpec {
  readonly tool: Tool;
  readonly label: string;
  readonly shortcut: string;
  readonly hint: string;
}

const COMMENT: ToolSpec = { tool: 'comment', label: 'Comment', shortcut: 'M', hint: 'Click to comment or drag to mark an area.' };
const DRAWING: readonly ToolSpec[] = [
  { tool: 'label', label: 'Label', shortcut: 'L', hint: 'Click to place text on the screen' },
  { tool: 'box', label: 'Box', shortcut: 'B', hint: 'Drag a rectangle around a detail' },
  { tool: 'arrow', label: 'Arrow', shortcut: 'A', hint: 'Drag from the tail to the tip' },
  { tool: 'ink', label: 'Ink', shortcut: 'I', hint: 'Draw freehand' },
  { tool: 'eraser', label: 'Eraser', shortcut: 'E', hint: 'Click a drawn mark to erase it' },
];
/** Pick and Cite are deliberately separate controls with separate shortcuts. */
const LIVE: readonly ToolSpec[] = [
  { tool: 'pick', label: 'Pick element', shortcut: 'P', hint: 'Click an element in the live preview' },
  { tool: 'cite', label: 'Cite text', shortcut: 'C', hint: 'Select text in the live preview' },
];
export const TOOL_SPECS: readonly ToolSpec[] = [COMMENT, ...DRAWING, ...LIVE];

/** Keep the explanation reachable by keyboard even when the native control cannot receive focus. */
export function ReviewButton({ reason, title, children, ...props }: ComponentProps<typeof Button> & { reason?: string }) {
  const button = <Button size="sm" variant="ghost" {...props} disabled={!!reason} aria-description={reason}>{children}</Button>;
  if (reason) return <Tooltip content={reason}><span className="hqa-disabled" tabIndex={0} role="group"
    aria-label={`${props['aria-label'] ?? children} unavailable. ${reason}`}>{button}</span></Tooltip>;
  return title ? <Tooltip content={title}>{button}</Tooltip> : button;
}

const CONTROLS = 'button:not(:disabled), .hqa-disabled';
const FULL_TOOLBAR_EM = 90;

function navigateTools(event: KeyboardEvent<HTMLDivElement>) {
  if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
  const { key, currentTarget, target } = event;
  const vertical = currentTarget.classList.contains('hqa-extra');
  const previous = vertical ? 'ArrowUp' : 'ArrowLeft';
  const next = vertical ? 'ArrowDown' : 'ArrowRight';
  if (![previous, next, 'Home', 'End'].includes(key)) return;
  const items = Array.from(currentTarget.querySelectorAll<HTMLElement>(CONTROLS));
  const index = items.indexOf(target as HTMLElement);
  if (index < 0) return;
  event.preventDefault();
  const adjacent = (index + (key === previous ? -1 : 1) + items.length) % items.length;
  items[key === 'Home' ? 0 : key === 'End' ? items.length - 1 : adjacent]?.focus();
}

export function AnnotationToolbar(props: ToolbarProps) {
  const { tool, liveAvailable, readOnly } = props;
  const locked = readOnly ? props.disabledReason ?? 'These annotations are read-only.' : undefined;
  const bar = useRef<HTMLDivElement>(null);
  const extra = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const node = bar.current;
    if (!node) return;
    const measure = () => {
      if (!node.clientWidth) return;
      const narrow = node.clientWidth < FULL_TOOLBAR_EM * (parseFloat(getComputedStyle(node).fontSize) || 12);
      if (narrow === compact) return;
      const active = node.ownerDocument.activeElement;
      if (extra.current?.contains(active) || node.querySelector('.hqa-more') === active) {
        node.querySelector<HTMLElement>(CONTROLS)?.focus();
      }
      setCompact(narrow);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [compact]);

  const current = tool && tool !== 'comment' ? TOOL_SPECS.find((item) => item.tool === tool) : undefined;
  const choice = (spec: ToolSpec, close?: () => void) => {
    const needsLive = spec.tool === 'pick' || spec.tool === 'cite';
    const active = tool === spec.tool;
    return <ReviewButton key={spec.tool} data-tool={spec.tool} aria-label={spec.label} aria-pressed={active} aria-keyshortcuts={spec.shortcut}
      reason={needsLive && !liveAvailable ? `${spec.label} needs a live preview. Open Interactive to use it.` : locked}
      title={close ? undefined : `${spec.hint} (${spec.shortcut})`}
      onClick={() => { close?.(); props.onTool(active ? null : spec.tool); }}>
      <ReviewIcon name={spec.tool} />{spec.label}{close && <kbd aria-hidden="true">{spec.shortcut}</kbd>}
    </ReviewButton>;
  };
  const more = (close?: () => void) => <div className="hqa-extra" ref={extra}
    onKeyDown={close ? navigateTools : undefined}
    onBlur={close ? (event) => {
      if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)
        && !bar.current?.contains(event.relatedTarget)) close();
    } : undefined}>
    <div role="group" aria-label="Drawing tools" className="hqa-tool-group">
      {DRAWING.map((spec) => choice(spec, close))}
    </div>
    <div role="group" aria-label="Live preview tools" className="hqa-tool-group hqa-live">
      <span>Live preview</span>
      {LIVE.map((spec) => choice(spec, close))}
    </div>
  </div>;
  return <div role="toolbar" aria-label="Annotation tools" className="hqa-tools" ref={bar} onKeyDown={navigateTools}>
    <div className="hqa-tool-group" role="group" aria-label="Review tools">
      {choice(COMMENT)}
      <ReviewButton data-tool="move" aria-label="Move" aria-pressed={tool === null} aria-keyshortcuts="V"
        title="Select, drag or resize a mark (V)" reason={locked} onClick={() => props.onTool(null)}>
        <ReviewIcon name="move" />Move
      </ReviewButton>
    </div>
    {compact ? <Popover label="More annotation tools" className="hqa-tool-popover"
      trigger={<Button className="hqa-more" variant="ghost" size="sm" data-current={current?.tool}
        aria-label={current ? `More tools, ${current.label} selected` : 'More tools'}>
        {current && <ReviewIcon name={current.tool} />}{current?.label ?? 'More tools'}<ReviewIcon name="down" />
      </Button>}>
      {({ close }) => more(close)}
    </Popover> : more()}
    <div className="hqa-history" role="group" aria-label="History and copy">
      <ReviewButton aria-label="Undo" reason={locked ?? (!props.canUndo ? 'Make an edit to undo it.' : undefined)}
        aria-keyshortcuts="Control+Z Meta+Z" title="Undo the last edit (⌘/Ctrl Z)" onClick={props.onUndo}>
        <ReviewIcon name="undo" /><span>Undo</span>
      </ReviewButton>
      <ReviewButton aria-label="Redo" reason={locked ?? (!props.canRedo ? 'Undo an edit to redo it.' : undefined)}
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z" title="Redo the last edit (⇧ ⌘/Ctrl Z)" onClick={props.onRedo}>
        <ReviewIcon name="redo" /><span>Redo</span>
      </ReviewButton>
      <ReviewButton aria-label="Copy" title="Copy notes and locations for this version" onClick={props.onCopy}>
        <ReviewIcon name="copy" /><span>Copy</span>
      </ReviewButton>
    </div>
    {!props.editAfterPlacement && <label className="hqa-next-note">Note for next mark
      <input type="text" value={props.pendingNote} disabled={readOnly} maxLength={LIMITS.note}
        onChange={(event) => props.onPendingNote(event.target.value)} />
    </label>}
  </div>;
}

export function toolForKey(key: string): Tool | undefined {
  return TOOL_SPECS.find((spec) => spec.shortcut.toLowerCase() === key.toLowerCase())?.tool;
}
