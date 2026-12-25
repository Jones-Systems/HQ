import { byVariant } from './variants.mjs';
const W = '/home/user/hq-wt/planner', v = process.env.VARIANT ?? 'base', T = byVariant[v];
export default { root: '/tmp/claude-0/s/438329747010/scratchpad/planner/bench2', base: './', logLevel: 'warn', cacheDir: 'cache-' + v,
  build: { outDir: 'dist-' + v, emptyOutDir: true, minify: true },
  resolve: { alias: [ { find: /^@work\/(.*)/, replacement: W + '/modules/work/$1' }, { find: /^(react|react-dom)(\/.*)?$/, replacement: W + '/node_modules/$1$2' }, { find: /^@hq\/(ui|contracts)(\/.*)?$/, replacement: W + '/node_modules/@hq/$1$2' } ] },
  esbuild: { jsx: 'automatic' },
  plugins: [{ name: 'variant', enforce: 'pre', transform(code, id) { for (const [s, f] of Object.entries(T)) if (id.endsWith(s)) { const out = f(code); if (out === code) throw new Error('variant did not apply'); return out; } } }] };
