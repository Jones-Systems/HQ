import { open } from './lib.mjs';
const b = await open({}, 'w3-base');
try {
  await b.send('Emulation.setDeviceMetricsOverride', { width: 600, height: 900, deviceScaleFactor: 1, mobile: false });
  const see = "(()=>{const a=document.activeElement;const c=document.querySelector('[data-card-id=\"it-0\"]');return JSON.stringify({narrow:!!document.querySelector('[data-narrow]'),tab:document.querySelector('.work-tabs [aria-selected=true]')?.textContent,card:c?'shown':'NOT SHOWN',focus:a===document.body?'LOST (body)':a.dataset.cardId??a.tagName,said:[...document.querySelectorAll('.work-board-surface > [role=status]')].map(n=>n.textContent).join('|'),toasts:[...document.querySelectorAll('.hq-toast')].map(n=>n.textContent.slice(0,60)),writes:window.writes.length})})()";
  const alt = async (k) => { await b.down(k, { mods: 1 }); await b.up(k, 1); await b.sleep(300); };
  let k = 0; const go = async (q = '') => { await b.go('page=board&n=1&status=next' + q + '&k=' + ++k, '[data-card-id="it-0"]'); await b.ev("document.querySelector('[data-card-id=\"it-0\"]').focus()"); };
  await go(); await alt('ArrowRight'); console.log('allowed       ', await b.ev(see));
  await go('&lag=1500'); await alt('ArrowRight'); console.log('saving, 1st   ', await b.ev(see)); await alt('ArrowRight'); console.log('saving, 2nd   ', await b.ev(see)); await b.sleep(1600); console.log('  settled     ', await b.ev(see));
  await go(); await b.ev('window.down=true; window.store.poll()'); await b.sleep(300); await b.ev("document.querySelector('[data-card-id=\"it-0\"]').focus()"); await alt('ArrowRight'); console.log('offline       ', await b.ev(see));
} catch (e) { console.log(e); }
await b.close(); process.exit(0);
