import { mkdtempSync, rmSync, readdirSync, writeFileSync, statSync } from 'node:fs'; import { join } from 'node:path';
const root='/home/user/hq-wt/planner/modules/design/';
const {openDesignStorage}=await import(root+'app/storage/node.ts');
const {createReferencesStorage}=await import(root+'app/storage/references.ts');
const {createReferencesEnvironment}=await import(root+'app/sections/references/env.ts');
const N=Number(process.argv[2]),SIZE=Number(process.argv[3])*1024;
const dir=mkdtempSync('/dev/shm/hqlib-');
const st=await openDesignStorage({root:dir});
const base=createReferencesStorage(st.transactions.workspace);
let has=0,hasMs=0;
const storage={...base,hasBlob:async d=>{has++;const a=performance.now();const r=await base.hasBlob(d);hasMs+=performance.now()-a;return r}};
let k=0;const ids={label:'t',next:p=>`${p}_x${++k}`};
const env=await createReferencesEnvironment({storage,clock:{label:'c',now:()=>new Date().toISOString()},ids,compareSlot:{},previewUrl:()=>null,imageDecoder:async()=>({w:100,h:100})});
const png=i=>{const b=new Uint8Array(SIZE);b.set([137,80,78,71,13,10,26,10]);const d=new DataView(b.buffer);d.setUint32(8,13);b.set([73,72,68,82],12);d.setUint32(16,100);d.setUint32(20,100);d.setUint32(40,i);return b};
const file=i=>{const b=png(i);return{name:`s${i}.png`,size:b.length,type:'image/png',lastModified:1.77e12,arrayBuffer:async()=>b.buffer}};
const src=i=>({title:'Shot '+i,source:{kind:'url',url:`https://site${i%20}.example.com/p/${i}`}});
const time=async f=>{const a=performance.now();const r=await f();return [performance.now()-a,r]};
const [first]=await time(()=>env.importScreenshot(file(0),src(0)));
for(let i=1;i<N;i++){const r=await env.library.importReference({kind:'screenshot',title:'Shot '+i,source:src(i).source,capturedAt:'2026-02-01T10:00:00.000Z',capturedBy:'owner-judged',asset:{bytes:png(i),mediaType:'image/png',w:100,h:100}});if(r.status!=='created')throw new Error(JSON.stringify(r));}
await env.graph.adoptFlatLibrary(env.library.state);

const files=[];const walk=d=>{for(const n of readdirSync(d)){const f=join(d,n);statSync(f).isDirectory()?walk(f):/^[0-9a-f]{64}$/.test(n)&&files.push(f)}};walk(dir);
const mode=process.argv[4];
if(mode==='corrupt'){writeFileSync(files[0],'damaged')} else if(mode==='missing'){rmSync(files[0])}
const r=await env.importScreenshot(file(N),src(N));
const caps=Object.values(env.graph.state.captures);
console.log(mode,'| images on disk',files.length,'| import ->',JSON.stringify(r),'| captures',caps.length,'| recorded missing',caps.filter(c=>c.availability.content==='blob-missing').length);
const r2=await env.importScreenshot(file(N+1),src(N+1));console.log(mode,'| next import ->',JSON.stringify(r2),'| captures',Object.keys(env.graph.state.captures).length);
await st.close();rmSync(dir,{recursive:true});
