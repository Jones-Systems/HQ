import { chrome, serve, center } from './cdp.mjs';
const site = await serve('/tmp/claude-0/s/438329747010/scratchpad/design-boards/projects-dist');
const p = await chrome();
const btn = (t) => `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === ${JSON.stringify(t)})`;
const click = async (s) => { const c = await p.evaluate(center(s)); await p.click(c.x, c.y); };
const active = () => p.evaluate(`(() => { const a = document.activeElement; return a.tagName + ':' + (a.getAttribute('placeholder') ?? a.getAttribute('data-version') ?? a.textContent.slice(0, 40)); })()`);
try {
  if (process.argv[2] === 'reduce') await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await p.send('Page.navigate', { url: site.url });
  await p.waitFor('window.ready === true');
  await p.evaluate(`controller.openProject(controller.getSnapshot().registry.projects[0].id)`);
  await p.waitFor(`!!${btn('Add version')}`);
  for (const [name, form] of [['Add view', 'Add view'], ['Add version', 'Add version']]) {
    await click(btn(name)); await p.sleep(500);
    console.log(name, 'open, focus:', await active());
    await p.evaluate('focusLog.length = 0');
    await p.key('rawKeyDown', 'Escape', 'Escape', 27); await p.key('keyUp', 'Escape', 'Escape', 27);
    await p.sleep(30); console.log('  30 ms after Escape:', await active());
    await p.sleep(700); console.log('  after exit:', await active(), JSON.stringify(await p.evaluate('focusLog')));
  }
  await click(btn('Add version')); await p.sleep(500);
  await p.type('Second pass'); await p.evaluate('focusLog.length = 0');
  await p.key('rawKeyDown', 'Enter', 'Enter', 13, '\r'); await p.key('char', 'Enter', 'Enter', 13, '\r'); await p.key('keyUp', 'Enter', 'Enter', 13);
  await p.sleep(900);
  console.log('after adding a version:', await active(), JSON.stringify(await p.evaluate('focusLog')), 'versions', await p.evaluate(`controller.getSnapshot().active.content.versions.map(v => v.label).join('|')`));
} finally { await p.close(); site.close(); }
