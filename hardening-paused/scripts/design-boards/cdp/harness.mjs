import { spawn } from 'node:child_process';
import { chrome } from './cdp.mjs';
const child = spawn(process.execPath, ['/home/user/hq-wt/design-boards/modules/design/annotations/test/browser/harness.ts', '43917'], { stdio: ['ignore', 'pipe', 'pipe'] });
let out = ''; child.stdout.on('data', (d) => { out += d; }); child.stderr.on('data', (d) => { out += d; });
for (let i = 0; i < 100 && !/http:\/\/\S+/.test(out); i++) await new Promise((r) => setTimeout(r, 50));
console.log(out.trim());
const url = /http:\/\/[^\s/]+\/?/.exec(out)[0];
const p = await chrome();
try {
  await p.send('Log.enable'); await p.send('Network.enable');
  await p.send('Page.navigate', { url }); await p.sleep(1500);
  console.log('__ready:', await p.evaluate('window.__ready ?? null'), '__agent:', await p.evaluate('typeof window.__agent'));
  for (const e of p.events) {
    if (e.method === 'Network.responseReceived' && e.params.response.status >= 400) console.log(e.params.response.status, e.params.response.url);
    if (e.method === 'Log.entryAdded') console.log(e.params.entry.text, e.params.entry.url ?? '');
    if (e.method === 'Runtime.exceptionThrown') console.log(e.params.exceptionDetails.exception?.description);
  }
} finally { await p.close(); child.kill(); }
