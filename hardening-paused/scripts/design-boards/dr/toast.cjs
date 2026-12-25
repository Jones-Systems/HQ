const {open,current}=require('./lib.cjs');
open(process.argv[2]||'/tmp/claude-0/s/438329747010/scratchpad/renderer/dist',{domain:'design',destinations:{design:'resources/components',social:'overview',work:'board',wiki:'home'}},async p=>{
 await p.getByRole('button',{name:'Rate taste'}).click();await p.waitForTimeout(400);
 const toasts=()=>p.evaluate(()=>[...document.querySelectorAll('.hq-toast')].map(t=>t.innerText.replace(/\s+/g,' ')));
 console.log('toast in Design:',await toasts());
 await p.locator('nav[aria-label="Domains"] button',{hasText:/^Work/}).first().click();await p.waitForTimeout(900);
 console.log('moved:',await current(p));console.log('toast still up in Work:',await toasts());
 await p.getByRole('button',{name:'Open Taste'}).click();await p.waitForTimeout(900);
 console.log('after Open Taste:',await current(p));
}).catch(e=>{console.error(String(e).slice(0,600));process.exit(1)});
