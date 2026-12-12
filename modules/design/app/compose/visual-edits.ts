import type { AnnotationRef, Point, Rect, SourceFrame } from '../../annotations/src/contract.ts';
import { rectFromPoints } from '../../annotations/src/geometry.ts';
import { changeMark, within, type Handle } from '../../annotations/src/marks.ts';
import { LIMITS } from '../../annotations/src/validate.ts';
import { validRegion } from './preview-frame.ts';

type Frame = Pick<SourceFrame, 'scroll' | 'viewport'>;
export type EditFrame = Pick<SourceFrame, 'route' | 'state' | 'scroll' | 'viewport'>;
export interface EditArea {
  /** The source remains the annotation anchor, even when the proposed box moves. */
  readonly source: Rect;
  readonly box: Rect;
}
export interface VisualEdit {
  readonly area: EditArea | null;
  readonly text: string;
  readonly size: number;
  readonly weight: number;
  readonly align: 'left' | 'center' | 'right';
  readonly color: string;
  readonly fill: string;
  readonly radius: number;
  readonly note: string;
}

export const EMPTY_EDIT: VisualEdit = {
  area: null, text: '', size: 18, weight: 600, align: 'center', color: '#FFFFFF', fill: '#25354A', radius: 0, note: '',
};
export const WEIGHTS = [400, 500, 600, 700, 800];
export const HEX = /^#[0-9A-F]{6}$/u;

/** Whole document CSS pixels, including at a fractional scroll offset. DPR only affects image validation. */
export function editBounds({ scroll, viewport }: Frame): Rect {
  const x = Math.ceil(scroll.x), y = Math.ceil(scroll.y);
  return { x, y, width: Math.floor(scroll.x + viewport.w) - x, height: Math.floor(scroll.y + viewport.h) - y };
}

export function editPoint(frame: Frame, point: Point): Point {
  return within({ x: Math.round(point.x), y: Math.round(point.y) }, editBounds(frame));
}

export function selectArea(frame: Frame, start: Point, end: Point): EditArea | null {
  const a = editPoint(frame, start), b = editPoint(frame, end);
  if (!validRegion(a, b)) return null;
  const source = rectFromPoints(a, b);
  return { source, box: source };
}

export function adjustBox(frame: Frame, area: EditArea, handle: Handle, delta: Point): EditArea {
  const target = changeMark({ kind: 'region', rect: area.box }, handle, delta, editBounds(frame));
  return target.kind === 'region' ? { source: area.source, box: target.rect } : area;
}

function contains(bounds: Rect, rect: Rect) {
  const { x, y, width, height } = rect;
  return [x, y, width, height].every(Number.isSafeInteger) && width >= 1 && height >= 1
    && x >= bounds.x && y >= bounds.y && x + width <= bounds.x + bounds.width && y + height <= bounds.y + bounds.height;
}

function coordinates({ x, y, width, height }: Rect) {
  return `x ${x}, y ${y}, ${width} × ${height}`;
}

// The annotation stays an ordinary region. Quote each user string so whitespace, line breaks and
// literal instructions cannot be confused with the other lines of the implementation note.
const TITLE = 'Visual edit · local mockup · document CSS px';
export function visualNote(edit: VisualEdit, version: string): string {
  if (!edit.area) return '';
  return [
    TITLE,
    'Source ' + coordinates(edit.area.source),
    'Proposed ' + coordinates(edit.area.box),
    `Fill ${edit.fill} · radius ${edit.radius}px`,
    edit.text ? 'Replacement ' + JSON.stringify(edit.text) : 'Fill only',
    `Type system-ui · ${edit.size}px / 1.2 · weight ${edit.weight} · ${edit.align} · middle · ${edit.color}`,
    ...(edit.note ? ['Comment ' + JSON.stringify(edit.note)] : []),
    'Version ' + version,
  ].join('\n');
}

export function editProblem(frame: Frame, edit: VisualEdit, version: string): string | null {
  const { area, size, radius, weight, align, fill, color, text, note } = edit;
  if (!area) return 'Choose an area on the capture.';
  const bounds = editBounds(frame);
  if (!contains(bounds, area.source) || !contains(bounds, area.box)) return 'Keep both boxes inside the capture.';
  if (!HEX.test(fill) || !HEX.test(color)) return 'Use six hex digits for each color.';
  if (!Number.isInteger(size) || size < 1 || size > 512 || !Number.isInteger(radius) || radius < 0 || radius > 4096
    || !WEIGHTS.includes(weight) || !['left', 'center', 'right'].includes(align)) return 'Check the type and corner settings.';
  if ([text, note].some((value) => /[\u0000-\u0008\u000b-\u001f\u007f]|\p{Cs}/u.test(value))) return 'Remove unsupported characters from the text or comment.';
  const excess = visualNote(edit, version).length - LIMITS.note;
  return excess > 0 ? `Shorten the text or comment by ${excess} characters to fit this mark.` : null;
}

function unquote(line: string, label: string): string | null {
  if (!line.startsWith(label + ' "')) return null;
  try {
    const value: unknown = JSON.parse(line.slice(label.length + 1));
    return typeof value === 'string' ? value : null;
  } catch { return null; }
}

/** Reopen only our exact prose on its original version and region. All other notes remain plain comments. */
export function readVisualEdit(mark: AnnotationRef): VisualEdit | null {
  const { anchor, note } = mark;
  if (mark.kind !== 'box' || anchor.target.kind !== 'region' || note.length > LIMITS.note || !note.startsWith(TITLE + '\n')) return null;
  const lines = note.split('\n');
  if (lines.length !== 7 && lines.length !== 8) return null;
  const box = /^Proposed x (-?\d+), y (-?\d+), (\d+) × (\d+)$/u.exec(lines[2]!);
  const fill = /^Fill (#[0-9A-F]{6}) · radius (\d+)px$/u.exec(lines[3]!);
  const type = /^Type system-ui · (\d+)px \/ 1\.2 · weight (\d+) · (left|center|right) · middle · (#[0-9A-F]{6})$/u.exec(lines[5]!);
  const text = lines[4] === 'Fill only' ? '' : unquote(lines[4]!, 'Replacement');
  const comment = lines.length === 8 ? unquote(lines[6]!, 'Comment') : '';
  if (!box || !fill || !type || text === null || comment === null) return null;
  const edit: VisualEdit = {
    area: { source: anchor.target.rect, box: { x: Number(box[1]), y: Number(box[2]), width: Number(box[3]), height: Number(box[4]) } },
    fill: fill[1]!, radius: Number(fill[2]), text, size: Number(type[1]), weight: Number(type[2]),
    align: type[3] as VisualEdit['align'], color: type[4]!, note: comment,
  };
  return !editProblem(anchor, edit, anchor.versionId) && visualNote(edit, anchor.versionId) === note ? edit : null;
}
