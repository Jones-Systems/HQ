// Builds the render job list. node jobs.mjs [filter] > jobs.json
const screens = ['design', 'work', 'settings', 'palette', 'palette-none', 'palette-dark', 'shortcuts', 'sources', 'status', 'gs-open', 'gs-folded', 'gs-progress', 'settings-locked', 'settings-updates', 'recovery'];
const boards = ['d1', 'd2', 'd6', 'd7'];
const fc = ['design', 'palette', 'sources', 'settings-locked', 'gs-open'];
const f = process.argv[2] ? new RegExp(process.argv[2]) : null;
const jobs = [];
for (const s of screens) for (const t of ['light', 'dark']) {
  jobs.push({ out: `renders/${s}-${t}.png`, query: `screen=${s}&theme=${t}`, w: 1440, h: 900 });
  jobs.push({ out: `renders/${s}-narrow-${t}.png`, query: `screen=${s}&theme=${t}`, w: 760, h: 560 });
}
for (const b of boards) {
  jobs.push({ out: `renders/${b}-board-light.png`, query: `screen=${b}-board&theme=light`, w: 1440, h: 900, wait: 500 });
  jobs.push({ out: `renders/${b}-board-narrow-light.png`, query: `screen=${b}-board&theme=light`, w: 760, h: 560, wait: 500 });
}
for (const s of fc) for (const t of ['dark', 'light']) jobs.push({ out: `renders/fc-${s}-${t}.png`, query: `screen=${s}&theme=${t}`, w: 1440, h: 900, forced: t });
jobs.push({ out: 'renders/fc-gs-open-narrow-dark.png', query: 'screen=gs-open&theme=dark', w: 760, h: 560, forced: 'dark' });
jobs.push({ out: 'renders/contrast-light.png', query: 'screen=contrast&theme=light', w: 1440, h: 900 });
jobs.push({ out: 'renders/gallery-light.png', query: 'theme=light', w: 1440, h: 900, wait: 800 });
console.log(JSON.stringify(f ? jobs.filter(j => f.test(j.out)) : jobs, null, 0));
