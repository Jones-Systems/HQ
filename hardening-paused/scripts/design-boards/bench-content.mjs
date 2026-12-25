// parse / encode cost of a project document as versions grow.
const base = '/home/user/hq-wt/design-boards/modules/design/projects/';
const c = await import(base + 'src/content.ts');
console.log(Object.keys(c).join(' '));
