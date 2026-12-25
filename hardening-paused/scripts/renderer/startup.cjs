const {spawn}=require('child_process');const {chromium}=require('playwright');
(async()=>{const srv=spawn(process.execPath,[__dirname+'/serve.cjs',__dirname+'/dist']);const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));
const b=await chromium.launch();try{
 for(const domain of ['design','work','social','wiki']){const runs=[];let files;
  for(let i=0;i<4;i++){const c=await b.newContext();const p=await c.newPage();files=[];p.on('response',r=>files.push(r.url().split('/').pop()));p.on('pageerror',e=>console.log('pageerror',e.message));
   await p.addInitScript(d=>localStorage.setItem('hq.navigation.v1:hq-local',JSON.stringify({domain:d,destinations:{design:'home',social:'overview',work:'board',wiki:'home'}})),domain);
   await p.goto(`http://127.0.0.1:${port}/`);await p.waitForSelector('nav[aria-label="Domains"]');
   const m=await p.evaluate(()=>{const n=performance.getEntriesByName('first-contentful-paint')[0];return {fcp:Math.round(n?n.startTime:-1),now:Math.round(performance.now())}});
   runs.push(m.fcp);await p.waitForTimeout(400);if(i===3){console.log(domain,'fcp ms',runs.join(','),'| files',files.length,files.filter(f=>f.endsWith('.js')).join(' ').slice(0,600));console.log('  current:',await p.evaluate(()=>document.querySelector('nav[aria-label="Domains"] [aria-current]')?.textContent));}
   await c.close();}}
}finally{await b.close();srv.kill();}})();
