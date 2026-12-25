const {spawn}=require('child_process');const {chromium}=require('playwright');
const bad=['','null','0','"x"','[]','{}','[null]','[1,"a",{}]','{"a":null}','{"version":999}','{"version":1}','{"version":1,"items":null}','not json','true','{"domain":"nope","destinations":5}','{"domain":"work","destinations":{"work":"../../x","design":7}}','{"id":5,"preset":"zz","custom":[]}','{"width":1e999}','{"width":"280","expanded":-4}','9'.repeat(400)];
(async()=>{const srv=spawn(process.execPath,[__dirname+'/serve.cjs',__dirname+'/dist']);const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));
const b=await chromium.launch();const url=`http://127.0.0.1:${port}/`;try{
 // collect keys
 const c0=await b.newContext();const p0=await c0.newPage();await p0.goto(url);await p0.waitForSelector('nav[aria-label="Domains"]');
 for(const d of [1,2,3,4]){await p0.keyboard.press('Control+'+d);await p0.waitForTimeout(500);}
 await p0.keyboard.press('Control+k');await p0.waitForTimeout(300);await p0.keyboard.type('light');await p0.keyboard.press('Enter');await p0.waitForTimeout(400);
 const found=await p0.evaluate(()=>Object.keys(localStorage));await c0.close();
 const extra=process.argv.slice(2);const keys=[...new Set([...found,...extra])];console.log('keys',keys.length,keys.join(' | '));
 let n=0,fails=0;const c=await b.newContext();const p=await c.newPage();let errs=[];p.on('pageerror',e=>errs.push(e.message.slice(0,160)));
 await p.addInitScript(()=>{const s=sessionStorage.getItem('fuzz');if(s){localStorage.clear();const [k,v,d]=JSON.parse(s);if(d)localStorage.setItem('hq.navigation.v1:hq-local',JSON.stringify({domain:d,destinations:{design:'home',social:'overview',work:'board',wiki:'home'}}));localStorage.setItem(k,v);}});
 await p.goto(url);
 for(const k of keys)for(const v of bad){const d=k.startsWith('hq.navigation')?null:['design','work','social','wiki'][n%4];await p.evaluate(x=>sessionStorage.setItem('fuzz',x),JSON.stringify([k,v,d]));errs=[];await p.reload();n++;
  let ok=true;try{await p.waitForSelector('nav[aria-label="Domains"] button',{timeout:4000});await p.waitForTimeout(60);}catch{ok=false;}
  const stop=await p.evaluate(()=>/stopped working/.test(document.body.innerText));
  if(!ok||errs.length||stop){fails++;console.log('FAIL',k,JSON.stringify(v).slice(0,60),'domain',d,'shell',ok,'module stopped',stop,errs[0]||'');}}
 console.log('loads',n,'fails',fails);
 // storage that throws
 const c2=await b.newContext();const p2=await c2.newPage();const e2=[];p2.on('pageerror',e=>e2.push(e.message));await p2.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new DOMException('denied','SecurityError')}})});
 await p2.goto(url);const ok2=await p2.waitForSelector('nav[aria-label="Domains"] button',{timeout:5000}).then(()=>true,()=>false);console.log('localStorage throws: shell',ok2,e2.slice(0,3));
 for(const d of [1,2,3,4]){await p2.keyboard.press('Control+'+d);await p2.waitForTimeout(400);console.log(' domain',d,await p2.evaluate(()=>document.querySelector('nav[aria-label="Domains"] [aria-current]')?.textContent+(/stopped working/.test(document.body.innerText)?' STOPPED':'')),e2.length);}
}finally{await b.close();srv.kill();}})();
