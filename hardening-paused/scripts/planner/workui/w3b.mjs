import { open } from './lib.mjs';
const b = await open({}, 'w3-base'); await b.go('page=calendar&n=1&status=next&date=2026-12-26', '[data-item-id="it-0"]'); await b.ev("document.querySelector('[data-item-id=\"it-0\"] button').focus()"); await b.down('ArrowDown', { mods: 1 }); await b.sleep(400);
console.log(await b.ev("JSON.stringify([window.writes,[...document.querySelectorAll('.hq-toast')].map(n=>n.textContent)])"), b.errors);
console.log(await b.ev("window.store.patch('it-0',{dates:[{id:'date-0',kind:'target',precision:'day',value:'2027-01-05',time:null,end_time:null,tz:null,note:''}]},1).then(o=>JSON.stringify(o))"));
await b.close(); process.exit(0);
