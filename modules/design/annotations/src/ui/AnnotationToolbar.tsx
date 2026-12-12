import { Button, Tooltip } from '@hq/ui';
import type { ComponentProps } from 'react';
import type { Tool } from '../editor.ts';
import { LIMITS } from '../validate.ts';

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

/** Pick and Cite are deliberately separate controls with separate shortcuts. */
export const TOOL_SPECS: readonly ToolSpec[] = [
  { tool: 'comment', label: 'Comment', shortcut: 'M', hint: 'Click a point or drag around an area' },
  { tool: 'label', label: 'Label', shortcut: 'L', hint: 'Click to place text on the screen' },
  { tool: 'box', label: 'Box', shortcut: 'B', hint: 'Drag a rectangle around a detail' },
  { tool: 'arrow', label: 'Arrow', shortcut: 'A', hint: 'Drag from the tail to the tip' },
  { tool: 'ink', label: 'Ink', shortcut: 'I', hint: 'Draw freehand' },
  { tool: 'eraser', label: 'Eraser', shortcut: 'E', hint: 'Click a drawn mark to erase it' },
  { tool: 'pick', label: 'Pick element', shortcut: 'P', hint: 'Click an element in the live preview' },
  { tool: 'cite', label: 'Cite text', shortcut: 'C', hint: 'Select text in the live preview' },
];

/** Keep the explanation reachable by keyboard even when the native control cannot receive focus. */
export function ReviewButton({ reason, title, children, ...props }: ComponentProps<typeof Button> & { reason?: string }) {
  const button = <Button size="sm" variant="ghost" {...props} disabled={!!reason} aria-description={reason}>{children}</Button>;
  if (reason) return <Tooltip content={reason}><span className="hqa-disabled" tabIndex={0} role="group"
    aria-label={`${props['aria-label'] ?? children} unavailable. ${reason}`}>{button}</span></Tooltip>;
  return title ? <Tooltip content={title}>{button}</Tooltip> : button;
}

export function AnnotationToolbar(props: ToolbarProps) {
  const { tool, liveAvailable, readOnly } = props;
  const locked = readOnly ? props.disabledReason ?? 'These annotations are read-only.' : undefined;
  return <div role="toolbar" aria-label="Annotation tools" className="hqa-tools">
    <ReviewButton data-tool="move" aria-pressed={tool === null} aria-keyshortcuts="V" title="Select, drag or resize a mark (V)"
      variant={tool === null ? 'primary' : 'ghost'} reason={locked} onClick={() => props.onTool(null)}>Move</ReviewButton>
    {TOOL_SPECS.map((spec) => {
      const needsLive = spec.tool === 'pick' || spec.tool === 'cite';
      const active = tool === spec.tool;
      return <ReviewButton key={spec.tool} data-tool={spec.tool} aria-pressed={active} aria-keyshortcuts={spec.shortcut}
        reason={needsLive && !liveAvailable ? `${spec.label} needs a live preview. Open Interactive to use it.` : locked}
        variant={active ? 'primary' : 'ghost'} title={`${spec.hint} (${spec.shortcut})`}
        onClick={() => props.onTool(active ? null : spec.tool)}>{spec.label}</ReviewButton>;
    })}
    <div className="hqa-history">
      <ReviewButton reason={locked ?? (!props.canUndo ? 'Make an edit to undo it.' : undefined)}
        aria-keyshortcuts="Control+Z Meta+Z" title="Undo the last edit (⌘/Ctrl Z)" onClick={props.onUndo}>Undo</ReviewButton>
      <ReviewButton reason={locked ?? (!props.canRedo ? 'Undo an edit to redo it.' : undefined)}
        aria-keyshortcuts="Control+Shift+Z Meta+Shift+Z" title="Redo the last edit (⇧ ⌘/Ctrl Z)" onClick={props.onRedo}>Redo</ReviewButton>
      <ReviewButton title="Copy notes and locations for this version" onClick={props.onCopy}>Copy</ReviewButton>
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
