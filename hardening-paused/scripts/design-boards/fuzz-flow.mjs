const r = '/home/user/hq-wt/design-boards/modules/design/flows/';
const M = await import(r + 'src/model.ts'); const E = await import(r + 'src/edges.ts'); const Map_ = await import(r + 'src/map.ts'); const B = await import(r + 'src/board-layout.ts'); const P = await import(r + 'src/player.ts'); const Pr = await import(r + 'src/presentation.ts');
const F = await import(r + 'test/fixtures.ts');
console.log(Object.keys(F).join(' '));
