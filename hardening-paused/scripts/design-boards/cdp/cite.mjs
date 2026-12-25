import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { stripTypeScriptTypes } from 'node:module';
import { chrome, center } from './cdp.mjs';
const DIR = '/home/user/hq-wt/design-boards/modules/design/annotations/src/preview-agent/';
const PAGE = `<!doctype html><html><head><style>body{margin:0;font:16px/20px sans-serif}p{margin:0 0 10px;width:300px}.hero{height:240px;width:600px;background:#cde}</style></head><body><main><p id="q">Ship the plan today.</p><div class="hero"></div><p id="n">Next section.</p></main><script type="module">import { installPreviewAgent } from '/agent/index.js'; window.ev=[]; window.agent = installPreviewAgent(window, { post: (e) => ev.push(e) }, { citeSettleMs: 50 }); agent.setMode('cite'); window.ok = true;</script></body></html>`;
const server = createServer(async (req, res) => {
  const m = /^\/agent\/([\w-]+)\.js$/.exec(req.url);
  if (req.url === '/') return res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
  if (m) return res.writeHead(200, { 'content-type': 'text/javascript' }).end(stripTypeScriptTypes(await readFile(DIR + m[1] + '.ts', 'utf8')).replace(/from '\.\/([\w-]+)\.ts'/g, "from './$1.js'"));
  res.writeHead(404).end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const p = await chrome();
try {
  await p.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
  await p.waitFor('window.ok === true');
  const drag = async (sel) => {
    const b = await p.evaluate(`(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('${sel}')); const b = r.getBoundingClientRect(); return { l: b.left, r: b.right, y: b.top + b.height / 2 }; })()`);
    await p.mouse('mouseMoved', b.l + 1, b.y, { button: 'none', buttons: 0 }); await p.mouse('mousePressed', b.l + 1, b.y);
    for (let i = 1; i <= 6; i++) await p.mouse('mouseMoved', b.l + 1 + (b.r + 20 - b.l) * i / 6, b.y);
    await p.mouse('mouseReleased', b.r + 21, b.y); await p.sleep(250);
  };
  await drag('#q');
  console.log('text box:', JSON.stringify(await p.evaluate(`(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('#q')); return r.getBoundingClientRect(); })()`)));
  console.log('hero box:', JSON.stringify(await p.evaluate(`document.querySelector('.hero').getBoundingClientRect()`)));
  console.log('cite event:', JSON.stringify(await p.evaluate(`ev.map(e => e.target)`)));
  console.log('resolve:', JSON.stringify(await p.evaluate(`agent.resolve([{ kind: 'text', quote: 'Ship the plan today.', prefix: '', suffix: 'Next section.' }]).results`)));
  // Same selection again after clearing it
  await p.click(500, 600); await p.sleep(150);
  await drag('#q');
  console.log('events after clearing and re-citing the same text:', await p.evaluate('ev.length'), JSON.stringify(await p.evaluate('getSelection().toString()')));
} finally { await p.close(); server.close(); }
