import { open } from './lib-canvas.mjs';
for (const d of ['projects/projects','projects/discovery','resources/references','resources/components','resources/flows','review/canvas','review/compare','review/annotations','review/taste','requests/requests','requests/imports','runs/connector']) {
  const c = await open(d); await c.p.sleep(400);
  const r = await c.p.evaluate(`(() => { const m = document.querySelector('main') ?? document.body; return { len: m.innerText.length, danger: [...document.querySelectorAll('.hq-notice--danger, [role=alert]')].map(e => e.innerText.replace(/\\s+/g, ' ').slice(0, 90)) }; })()`);
  const errs = c.p.events.filter(e => e.method === 'Runtime.exceptionThrown').map(e => e.params.exceptionDetails.exception?.description?.slice(0, 160));
  console.log(d, JSON.stringify(r), errs.length ? errs : '');
  await c.close();
}
