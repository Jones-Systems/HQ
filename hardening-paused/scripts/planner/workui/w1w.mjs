import { open } from './lib.mjs';
const b = await open({}, 'n-base');
for (const [key, lag] of [['w', 0], ['w', 20], ['1', 0], ['1', 20]]) { await b.go(`page=review&n=8&lag=${lag}&k=${key}`, '[data-triage]'); await b.ev("document.querySelector('[data-triage]').focus()"); await b.hold(key, 5);
  const saved = await b.ev("window.snap().then(s=>{const i=s.items.find(x=>x.id==='it-0');return JSON.stringify({motivation:i.motivation,horizon:i.horizon,revision:i.revision})})"); console.log('hold', key, lag + ' ms per write:', (await b.ev('window.writes.length')), 'writes, saved', saved, 'nav', await b.ev('JSON.stringify(window.nav)')); }
await b.close(); process.exit(0);
