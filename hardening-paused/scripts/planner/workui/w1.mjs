import { open } from './lib.mjs';
const fix = process.argv[2] === 'fix';
const b = await open(fix ? { '/views/Review.tsx': (c) => c.replace("    event.preventDefault(); event.stopPropagation();\n    if (motivation) patch(", "    event.preventDefault(); event.stopPropagation();\n    if (event.repeat) return;\n    if (motivation) patch(") } : {}, fix ? 'w1fix' : 'base');
const row = "document.querySelector('[data-triage]').focus()";
const at = "(()=>{const a=document.activeElement;return a.dataset?.triage ? 'row '+a.dataset.triage : a.tagName+' '+(a.id||a.textContent.slice(0,30))})()";
const out = async (label) => console.log(label.padEnd(46), JSON.stringify(await b.ev('window.writes')), '| focus', await b.ev(at), '| nav', JSON.stringify(await b.ev('window.nav')), b.errors.length ? b.errors : '');
for (const lag of [0, 20]) {
  await b.go('page=review&n=8&lag=' + lag, '[data-triage]'); await b.ev(row); await b.hold('d', 4); await out(`hold D 0.63 s, ${lag} ms per write`);
  await b.go('page=review&n=8&lag=' + lag + '&k=n', '[data-triage]'); await b.ev(row); await b.hold('n', 5); await out(`hold N 0.67 s, ${lag} ms per write`);
}
await b.go('page=review&n=8&k=down', '[data-triage]'); await b.ev(row); await b.hold('ArrowDown', 4); await out('hold ArrowDown');
await b.go('page=review&n=8&k=taps', '[data-triage]'); await b.ev(row); for (let i = 0; i < 4; i++) { await b.down('d'); await b.sleep(60); await b.up('d'); await b.sleep(60); } await b.sleep(300); await out('tap D four times (120 ms apart)');
await b.go('page=review&n=3&k=btn', '[data-triage]'); await b.ev("[...document.querySelector('[data-triage]').querySelectorAll('button')].find(x=>x.textContent==='Done').focus()"); await b.hold('Enter', 3); await out('hold Enter on the Done button');
await b.go('page=review&n=1&k=last', '[data-triage]'); await b.ev(row); await b.hold('n', 0, { delay: 60 }); await b.hold('m', 4); await out('last capture: N, then hold M');
await b.close(); process.exit(0);
