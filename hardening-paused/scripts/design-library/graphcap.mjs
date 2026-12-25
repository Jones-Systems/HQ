import { mkdtempSync, rmSync } from 'node:fs';
const root='/home/user/hq-wt/design-library/modules/design/';
const {openDesignStorage}=await import(root+'app/storage/node.ts');
const {createReferencesStorage}=await import(root+'app/storage/references.ts');
const {createReferencesEnvironment}=await import(root+'app/sections/references/env.ts');
const CAP=2_000_000; // apps/desktop/electron/design-host.ts:58 and :162
const dir=mkdtempSync('/dev/shm/hqcap-');
const st=await openDesignStorage({root:dir});
const w=st.transactions.workspace;const largest={};let refused=0;
const capped={...w,putDocument:async(key,value,o)=>{const n=Buffer.byteLength(JSON.stringify(value));const r=key.split('/').slice(0,3).join('/');largest[r]=Math.max(largest[r]??0,n);if(n>CAP){refused++;throw new Error('invalid')}return w.putDocument(key,value,o)}};
const storage=createReferencesStorage(capped);
let k=0;const env=await createReferencesEnvironment({storage,clock:{label:'c',now:()=>new Date().toISOString()},ids:{label:'t',next:p=>`${p}_${crypto.randomUUID()}`},compareSlot:{},previewUrl:()=>null,imageDecoder:async()=>({w:100,h:100})});
const png=i=>{const b=new Uint8Array(64);b.set([137,80,78,71,13,10,26,10]);const d=new DataView(b.buffer);d.setUint32(8,13);b.set([73,72,68,82],12);d.setUint32(16,100);d.setUint32(20,100);d.setUint32(40,i);return b};
const file=i=>{const b=png(i);return{name:`s${i}.png`,size:b.length,type:'image/png',lastModified:1.77e12,arrayBuffer:async()=>b.buffer}};
const src=i=>({title:'Checkout screen '+i,source:{kind:'url',url:`https://site${i%20}.example.com/products/${i}`}});
const add=async n=>{for(;k<n;k++){const r=await env.library.importReference({kind:'screenshot',...src(k),capturedAt:'2026-02-01T10:00:00.000Z',capturedBy:'owner-judged',asset:{bytes:png(k),mediaType:'image/png',w:100,h:100}});if(r.status!=='created'){console.log('library itself refused at',k,JSON.stringify(r).slice(0,200));return false}}return true};
for(const n of process.argv.slice(2).map(Number)){
  if(!await add(n))break; refused=0;
  const r=await env.importScreenshot(file(k),src(k));k++;
  console.log(JSON.stringify({screenshots:k,status:r.status,graphReady:r.graphReady,refusedWrites:refused,largest,access:env.graph.access?.kind??env.graph.access,captures:Object.keys(env.graph.state?.captures??{}).length}));
}
{const again=await createReferencesEnvironment({storage,clock:{label:'c',now:()=>new Date().toISOString()},ids:{label:'t',next:p=>p+'_'+crypto.randomUUID()},compareSlot:{},previewUrl:()=>null,imageDecoder:async()=>({w:100,h:100})});refused=0;const r=await again.importScreenshot(file(k),src(k));console.log('after reopening',JSON.stringify({status:r.status,graphReady:r.graphReady,refusedWrites:refused,access:again.graph.access,captures:Object.keys(again.graph.state.captures).length,library:Object.keys(again.library.state.references??{}).length}));}
await st.close();rmSync(dir,{recursive:true});
