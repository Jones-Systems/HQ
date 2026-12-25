import base from '/home/user/hq-wt/planner/vitest.config.ts';
import { fixes } from './fixes.mjs';
const on = (process.env.VARIANT ?? 'base') !== 'base' ? fixes : {};

const plugin = () => ({ name: 'variant', enforce: 'pre', transform(code, id) { for (const [s, f] of Object.entries(on)) if (id.split('?')[0].endsWith(s)) { const out = f(code); if (out === code) throw new Error('variant did not apply to ' + s); return out; } } });
export default { ...base, root: '/home/user/hq-wt/planner', cacheDir: '/tmp/claude-0/s/438329747010/scratchpad/planner/workui/vc-' + (process.env.VARIANT ?? 'base'), test: { ...base.test, fsModuleCache: false, projects: base.test.projects.map((p) => ({ ...p, root: '/home/user/hq-wt/planner', plugins: [...(p.plugins ?? []), plugin()] })) } };
