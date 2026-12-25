import { createRequire } from 'node:module';
const W = '/home/user/hq-wt/work';
const fast = process.env.FAST === '1';
export default {
  root: '/tmp/claude-0/s/438329747010/scratchpad/work/bench', base: './', logLevel: 'warn',
  build: { outDir: fast ? 'dist-fast' : 'dist-base', emptyOutDir: true, minify: true },
  resolve: { alias: [
    { find: /^@work\/(.*)/, replacement: W + '/modules/work/$1' },
    { find: /^(react|react-dom)(\/.*)?$/, replacement: W + '/node_modules/$1$2' },
    { find: /^@hq\/(ui|contracts)(\/.*)?$/, replacement: W + '/node_modules/@hq/$1$2' },
  ] },
  server: { fs: { strict: false } },
  esbuild: { jsx: 'automatic' },
  plugins: fast ? [{ name: 'fast', enforce: 'pre', transform(code, id) {
    if (!id.endsWith('/modules/work/board/moves.ts')) return;
    const start = code.indexOf('export function moveMenuEntries');
    const end = code.indexOf('/** Words for the live region');
    if (start < 0 || end < 0) throw new Error('anchor');
    return code.slice(0, start) + `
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
` + code.slice(end);
  } }] : [],
};
