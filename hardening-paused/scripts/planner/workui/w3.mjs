import { open } from './lib.mjs';
const variant = process.argv[2] ?? 'base';
const fix = (c) => c.replace("    const value = (patch.dates!.find((d) => d.id === entry.id) as PlanningDate).value;\n    if (Number(value.slice(5, 7)) !== month", "    const reason = planningBlock(env.store.getState(), item);\n    if (reason) { env.announce(reason); return; }\n    const value = (patch.dates!.find((d) => d.id === entry.id) as PlanningDate).value;\n    if (Number(value.slice(5, 7)) !== month");
const b = await open(variant === 'fix' ? { '/views/Calendar.tsx': fix } : {}, 'w3-' + variant);
const see = "(()=>{const t=document.querySelector('.wv-body h2, .wv-body .wk-page-title')?.textContent;const c=document.querySelector('[data-item-id=\"it-0\"]');const a=document.activeElement;return JSON.stringify({title:t,chip:c?(c.closest('[data-day]')?.dataset.day??c.closest('[data-time-day]')?.dataset.timeDay??'shown'):'NOT SHOWN',focus:a===document.body?'LOST (body)':a.closest('[data-item-id],[data-event-id]')?'chip':a.tagName+' '+(a.id||a.className).slice(0,30),said:[...document.querySelectorAll('.wv > [role=status]')].map(n=>n.textContent.replace(/\\u200b/g,'')).join('|'),writes:window.writes.length})})()";
const focus = "document.querySelector('[data-item-id=\"it-0\"] button').focus()";
const ALT = 1; const tap = async (k) => { await b.down(k, { mods: ALT }); await b.up(k, ALT); await b.sleep(250); };
const show = async (l) => console.log(l.padEnd(58), await b.ev(see), b.errors.length ? b.errors.splice(0) : '');
let k = 0; const go = (q) => b.go('page=calendar&n=1&status=next&' + q + '&k=' + ++k, '[data-item-id="it-0"],[data-event-id]');
await go('date=2026-12-26&lag=1500'); await b.ev(focus); await tap('ArrowLeft'); await show('still saving: first change sent'); await tap('ArrowDown'); await show('still saving: Alt+Down (would cross the month)'); await b.sleep(1500); await show('  ... after the first change is saved');
await go('date=2026-12-26'); await b.ev(focus); await b.ev('window.down=true; window.store.poll()'); await b.sleep(300); await b.ev(focus); await tap('ArrowDown'); await show('Planner offline: Alt+Down');
await go('date=2026-12-26'); await b.ev(focus); await tap('ArrowDown'); await show('allowed: Alt+Down into January'); await tap('ArrowUp'); await show('allowed: Alt+Up back into December');
for (const lag of [0, 60, 250]) { await go('date=2026-12-26&lag=' + lag); await b.ev(focus); await b.hold('ArrowRight', 12, { mods: ALT }); await b.sleep(400); await show(`hold Alt+Right 0.9 s, ${lag} ms per write`); }
await go('date=2026-12-26&lag=200'); await b.ev(focus); await b.ev("window.other()"); await tap('ArrowDown'); await b.sleep(400); await show('changed on another device meanwhile: Alt+Down'); await b.sleep(300); await show('  ... settled');
await b.close(); process.exit(0);
