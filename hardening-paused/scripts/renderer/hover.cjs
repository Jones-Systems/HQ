const {spawn}=require('child_process');const {chromium}=require('playwright');
(async()=>{const srv=spawn(process.execPath,[__dirname+'/serve.cjs',__dirname+'/dist']);const port=await new Promise(r=>srv.stdout.once('data',d=>r(String(d).trim())));
const b=await chromium.launch();try{const c=await b.newContext({viewport:{width:1200,height:620}});const p=await c.newPage();p.on('pageerror',e=>console.log('pageerror',e.message));
 await p.goto(`http://127.0.0.1:${port}/`);await p.waitForSelector('nav[aria-label="Domains"]');await p.waitForTimeout(1000);
 const act=()=>p.evaluate(()=>{const o=[...document.querySelectorAll('.hq-palette-option')];const i=o.findIndex(e=>e.getAttribute('aria-selected')==='true');return i+' '+(o[i]?.textContent||'').slice(0,40)});
 const list=async()=>{const x=await p.locator('.hq-palette-list').boundingBox();return x;};
 for(const hover of [false,true]){
  await p.mouse.move(2,2);await p.keyboard.press('Control+k');await p.waitForSelector('.hq-palette');await p.waitForTimeout(500);
  const box=await list();if(hover){await p.mouse.move(box.x+box.width/2,box.y+box.height-30);await p.waitForTimeout(100);await p.keyboard.press('Home');}
  const seen=[];for(let i=0;i<14;i++){await p.keyboard.press('ArrowDown');await p.waitForTimeout(120);seen.push((await act()).split(' ')[0]);}
  console.log(hover?'mouse resting over list':'mouse away',seen.join(' '),'| scrollHeight>client',await p.evaluate(()=>{const l=document.querySelector('.hq-palette-list');return l.scrollHeight+'>'+l.clientHeight+' top '+l.scrollTop}));
  await p.keyboard.press('Escape');await p.waitForTimeout(500);}
 // close then immediately use a shell shortcut
 for(const wait of [0,30,80,150,300]){await p.evaluate(()=>[...document.querySelectorAll('nav[aria-label="Domains"] button')].find(b=>/Work/.test(b.textContent)).click());await p.waitForTimeout(500);
  await p.keyboard.press('Control+k');await p.waitForTimeout(500);await p.keyboard.press('Escape');await p.waitForTimeout(wait);await p.keyboard.press('Control+1');await p.waitForTimeout(500);
  console.log('Ctrl+1',wait,'ms after closing palette ->',await p.evaluate(()=>document.querySelector('nav[aria-label="Domains"] [aria-current]')?.textContent));}
}finally{await b.close();srv.kill();}})();
