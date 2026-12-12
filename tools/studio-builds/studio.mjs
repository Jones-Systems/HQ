import { registerHooks } from 'node:module';

// The desktop sources use NodeNext .js imports. Resolve just their sibling
// imports to source so a build script needs neither Electron nor compiled HQ.
const base = new URL('../../apps/desktop/electron/studio-builds/', import.meta.url);
const parents = new Set(['index.ts', 'metadata.ts', 'png.ts'].map(name => new URL(name, base).href));
const hooks = registerHooks({
  resolve(specifier, context, nextResolve) {
    if (parents.has(context.parentURL) && /^\.\/(files|metadata|png)\.js$/.test(specifier)) {
      return nextResolve(specifier.slice(0, -3) + '.ts', context);
    }
    return nextResolve(specifier, context);
  },
});

async function load() {
  try {
    const files = await import(new URL('files.ts', base));
    const { folderBuild } = await import(new URL('metadata.ts', base));
    const { pngSize } = await import(new URL('png.ts', base));
    const { StudioBuildLibrary } = await import(new URL('index.ts', base));
    return { files, folderBuild, pngSize, StudioBuildLibrary };
  } finally {
    hooks.deregister();
  }
}

export const { files, folderBuild, pngSize, StudioBuildLibrary } = await load();
