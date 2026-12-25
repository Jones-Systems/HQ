import { defineConfig } from '/home/user/hq-wt/wiki/node_modules/vitest/dist/config.js';
// Same run as modules/design/app/vitest.config.ts, plus timing of each lazy section load. Nothing in the repository changes.
export default defineConfig({
  root: '/home/user/hq-wt/wiki/modules/design/app',
  plugins: [{
    name: 'variant', enforce: 'pre',
    transform(code, id) {
      // PRELOAD=1: import the section code with the test file, so its first transform is not inside a 1 s findBy wait.
      if (process.env.PRELOAD && id.endsWith('/return-comparison-journey.test.tsx')) {
        return `import '../closure-views.tsx'; import '../../sections/requests/View.tsx'; import '../views/AnnotationsView.tsx'; import '../views/CompareView.tsx';\n` + code;
      }
      // HOOK=1: run the section descriptors' own lazy view() in a beforeAll, after the composition, as the app does.
      if (process.env.HOOK && id.endsWith('/return-comparison-journey.test.tsx')) {
        return code.replace("beforeEach, expect,", "beforeAll, beforeEach, expect,") + `
import { designModule as requestsModule } from '../../../requests/design-module.ts';
import { designModule as annotationsModule } from '../../../annotations/design-module.ts';
beforeAll(async () => { await requestsModule.view(); await annotationsModule.view(); await import('../views/CompareView.tsx'); });
`;
      }
      // LONGFIND=1: nothing preloaded; only that one wait is longer, to see whether the page still arrives.
      if (process.env.LONGFIND && id.endsWith('/return-comparison-journey.test.tsx')) {
        const from = "findByLabelText<HTMLTextAreaElement>('What should change')";
        if (!code.includes(from)) throw new Error('marker moved');
        return code.replace(from, "findByLabelText<HTMLTextAreaElement>('What should change', {}, { timeout: 20000 })").replaceAll(/^it\(/gm, 'it.concurrent.skipIf(false)(').replaceAll('it.concurrent.skipIf(false)(', 'it(');
      }
    },
  }, {
    name: 'time-section-load', enforce: 'pre',
    transform(code, id) {
      if (!id.endsWith('/ui/src/view/SectionOutlet.tsx')) return;
      const from = 'lazy(async () => ({ default: await section.view() }))';
      if (!code.includes(from)) throw new Error('marker moved');
      return code.replace(from, `lazy(async () => { const t0 = performance.now(); const view = await section.view(); if (globalThis.process.env.DELAY && section.id === 'requests') await new Promise(r => setTimeout(r, Number(globalThis.process.env.DELAY)));
        process.stderr.write('SECTION ' + section.id + ' loaded in ' + Math.round(performance.now() - t0) + 'ms\\n'); return { default: view }; })`);
    },
  }],
  test: {
    maxWorkers: 2, include: ['compose/test/**/*.test.tsx'], environment: 'happy-dom', pool: 'threads', isolate: false,
    setupFiles: ['compose/test/vitest-setup.ts'], reporters: ['default'], fsModuleCache: false, testTimeout: Number(process.env.TT ?? 5000),
  },
});
