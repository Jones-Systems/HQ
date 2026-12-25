const {spawn}=require('child_process');const {chromium}=require('playwright');
exports.open=async(dist,nav,fn,opts={})=>{const srv=spawn(process.execPath,['/tmp/claude-0/s/438329747010/scratchpad/renderer/serve.cjs',dist]);
 const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));const b=await chromium.launch();
 try{const c=await b.newContext({viewport:{width:1400,height:900},...opts});const p=await c.newPage();p.on('pageerror',e=>console.log('pageerror',e.message));
 await p.addInitScript(nav=>{if(!localStorage.getItem('hq.navigation.v1:hq-local'))localStorage.setItem('hq.navigation.v1:hq-local',JSON.stringify(nav));},nav);
 await p.goto(`http://127.0.0.1:${port}/`);await p.waitForSelector('nav[aria-label="Domains"]');await p.waitForTimeout(1200);await fn(p);}
 finally{await b.close();srv.kill();}};
exports.current=p=>p.evaluate(()=>[...document.querySelectorAll('nav[aria-label="Domains"] [aria-current]')].map(x=>x.textContent.trim().slice(0,30)+':'+x.getAttribute('aria-current')).join(' | ')+' || saved '+localStorage.getItem('hq.navigation.v1:hq-local'));
