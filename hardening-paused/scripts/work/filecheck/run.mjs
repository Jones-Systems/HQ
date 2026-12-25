import { writeFileSync, chmodSync, chownSync, rmSync, mkdirSync, unlinkSync } from 'node:fs';
import { open } from './lib.mjs';
const dir = '/dev/shm/work-filecheck/files'; mkdirSync(dir, { recursive: true }); chmodSync(dir, 0o777);
const put = (name, text, mode = 0o644) => { writeFileSync(`${dir}/${name}`, text); chmodSync(`${dir}/${name}`, mode); return `${dir}/${name}`; };
const page = await open({}, 'file');
const choose = async (files) => { const { root } = await page.send('DOM.getDocument'); const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector: '#slot' }); const r = await page.send('DOM.setFileInputFiles', { nodeId, files }); if (r?.message) console.log('cdp', r.message); };
const state = () => page.ev(`JSON.stringify({ previews: [...document.querySelectorAll('.sw-preview-origin')].map(e => e.textContent), error: document.querySelector('[role=alert]')?.textContent ?? null, invalid: document.querySelector('#slot').getAttribute('aria-invalid'), unhandled: window.lost })`);
try {
  await page.go('a', '#ready'); await choose([put('ok.json', '{"a":1}')]); await page.sleep(500); console.log('readable file          ', await state());
  await page.go('b', '#ready'); await choose([put('locked.json', '{"a":1}', 0o000)]); await page.sleep(500); console.log('no read permission      ', await state());
  await page.go('c', '#ready'); await choose([put('one.json', '{"a":1}'), put('locked2.json', '{"a":1}', 0o000), put('three.json', '{"a":1}')]); await page.sleep(500); console.log('3 chosen, 2nd unreadable', await state());
  // Hold the page back between choosing and reading, then delete or change the file, as a slow page or a syncing folder would.
  for (const [q, what] of [['d', 'deleted'], ['e', 'changed']]) {
    await page.go(q, '#ready');
    await page.ev(`{ const real = File.prototype.text; File.prototype.text = function () { return new Promise(r => setTimeout(r, 1500)).then(() => real.call(this)); }; }`);
    const f = put(`${what}.json`, '{"a":1}'); await choose([f]); await page.sleep(300);
    if (what === 'deleted') unlinkSync(f); else writeFileSync(f, '{"a":1,"b":22222}');
    await page.sleep(2200); console.log(`${what} before the read   `, await state());
  }
} finally { await page.close(); }
