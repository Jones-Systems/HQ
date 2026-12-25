const {open,current}=require('./lib.cjs');
open('/tmp/claude-0/s/438329747010/scratchpad/renderer/dist',{domain:'design',destinations:{design:process.argv[2],social:'overview',work:'board',wiki:'home'}},async p=>{
 console.log(await current(p));console.log((await p.evaluate(()=>[...document.querySelectorAll('main button')].map(b=>(b.getAttribute('aria-label')||b.textContent).trim()).join(' | '))).slice(0,1500));
 console.log((await p.evaluate(()=>document.querySelector('main').innerText)).slice(0,500));await p.screenshot({path:'/tmp/claude-0/s/438329747010/scratchpad/design-boards/dr/look.png'});}).catch(e=>{console.error(e);process.exit(1)});
