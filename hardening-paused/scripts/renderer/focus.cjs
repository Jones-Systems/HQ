const {spawn}=require('child_process');const {chromium}=require('playwright');
(async()=>{const srv=spawn(process.execPath,[__dirname+'/serve.cjs',__dirname+'/dist']);const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));
const b=await chromium.launch();try{const c=await b.newContext({viewport:{width:1400,height:900}});const p=await c.newPage();p.on('pageerror',e=>console.log('pageerror',e.message));
 await p.addInitScript(()=>{const ok={configured:true,policy:'ok',transport:'https'};const slow=()=>new Promise(r=>setTimeout(()=>r({ok:false,kind:'unavailable'}),700));
  localStorage.setItem('hq.navigation.v1:hq-local',JSON.stringify({domain:'work',destinations:{design:'home',social:'overview',work:'board',wiki:'home'}}));
  window.hqServices={config:{status:async()=>ok,set:async()=>ok},social:{call:slow},work:{call:slow},design:{call:slow},wiki:{indexStatus:slow,listSources:slow,search:slow,getPage:slow,resolveAlias:slow,getBacklinks:slow,listTopics:slow}};});
 await p.goto(`http://127.0.0.1:${port}/`);await p.waitForSelector('nav[aria-label="Domains"]');await p.waitForTimeout(1500);
 const active=()=>p.evaluate(()=>{const a=document.activeElement;return a===document.body?'BODY':(a.getAttribute('aria-label')||a.textContent||a.tagName).slice(0,60)});
 const chip=p.locator('.shell-sources > button');
 await chip.focus();await p.keyboard.press('Enter');await p.waitForTimeout(300);console.log('opened, focus:',await active());
 await p.keyboard.press('Tab');console.log('tab:',await active());
 await p.keyboard.press('Enter');await p.waitForTimeout(150);console.log('during recheck:',await active(),'| open',await chip.getAttribute('aria-expanded'));
 await p.waitForTimeout(1200);console.log('after recheck:',await active(),'| open',await chip.getAttribute('aria-expanded'));
 await p.keyboard.press('Escape');await p.waitForTimeout(300);console.log('after Escape: open',await chip.getAttribute('aria-expanded'),'focus',await active());
 // Settings opened twice
 if(await chip.getAttribute('aria-expanded')==='true'){await chip.click();await p.waitForTimeout(300);}
 const search=p.locator('.shell-search');await search.focus();await p.keyboard.press('Control+,');await p.waitForTimeout(600);console.log('settings open, focus:',await active());
 await p.keyboard.press('Control+,');await p.waitForTimeout(600);await p.keyboard.press('Escape');await p.waitForTimeout(700);console.log('settings twice then Escape: settings open',await p.locator('[aria-label="Settings page"]').count(),'focus',await active());
 await search.focus();await p.keyboard.press('Control+,');await p.waitForTimeout(600);await p.keyboard.press('Escape');await p.waitForTimeout(700);console.log('control, once: focus',await active());
}finally{await b.close();srv.kill();}})();
