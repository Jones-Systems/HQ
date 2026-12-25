const cut = (code) => { const start = code.indexOf('export function moveMenuEntries'), end = code.indexOf('/** Words for the live region'); if (start < 0 || end < 0) throw new Error('anchor'); return [code.slice(0, start), code.slice(end)]; };
/** B: the finding's own bench code, one WeakMap of positions per columns object. */
export const fast = (code) => { const [a, z] = cut(code); return a + `
const places = new WeakMap<BoardColumns, Map<string, { status: Status; index: number; count: number }>>();
export function moveMenuEntries(columns: BoardColumns, id: string): MoveMenuEntry[] {
  let map = places.get(columns);
  if (!map) { places.set(columns, map = new Map()); for (const s of STATUS_IDS) columns[s].forEach((item, index) => map!.set(item.id, { status: s, index, count: columns[s].length })); }
  const at = map.get(id);
  const entries: MoveMenuEntry[] = STATUS_IDS.map((status) => ({ id: 'status-' + status, label: 'Move to ' + STATUS_LABEL[status], intent: { type: 'status', status }, disabled: !at || status === at.status }));
  const first = !at || at.index === 0; const last = !at || at.index === at.count - 1;
  entries.push({ id: 'up', label: 'Move up', intent: { type: 'step', delta: -1 }, disabled: first }, { id: 'down', label: 'Move down', intent: { type: 'step', delta: 1 }, disabled: last },
    { id: 'top', label: 'Move to top', intent: { type: 'edge', edge: 'top' }, disabled: first }, { id: 'bottom', label: 'Move to bottom', intent: { type: 'edge', edge: 'bottom' }, disabled: last });
  return entries;
}
` + z; };
/** C: find the card once, then read every flag from its place. No cache. */
export const once = (code) => { const [a, z] = cut(code); return a + `
export function moveMenuEntries(columns: BoardColumns, id: string): MoveMenuEntry[] {
  const status = STATUS_IDS.find((candidate) => columns[candidate].some((item) => item.id === id));
  const index = status ? columns[status].findIndex((item) => item.id === id) : 0;
  const first = index === 0; const last = !status || index === columns[status].length - 1;
  const entries: MoveMenuEntry[] = STATUS_IDS.map((target) => ({ id: 'status-' + target, label: 'Move to ' + STATUS_LABEL[target], intent: { type: 'status', status: target }, disabled: !status || target === status }));
  entries.push({ id: 'up', label: 'Move up', intent: { type: 'step', delta: -1 }, disabled: first }, { id: 'down', label: 'Move down', intent: { type: 'step', delta: 1 }, disabled: last },
    { id: 'top', label: 'Move to top', intent: { type: 'edge', edge: 'top' }, disabled: first }, { id: 'bottom', label: 'Move to bottom', intent: { type: 'edge', edge: 'bottom' }, disabled: last });
  return entries;
}
` + z; };
/** D: leave moves.ts alone; keep the entries while the board has not changed. */
export const memo = (code) => code.replace("import { useId, type", "import { useId, useMemo, type").replace("const items = moveMenuEntries(columns, item.id).map(", "const entries = useMemo(() => moveMenuEntries(columns, item.id), [columns, item.id]);\n  const items = entries.map(");
export const byVariant = { base: {}, fast: { '/board/moves.ts': fast }, once: { '/board/moves.ts': once }, memo: { '/board/BoardCard.tsx': memo } };
