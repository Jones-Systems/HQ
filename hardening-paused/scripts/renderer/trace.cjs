const {spawn}=require('child_process');const {chromium}=require('playwright');
(async()=>{const srv=spawn(process.execPath,[__dirname+'/serve.cjs',__dirname+'/dist']);const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));
const b=await chromium.launch();try{const out={};let bytes=0;
 for(let i=0;i<5;i++){const c=await b.newContext();const p=await c.newPage();await p.addInitScript(()=>localStorage.setItem('hq.navigation.v1:hq-local',JSON.stringify({domain:'work',destinations:{design:'home',social:'overview',work:'board',wiki:'home'}})));
  bytes=0;p.on('response',async r=>{if(r.url().endsWith('.js')){try{bytes+=(await r.body()).length}catch{}}});
  await b.startTracing(p,{categories:['devtools.timeline','v8','disabled-by-default-v8.compile']});await p.goto(`http://127.0.0.1:${port}/`);await p.waitForSelector('nav[aria-label="Domains"]');await p.waitForTimeout(500);
  const t=JSON.parse((await b.stopTracing()).toString());
  for(const e of t.traceEvents){if(e.ph!=='X'||!e.dur)continue;const u=e.args?.data?.url||e.args?.fileName||e.args?.data?.fileName||'';if(/compileModule|evaluateModule|EvaluateScript/.test(e.name)){const k=e.name+' '+String(u).split('/').pop();(out[k]??=[]).push(e.dur/1000);}}
  await c.close();}
 console.log('js bytes at start in Work',bytes);for(const [k,v] of Object.entries(out)){v.sort((a,b)=>a-b);if(v[v.length>>1]>0.5)console.log(k,'n',v.length,'median ms',v[v.length>>1].toFixed(1));}
}finally{await b.close();srv.kill();}})();
